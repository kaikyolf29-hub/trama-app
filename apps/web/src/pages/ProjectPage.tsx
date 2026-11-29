import { Navigate, useNavigate, useParams } from '@tanstack/react-router';
import { FlowCanvas } from '@trama/canvas';
import type { FlowContent, FlowProject, Project } from '@trama/core';
import { cn, Spinner } from '@trama/ui';
import { useEffect, useRef, useState } from 'react';
import { Autosaver, type SaveStatus } from '../api/autosave';
import { DriveCopier, type DriveCopyStatus } from '../api/drive-copier';
import type { ProjectsApi } from '../api/projects-api';
import { useAuth } from '../auth/context';
import { useServices } from '../services';
import { BoardTitle, PresentButton } from './BoardChrome';
import { PageMessage as Message } from './PageMessage';
import { SaveIndicator } from './SaveIndicator';
import { ShareMenu } from './share/ShareMenu';
import { TidyDialog } from './tidy/TidyDialog';
import { ScriptScreen } from './script/ScriptScreen';

type Loaded =
  | { state: 'loading'; id: string }
  | { state: 'ready'; id: string; project: Project }
  | { state: 'failed'; id: string; message: string };

/**
 * Um projeto aberto: o fluxo no quadro, o roteiro no editor de texto. Carrega pela API e salva
 * sozinho 2 s depois de cada mudança.
 */
export function ProjectPage() {
  const { projectId } = useParams({ from: '/p/$projectId' });
  const { projects } = useServices();
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading', id: projectId });

  useEffect(() => {
    if (!projects) return;
    let alive = true;
    projects.get(projectId).then(
      (project) => alive && setLoaded({ state: 'ready', id: projectId, project }),
      (error: unknown) =>
        alive &&
        setLoaded({
          state: 'failed',
          id: projectId,
          message: error instanceof Error ? error.message : 'Não deu para abrir o projeto.',
        }),
    );
    return () => {
      alive = false;
    };
  }, [projects, projectId]);

  if (!projects) {
    return (
      <Message>
        A API de projetos ainda não está ligada neste ambiente. Preencha VITE_API_URL em
        apps/web/.env.
      </Message>
    );
  }
  // Trocou de projeto: até o novo carregar, mostra o carregando (e não o anterior).
  if (loaded.id !== projectId || loaded.state === 'loading') {
    return (
      <div
        role="status"
        className="flex h-dvh items-center justify-center gap-3 bg-canvas text-sm text-text-muted"
      >
        <Spinner />
        Abrindo o projeto…
      </div>
    );
  }
  if (loaded.state === 'failed') return <Message>{loaded.message}</Message>;
  const { project } = loaded;
  if (project.kind === 'script')
    return <ScriptScreen key={project.id} project={project} api={projects} />;
  // Um caderno de Estudos aberto pelo link de projeto vai para a tela dele.
  if (project.kind === 'notebook') {
    return <Navigate to="/estudos/$notebookId" params={{ notebookId: project.id }} replace />;
  }
  // A tela da página de projeto chega no PR dela; até lá, só um aviso.
  if (project.kind === 'page')
    return <Message>Esta página abre na próxima versão do Trama.</Message>;
  return <ProjectBoard key={project.id} project={project} api={projects} />;
}

function ProjectBoard({ project, api }: { project: FlowProject; api: ProjectsApi }) {
  const { mediaFor, autosaveDelay, drive, driveCopyInterval, ai } = useServices();
  const navigate = useNavigate();
  // O quadro de agora (para "Organizar com IA") e o que o quadro mostra ao abrir; aplicar a
  // arrumação troca o segundo e remonta o quadro (`boardKey`).
  const latest = useRef<FlowContent>(project.content);
  const [boardFlow, setBoardFlow] = useState<FlowContent>(project.content);
  const [boardKey, setBoardKey] = useState(0);
  const [tidying, setTidying] = useState(false);
  const { user } = useAuth();
  const [status, setStatus] = useState<SaveStatus>({ kind: 'saved', at: project.updatedAt });
  const [driveStatus, setDriveStatus] = useState<DriveCopyStatus>({ kind: 'idle' });
  const [driveConnected, setDriveConnected] = useState(false);
  const saver = useRef<Autosaver | null>(null);
  const copier = useRef<DriveCopier | null>(null);
  /** O salvamento final de quando a tela fecha: a cópia para o Drive espera por ele. */
  const finalSave = useRef<Promise<void>>(Promise.resolve());
  const [media] = useState(() => mediaFor(user?.id ?? ''));

  useEffect(() => {
    const autosaver = new Autosaver(
      (content, baseRevision, options) => api.save(project.id, { content, baseRevision }, options),
      { revision: project.revision, onStatus: setStatus },
      autosaveDelay,
    );
    saver.current = autosaver;
    // Ao trocar de aba ou fechar, salva na hora; ao fechar com mudança pendente, avisa.
    const onHide = () => {
      if (document.visibilityState === 'hidden') void autosaver.flush({ keepalive: true });
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!autosaver.dirty) return;
      void autosaver.flush({ keepalive: true });
      event.preventDefault();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
      // Saindo do projeto pelo app: salva o que faltar antes de largar.
      finalSave.current = autosaver.flush().finally(() => autosaver.dispose());
      saver.current = null;
    };
  }, [api, project.id, project.revision, autosaveDelay]);

  // A cópia para o Drive só existe para quem conectou o Drive.
  useEffect(() => {
    if (!drive) return;
    let alive = true;
    drive.status().then(
      (status) => alive && setDriveConnected(status.available && status.connected),
      () => undefined, // Sem o estado do Drive, o quadro segue só com o "Salvo".
    );
    return () => {
      alive = false;
    };
  }, [drive]);

  useEffect(() => {
    if (!drive || !driveConnected) return;
    const driveCopier = new DriveCopier(
      async (options) => {
        // O Drive recebe o que já está no Trama: salva o que estiver pendente antes.
        const autosaver = saver.current;
        if (autosaver) {
          await autosaver.flush(options);
          if (autosaver.dirty) throw new Error('Ainda não salvou no Trama.');
        }
        return drive.copyProject(project.id, options);
      },
      { onStatus: setDriveStatus, copied: project.driveFileId ? project.updatedAt : undefined },
      driveCopyInterval,
    );
    copier.current = driveCopier;
    // Projeto que ainda não está no Drive (criado antes de conectar): copia logo.
    if (!project.driveFileId && project.content.blocks.length + project.content.frames.length > 0) {
      driveCopier.markDirty({ soon: true });
    } else if (saver.current?.dirty) {
      driveCopier.markDirty();
    }
    // Ao trocar de aba ou fechar, copia na hora (depois de o Trama salvar).
    const onHide = () => {
      if (document.visibilityState === 'hidden') void driveCopier.flush({ keepalive: true });
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      // Saindo do projeto pelo app: copia o que faltar antes de largar.
      void finalSave.current.then(() => driveCopier.flush()).finally(() => driveCopier.dispose());
      copier.current = null;
    };
  }, [drive, driveConnected, driveCopyInterval, project]);

  return (
    <div className="h-dvh w-full">
      <FlowCanvas
        key={boardKey}
        flow={boardFlow}
        media={media}
        title={project.title}
        onVoice={() =>
          void navigate({ to: '/p/$projectId/falar', params: { projectId: project.id } })
        }
        onFlowChange={(next) => {
          latest.current = next;
          saver.current?.push(next);
          copier.current?.markDirty();
        }}
        onOrganize={ai ? () => setTidying(true) : undefined}
        topLeft={
          <BoardTitle
            section="Fluxos"
            title={project.title}
            aside={
              <>
                <SaveIndicator status={status} />
                <DriveIndicator status={driveStatus} />
              </>
            }
          />
        }
        topRight={({ present, captureImage }) => (
          <div className="flex items-start gap-2">
            <ShareMenu projectId={project.id} title={project.title} capture={captureImage} />
            <PresentButton onPresent={present} />
          </div>
        )}
      />
      {tidying && (
        <TidyDialog
          flow={() => latest.current}
          onClose={() => setTidying(false)}
          onApply={(tidied) => {
            latest.current = tidied;
            saver.current?.push(tidied);
            copier.current?.markDirty();
            setBoardFlow(tidied);
            setBoardKey((key) => key + 1);
            setTidying(false);
          }}
        />
      )}
    </div>
  );
}

const DRIVE_TEXT = {
  copied: 'Salvo no Drive',
  copying: 'Copiando para o Drive…',
  error: 'Drive não copiou',
} as const;

/**
 * O "● Salvo no Drive" da tela 1, ao lado do "Salvo". Só aparece para quem conectou o Drive e
 * enquanto a cópia não está só esperando os 30 s (nesse tempo, o "Salvo" basta).
 */
export function DriveIndicator({ status }: { status: DriveCopyStatus }) {
  if (status.kind !== 'copied' && status.kind !== 'copying' && status.kind !== 'error') return null;
  return (
    <span
      role="status"
      aria-live="polite"
      title={
        status.kind === 'error' ? `${status.message} O Trama tenta de novo sozinho.` : undefined
      }
      className={cn(
        'flex items-center gap-1.5 text-[13px]',
        status.kind === 'error' ? 'text-text-strong' : 'text-text-muted',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'size-1.5 rounded-full',
          status.kind === 'copied' && 'bg-done',
          status.kind === 'copying' && 'bg-text-muted',
          status.kind === 'error' && 'border border-text-strong',
        )}
      />
      {DRIVE_TEXT[status.kind]}
    </span>
  );
}
