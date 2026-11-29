import { shareUrl, type ProjectShare } from '@trama/core';
import { Alert, Button, cn, Spinner } from '@trama/ui';
import { useEffect, useRef, useState } from 'react';
import { exportBoard, type Capture } from '../../export/export-board';
import { useServices } from '../../services';

const panel =
  'flex h-11 items-center rounded-block border border-border bg-floating shadow-floating';

type LinkState =
  | { state: 'loading' }
  | { state: 'ready'; share: ProjectShare | null }
  | { state: 'failed'; message: string };

/**
 * "Compartilhar" do quadro (etapa 4.1): o link só para leitura (ligar, copiar, desligar) e
 * exportar o quadro em PNG ou PDF. Fica ao lado de "Apresentar".
 */
export function ShareMenu({
  projectId,
  title,
  capture,
}: {
  projectId: string;
  title: string;
  capture: Capture;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <div className={cn(panel, 'px-1.5')}>
        <Button
          variant="secondary"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((value) => !value)}
        >
          Compartilhar
        </Button>
      </div>
      {open && <SharePanel projectId={projectId} title={title} capture={capture} />}
    </div>
  );
}

function SharePanel({
  projectId,
  title,
  capture,
}: {
  projectId: string;
  title: string;
  capture: Capture;
}) {
  const { share: api, appUrl } = useServices();
  const [link, setLink] = useState<LinkState>(
    api ? { state: 'loading' } : { state: 'failed', message: 'A API ainda não está ligada aqui.' },
  );
  const [busy, setBusy] = useState<'link' | 'png' | 'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!api) return;
    let alive = true;
    api.status(projectId).then(
      (share) => alive && setLink({ state: 'ready', share }),
      (failure: unknown) =>
        alive &&
        setLink({
          state: 'failed',
          message: failure instanceof Error ? failure.message : 'Não deu para ver o link.',
        }),
    );
    return () => {
      alive = false;
    };
  }, [api, projectId]);

  const run = async (kind: 'link' | 'png' | 'pdf', task: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await task();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não deu certo. Tente de novo.');
    }
    setBusy(null);
  };

  const url = link.state === 'ready' && link.share ? shareUrl(appUrl, link.share.token) : null;

  return (
    <div
      role="dialog"
      aria-label="Compartilhar"
      className="absolute top-14 right-0 z-10 flex w-80 flex-col gap-4 rounded-block border border-border bg-floating p-4 shadow-floating"
    >
      {error && <Alert tone="error">{error}</Alert>}

      <section aria-labelledby="link-leitura" className="flex flex-col gap-2">
        <h2 id="link-leitura" className="text-sm font-semibold text-text-strong">
          Link só para leitura
        </h2>
        {link.state === 'loading' && (
          <p role="status" className="flex items-center gap-2 text-[13px] text-text-muted">
            <Spinner />
            Vendo o link…
          </p>
        )}
        {link.state === 'failed' && <p className="text-[13px] text-text-muted">{link.message}</p>}
        {link.state === 'ready' && !url && api && (
          <>
            <p className="text-[13px] text-text-muted">
              Quem tiver o link vê o quadro, sem entrar e sem editar.
            </p>
            <div>
              <Button
                loading={busy === 'link'}
                disabled={busy !== null}
                onClick={() =>
                  void run('link', async () => {
                    setLink({ state: 'ready', share: await api.enable(projectId) });
                  })
                }
              >
                Criar link
              </Button>
            </div>
          </>
        )}
        {link.state === 'ready' && url && api && (
          <>
            <input
              readOnly
              value={url}
              aria-label="Link só para leitura"
              onFocus={(event) => event.currentTarget.select()}
              className="h-9 w-full rounded-control border border-border bg-field px-3 text-[13px] text-text focus-visible:outline-2 focus-visible:outline-selection"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={busy !== null}
                onClick={() =>
                  void run('link', async () => {
                    await navigator.clipboard.writeText(url);
                    setCopied(true);
                  })
                }
              >
                {copied ? 'Copiado' : 'Copiar link'}
              </Button>
              <Button
                variant="secondary"
                loading={busy === 'link'}
                disabled={busy !== null}
                onClick={() =>
                  void run('link', async () => {
                    await api.disable(projectId);
                    setCopied(false);
                    setLink({ state: 'ready', share: null });
                  })
                }
              >
                Desligar o link
              </Button>
            </div>
            <p className="text-[13px] text-text-muted">
              Desligar faz o link parar de abrir. Um link novo terá outro endereço.
            </p>
          </>
        )}
      </section>

      <span className="h-px bg-border" aria-hidden />

      <section aria-labelledby="exportar" className="flex flex-col gap-2">
        <h2 id="exportar" className="text-sm font-semibold text-text-strong">
          Exportar o quadro
        </h2>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            loading={busy === 'png'}
            disabled={busy !== null}
            onClick={() => void run('png', () => exportBoard(capture, title, 'png'))}
          >
            PNG
          </Button>
          <Button
            variant="secondary"
            loading={busy === 'pdf'}
            disabled={busy !== null}
            onClick={() => void run('pdf', () => exportBoard(capture, title, 'pdf'))}
          >
            PDF
          </Button>
        </div>
      </section>
    </div>
  );
}
