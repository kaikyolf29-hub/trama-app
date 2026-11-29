import { Link } from '@tanstack/react-router';
import { aiProviderLabels, applyTidy, type AiErrorCode, type FlowContent } from '@trama/core';
import { Alert, Button, Spinner } from '@trama/ui';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/http';
import { useServices } from '../../services';
import { FlowPreview } from '../../voice/FlowPreview';
import { canRetry, needsSettings } from '../../voice/organize';

type Run =
  | { state: 'idle' }
  | { state: 'running' }
  | { state: 'failed'; message: string; code: AiErrorCode | undefined }
  | {
      state: 'ready';
      tidied: FlowContent;
      groups: string[];
      nextSteps: string[];
      provider: string;
      model: string;
    };

/**
 * "Organizar com IA" do quadro: a IA agrupa os blocos em molduras e sugere os próximos passos;
 * o Trama arruma (`applyTidy`) e mostra a prévia antes de aplicar. Aplicar troca o quadro; o
 * quadro de antes fica no histórico de versões.
 */
export function TidyDialog({
  flow,
  onApply,
  onClose,
}: {
  /** O quadro de agora (lido na hora de arrumar). */
  flow: () => FlowContent;
  onApply: (tidied: FlowContent) => void;
  onClose: () => void;
}) {
  const { ai } = useServices();
  const [run, setRun] = useState<Run>({ state: 'idle' });
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const tidy = async () => {
    if (!ai) return;
    const current = flow();
    setRun({ state: 'running' });
    try {
      const response = await ai.tidy(current);
      setRun({
        state: 'ready',
        tidied: applyTidy(current, response.output),
        groups: response.output.groups.map((group) => group.title),
        nextSteps: response.output.nextSteps,
        provider: aiProviderLabels[response.provider],
        model: response.model,
      });
    } catch (failure) {
      setRun({
        state: 'failed',
        message: failure instanceof Error ? failure.message : 'Não deu para arrumar agora.',
        code: failure instanceof ApiError ? failure.code : undefined,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-canvas/70 p-4 sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="arrumar-titulo"
        className="flex max-h-full w-full max-w-3xl flex-col gap-4 overflow-y-auto rounded-block border border-border bg-floating p-6 shadow-floating focus:outline-none"
      >
        <div>
          <h2 id="arrumar-titulo" className="text-lg font-semibold text-text-strong">
            Organizar com IA
          </h2>
          <p className="text-[13px] text-text-muted">
            A IA junta os blocos do mesmo assunto em molduras, o Trama alinha tudo na grade e
            acrescenta os próximos passos em notas. Nenhum bloco é apagado nem reescrito. Usa a IA e
            a chave que você escolheu em Configurações.
          </p>
        </div>

        {run.state === 'running' && (
          <p role="status" className="flex items-center gap-3 text-sm text-text-muted">
            <Spinner />
            Organizando o quadro…
          </p>
        )}

        {run.state === 'failed' && (
          <div className="flex flex-col gap-3">
            <Alert tone="error">{run.message}</Alert>
            <div className="flex gap-2">
              {needsSettings(run.code) && (
                <Link
                  to="/configuracoes"
                  className="inline-flex h-9 items-center rounded-control border border-border px-3.5 text-[13px] font-semibold text-text hover:bg-hover"
                >
                  Abrir Configurações
                </Link>
              )}
              {canRetry(run.code) && (
                <Button variant="secondary" onClick={() => void tidy()}>
                  Tentar de novo
                </Button>
              )}
            </div>
          </div>
        )}

        {run.state === 'ready' && (
          <div className="flex flex-col gap-4" data-testid="arrumar-resultado">
            <FlowPreview flow={run.tidied} />
            {run.groups.length > 0 && (
              <section aria-label="Molduras" className="flex flex-col gap-1">
                <h3 className="text-[13px] font-semibold text-text-muted">Molduras</h3>
                <ul className="flex flex-wrap gap-2">
                  {run.groups.map((group) => (
                    <li
                      key={group}
                      className="rounded-tag bg-hover px-2 py-0.5 text-[13px] text-text"
                    >
                      {group}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {run.nextSteps.length > 0 && (
              <section aria-label="Próximos passos" className="flex flex-col gap-1">
                <h3 className="text-[13px] font-semibold text-text-muted">Próximos passos</h3>
                <ul className="list-disc pl-5 text-sm text-text">
                  {run.nextSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ul>
              </section>
            )}
            <p className="text-[13px] text-text-muted">
              {run.provider} · {run.model}. O quadro de agora fica no histórico de versões.
            </p>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          {run.state === 'ready' ? (
            <>
              <Button variant="secondary" onClick={() => void tidy()}>
                Refazer
              </Button>
              <Button onClick={() => onApply(run.tidied)}>Aplicar no quadro</Button>
            </>
          ) : (
            <Button
              loading={run.state === 'running'}
              disabled={!ai || run.state === 'running'}
              onClick={() => void tidy()}
            >
              Arrumar
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
