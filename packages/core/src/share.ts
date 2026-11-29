import { z } from 'zod';
import { flowContentSchema } from './flow';
import { projectTitleSchema } from './project';
import { dateTimeSchema } from './status';

/**
 * Link só para leitura (etapa 4.1): quem tem o link vê o fluxo no quadro, sem entrar e sem
 * editar. O token é aleatório (64 caracteres hexadecimais, gerado pelo banco), um por projeto;
 * desligar o link apaga o token, e um link novo tem outro token.
 */
export const shareTokenSchema = z.string().regex(/^[0-9a-f]{64}$/, 'link inválido');
export type ShareToken = z.infer<typeof shareTokenSchema>;

/** O link de um projeto (`GET`, `POST` e `DELETE /projects/:id/share`). `null`: desligado. */
export const projectShareSchema = z.object({
  token: shareTokenSchema,
  createdAt: dateTimeSchema,
});
export type ProjectShare = z.infer<typeof projectShareSchema>;

export const projectShareResponseSchema = z.object({ share: projectShareSchema.nullable() });
export type ProjectShareResponse = z.infer<typeof projectShareResponseSchema>;

/** O que o link mostra (`GET /share/:token`, público): só o necessário para desenhar o quadro. */
export const sharedFlowSchema = z.object({
  title: projectTitleSchema,
  content: flowContentSchema,
  updatedAt: dateTimeSchema,
});
export type SharedFlow = z.infer<typeof sharedFlowSchema>;

/** O endereço do link no site (`/s/<token>`). */
export function shareUrl(appOrigin: string, token: ShareToken): string {
  return `${appOrigin.replace(/\/$/, '')}/s/${token}`;
}

/**
 * Nome do arquivo exportado: o título sem o que os sistemas de arquivo recusam, sem acento, com
 * no máximo 80 letras ("Episódio 12: corte/final" → "Episodio 12 corte final.png").
 */
export function exportFileName(title: string, extension: 'png' | 'pdf'): string {
  const clean = title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .trim();
  return `${clean || 'Trama'}.${extension}`;
}
