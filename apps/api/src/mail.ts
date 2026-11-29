export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Cabeçalhos extras (os e-mails de resumo mandam `List-Unsubscribe`). */
  headers?: Record<string, string>;
}

/** Envio de e-mail. `configured` é falso quando faltam RESEND_API_KEY ou EMAIL_FROM no Worker. */
export interface Mailer {
  configured: boolean;
  send(message: MailMessage): Promise<void>;
}

/**
 * O Resend recusou este destinatário de vez: com o remetente de teste (`onboarding@resend.dev`),
 * ele só entrega no e-mail da própria conta do Resend. Mandar de novo não adianta até o Trama ter
 * domínio próprio (etapa 4.2). Outras falhas (rede, cota, chave, domínio) continuam um `Error`
 * comum, que vale tentar de novo.
 */
export class MailRecipientRejectedError extends Error {
  constructor() {
    super('Resend recusou o destinatário (remetente de teste).');
    this.name = 'MailRecipientRejectedError';
  }
}

/**
 * A recusa do remetente de teste (https://resend.com/docs/api-reference/errors): 403,
 * `validation_error` e "You can only send testing emails to your own email address". O mesmo 403
 * `validation_error` também serve para "domínio não verificado", que é configuração nossa; por
 * isso confere a mensagem. A mensagem traz o e-mail da conta: só é lida aqui, nunca vai ao log.
 */
async function isTestingRecipientRefusal(response: Response): Promise<boolean> {
  if (response.status !== 403) return false;
  try {
    const body: unknown = await response.json();
    if (typeof body !== 'object' || body === null) return false;
    const { name, message } = body as { name?: unknown; message?: unknown };
    return (
      name === 'validation_error' &&
      typeof message === 'string' &&
      /only send testing emails/i.test(message)
    );
  } catch {
    return false;
  }
}

/** Envia pelo Resend (https://resend.com/docs/api-reference/emails/send-email). */
export function createResendMailer(
  env: { RESEND_API_KEY?: string; EMAIL_FROM?: string },
  fetcher: typeof fetch = (...args) => fetch(...args),
): Mailer {
  const { RESEND_API_KEY: apiKey, EMAIL_FROM: from } = env;
  return {
    configured: Boolean(apiKey && from),
    async send({ to, subject, html, text, headers }) {
      if (!apiKey || !from) throw new Error('Faltam RESEND_API_KEY e EMAIL_FROM no Worker.');
      const response = await fetcher('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [to],
          subject,
          html,
          text,
          ...(headers ? { headers } : {}),
        }),
      });
      if (!response.ok) {
        if (await isTestingRecipientRefusal(response)) throw new MailRecipientRejectedError();
        // O corpo do erro não vai para o log (pode trazer o e-mail da conta); só o status.
        await response.body?.cancel().catch(() => undefined);
        throw new Error(`Resend recusou o e-mail (${String(response.status)}).`);
      }
      await response.body?.cancel().catch(() => undefined);
    },
  };
}
