import { Link, useParams } from '@tanstack/react-router';
import { FlowCanvas } from '@trama/canvas';
import type { SharedFlow } from '@trama/core';
import { cn, LogoMark, Spinner } from '@trama/ui';
import { useEffect, useState } from 'react';
import { useServices } from '../../services';
import { PresentButton } from '../BoardChrome';
import { PageMessage as Message } from '../PageMessage';

type Loaded =
  | { state: 'loading' }
  | { state: 'ready'; flow: SharedFlow }
  | { state: 'failed'; message: string };

const panel =
  'flex h-11 items-center rounded-block border border-border bg-floating shadow-floating';

/**
 * O link só para leitura (`/s/<token>`, etapa 4.1): o quadro do fluxo, sem entrar e sem editar.
 * Dá para mover a câmera, dar zoom e apresentar no modo aula.
 */
export function SharedPage() {
  const { token } = useParams({ from: '/s/$token' });
  const { sharedFlows, sharedMedia } = useServices();
  const [loaded, setLoaded] = useState<Loaded>(
    sharedFlows
      ? { state: 'loading' }
      : { state: 'failed', message: 'A API ainda não está ligada neste ambiente.' },
  );

  useEffect(() => {
    if (!sharedFlows) return;
    let alive = true;
    sharedFlows.get(token).then(
      (flow) => alive && setLoaded({ state: 'ready', flow }),
      (failure: unknown) =>
        alive &&
        setLoaded({
          state: 'failed',
          message:
            failure instanceof Error ? failure.message : 'Este link não existe ou foi desligado.',
        }),
    );
    return () => {
      alive = false;
    };
  }, [sharedFlows, token]);

  useEffect(() => {
    if (loaded.state === 'ready') document.title = `${loaded.flow.title} · Trama`;
  }, [loaded]);

  if (loaded.state === 'loading') {
    return (
      <div
        role="status"
        className="flex h-dvh items-center justify-center gap-3 bg-canvas text-sm text-text-muted"
      >
        <Spinner />
        Abrindo o fluxo…
      </div>
    );
  }
  if (loaded.state === 'failed') return <Message>{loaded.message}</Message>;

  const { flow } = loaded;
  return (
    <div className="h-dvh">
      <FlowCanvas
        flow={flow.content}
        media={sharedMedia}
        title={flow.title}
        readOnly
        topLeft={
          <div className={cn(panel, 'gap-2.5 pr-4 pl-2.5 text-sm')}>
            <Link
              to="/"
              aria-label="Trama, página inicial"
              className="rounded-tag focus-visible:outline-2 focus-visible:outline-selection"
            >
              <LogoMark size={26} />
            </Link>
            <span className="font-semibold text-text-strong">Trama</span>
            <span className="h-4.5 w-px bg-border" aria-hidden />
            <h1 className="max-w-80 truncate font-normal text-text-strong">{flow.title}</h1>
            <span className="rounded-tag bg-hover px-2 py-0.5 text-xs text-text-muted">
              Só leitura
            </span>
          </div>
        }
        topRight={({ present }) => <PresentButton onPresent={present} />}
      />
    </div>
  );
}
