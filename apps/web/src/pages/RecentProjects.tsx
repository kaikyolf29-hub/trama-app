import { Link } from '@tanstack/react-router';
import {
  projectKindLabels,
  projectStatusLabels,
  projectStatusSchema,
  type ProjectStatus,
  type ProjectSummary,
} from '@trama/core';
import { Alert, Button, cn, Spinner } from '@trama/ui';
import { ListIcon, PencilIcon, TrashIcon } from '@trama/ui/icons';
import { useRef, useState } from 'react';
import type { ProjectsApi } from '../api/projects-api';
import { editedLabel } from './edited-label';
import { projectKindIcons } from './project-icons';
import type { ProjectList } from './use-project-list';

/** Quantos projetos aparecem de início; o resto fica atrás de "Mostrar todos". */
const VISIBLE = 10;

const messageOf = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

/** O mais recente primeiro, como a API devolve. */
const byRecent = (a: ProjectSummary, b: ProjectSummary) => b.updatedAt.localeCompare(a.updatedAt);

/** Os botões da linha aparecem ao passar o mouse (ou no foco), como no Notion; no celular, sempre. */
const iconButton =
  'inline-flex size-7 items-center justify-center rounded-control text-text-muted opacity-0 transition-[opacity,background-color,color] group-hover/row:opacity-100 hover:bg-border hover:text-text-strong focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selection disabled:cursor-not-allowed disabled:opacity-60 max-sm:opacity-100';

/**
 * "Todos os projetos" (tela 4): nome com o ícone do tipo, tipo, status e quando foi editado,
 * com renomear, mudar o status e apagar (com confirmação) em cada linha. A lista vem de
 * `useProjectList`, a mesma dos cartões e da barra lateral.
 */
export function RecentProjects({
  api,
  list: { list, setList, retry },
}: {
  api: ProjectsApi;
  list: ProjectList;
}) {
  const [showAll, setShowAll] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const change = (updated: ProjectSummary) =>
    setList((current) =>
      current.state === 'ready'
        ? {
            state: 'ready',
            projects: current.projects
              .map((project) => (project.id === updated.id ? updated : project))
              .sort(byRecent),
          }
        : current,
    );

  /** Roda uma ação de uma linha: trava a linha, mostra o erro e devolve se deu certo. */
  const run = async (id: string, action: () => Promise<void>, fallback: string) => {
    setBusy(id);
    setActionError(null);
    try {
      await action();
      return true;
    } catch (error) {
      setActionError(messageOf(error, fallback));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const rename = async (project: ProjectSummary, title: string) => {
    setRenaming(null);
    const next = title.trim();
    if (!next || next === project.title) return;
    await run(
      project.id,
      async () => change(await api.update(project.id, { title: next })),
      'Não deu para renomear.',
    );
  };

  const setStatus = (project: ProjectSummary, status: ProjectStatus) =>
    run(
      project.id,
      async () => change(await api.update(project.id, { status })),
      'Não deu para mudar o status.',
    );

  const remove = async (project: ProjectSummary) => {
    const done = await run(
      project.id,
      async () => {
        await api.remove(project.id);
        setList((current) =>
          current.state === 'ready'
            ? { state: 'ready', projects: current.projects.filter((p) => p.id !== project.id) }
            : current,
        );
      },
      'Não deu para apagar.',
    );
    // Se falhou, a confirmação fica aberta para tentar de novo ou cancelar.
    if (done) setConfirming(null);
  };

  return (
    <section aria-labelledby="todos" className="flex flex-col gap-3">
      <h2 id="todos" className="flex items-center gap-2 text-[14px] font-medium text-text-muted">
        <ListIcon size={14} aria-hidden />
        Todos os projetos
      </h2>

      {actionError && <Alert tone="error">{actionError}</Alert>}

      {list.state === 'loading' && (
        <p role="status" className="flex items-center gap-2 px-3 text-sm text-text-muted">
          <Spinner /> Carregando seus projetos…
        </p>
      )}

      {list.state === 'failed' && (
        <div className="flex flex-col items-start gap-3">
          <Alert tone="error" className="self-stretch">
            {list.message}
          </Alert>
          <Button variant="secondary" onClick={retry}>
            Tentar de novo
          </Button>
        </div>
      )}

      {list.state === 'ready' && list.projects.length === 0 && (
        <p className="px-3 py-4 text-sm text-text-muted">
          Nenhum projeto ainda. Escolha um modelo acima para começar, ou veja o{' '}
          <Link
            to="/exemplo"
            className="font-medium text-text underline decoration-border underline-offset-4 hover:text-text-strong"
          >
            fluxo de vídeo de exemplo
          </Link>
          .
        </p>
      )}

      {list.state === 'ready' && list.projects.length > 0 && (
        <>
          <table className="w-full table-fixed border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b border-border-subtle text-[12px] text-text-muted">
                <th scope="col" className="px-2 py-2 font-medium">
                  Nome
                </th>
                <th scope="col" className="hidden w-28 px-2 py-2 font-medium md:table-cell">
                  Tipo
                </th>
                <th scope="col" className="w-28 px-2 py-2 font-medium sm:w-36">
                  Status
                </th>
                <th scope="col" className="hidden w-28 px-2 py-2 font-medium sm:table-cell">
                  Editado
                </th>
                <th scope="col" className="w-18 px-2 py-2 font-medium">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {(showAll ? list.projects : list.projects.slice(0, VISIBLE)).map((project) => (
                <ProjectRow
                  key={project.id}
                  project={project}
                  disabled={busy === project.id}
                  renaming={renaming === project.id}
                  confirming={confirming === project.id}
                  onStartRename={() => {
                    setConfirming(null);
                    setRenaming(project.id);
                  }}
                  onRename={(title) => void rename(project, title)}
                  onCancelRename={() => setRenaming(null)}
                  onStatus={(status) => void setStatus(project, status)}
                  onAskRemove={() => {
                    setRenaming(null);
                    setActionError(null);
                    setConfirming(project.id);
                  }}
                  onCancelRemove={() => setConfirming(null)}
                  onRemove={() => void remove(project)}
                />
              ))}
            </tbody>
          </table>
          {!showAll && list.projects.length > VISIBLE && (
            <div>
              <Button variant="ghost" onClick={() => setShowAll(true)}>
                Mostrar todos ({list.projects.length})
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

interface RowProps {
  project: ProjectSummary;
  disabled: boolean;
  renaming: boolean;
  confirming: boolean;
  onStartRename: () => void;
  onRename: (title: string) => void;
  onCancelRename: () => void;
  onStatus: (status: ProjectStatus) => void;
  onAskRemove: () => void;
  onCancelRemove: () => void;
  onRemove: () => void;
}

function ProjectRow({
  project,
  disabled,
  renaming,
  confirming,
  onStartRename,
  onRename,
  onCancelRename,
  onStatus,
  onAskRemove,
  onCancelRemove,
  onRemove,
}: RowProps) {
  const row = 'border-b border-border-subtle';

  if (confirming) {
    return (
      <tr className={row}>
        <td colSpan={5} className="px-2 py-3">
          <div
            role="group"
            aria-label={`Apagar ${project.title}`}
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <p className="min-w-0 text-text">
              Apagar <strong className="font-semibold text-text-strong">“{project.title}”</strong>?
              O fluxo e o histórico de versões somem e não dá para desfazer.
            </p>
            <div className="flex shrink-0 gap-2">
              <Button variant="secondary" autoFocus onClick={onCancelRemove} disabled={disabled}>
                Cancelar
              </Button>
              <Button onClick={onRemove} loading={disabled}>
                Apagar
              </Button>
            </div>
          </div>
        </td>
      </tr>
    );
  }

  const Glyph = projectKindIcons[project.kind];
  const name =
    'flex min-w-0 items-center gap-2 rounded-tag py-2 text-text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selection';
  const label = (
    <>
      <Glyph size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-text-muted" />
      <span className="truncate underline-offset-4 group-hover/name:underline">
        {project.title}
      </span>
    </>
  );
  return (
    <tr
      className={cn(row, 'group/row transition-colors hover:bg-hover/40', disabled && 'opacity-60')}
    >
      <td className="px-2 py-0.5">
        {renaming ? (
          <RenameField initial={project.title} onDone={onRename} onCancel={onCancelRename} />
        ) : project.kind === 'notebook' ? (
          <Link
            to="/estudos/$notebookId"
            params={{ notebookId: project.id }}
            title={project.title}
            className={cn(name, 'group/name')}
          >
            {label}
          </Link>
        ) : (
          <Link
            to="/p/$projectId"
            params={{ projectId: project.id }}
            title={project.title}
            className={cn(name, 'group/name')}
          >
            {label}
          </Link>
        )}
        {!renaming && (
          <span className="block pb-1.5 pl-6 text-xs text-text-muted sm:hidden">
            {editedLabel(project.updatedAt)}
          </span>
        )}
      </td>
      <td className="hidden px-2 py-0.5 text-text-muted md:table-cell">
        {projectKindLabels[project.kind]}
      </td>
      <td className="px-2 py-0.5">
        <select
          aria-label={`Status de ${project.title}`}
          value={project.status}
          disabled={disabled}
          onChange={(event) => onStatus(projectStatusSchema.parse(event.target.value))}
          // Um selo, como a propriedade "Status" do Notion: verde quando concluído.
          className={cn(
            'field-sizing-content h-6 max-w-full cursor-pointer appearance-none rounded-full px-2.5 text-[12px] font-medium transition-colors',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selection disabled:cursor-not-allowed',
            project.status === 'done'
              ? 'bg-done-surface text-done-text'
              : project.status === 'in_progress'
                ? 'bg-border text-text-strong hover:bg-hover'
                : 'bg-hover text-text-muted hover:bg-border',
          )}
        >
          {projectStatusSchema.options.map((status) => (
            <option key={status} value={status}>
              {projectStatusLabels[status]}
            </option>
          ))}
        </select>
      </td>
      <td className="hidden px-2 py-0.5 text-[13px] text-text-muted sm:table-cell">
        <time dateTime={project.updatedAt}>{editedLabel(project.updatedAt)}</time>
      </td>
      <td className="px-2 py-0.5">
        <div className="flex justify-end gap-0.5">
          <button
            type="button"
            className={iconButton}
            aria-label={`Renomear ${project.title}`}
            title="Renomear"
            disabled={disabled}
            onClick={onStartRename}
          >
            <PencilIcon size={14} aria-hidden />
          </button>
          <button
            type="button"
            className={iconButton}
            aria-label={`Apagar ${project.title}`}
            title="Apagar"
            disabled={disabled}
            onClick={onAskRemove}
          >
            <TrashIcon size={14} aria-hidden />
          </button>
        </div>
      </td>
    </tr>
  );
}

/** Campo no lugar do nome: Enter ou sair do campo confirmam, Esc cancela (como no quadro). */
function RenameField({
  initial,
  onDone,
  onCancel,
}: {
  initial: string;
  onDone: (title: string) => void;
  onCancel: () => void;
}) {
  const finished = useRef(false);
  const finish = (action: () => void) => {
    // Esc ou Enter desmontam o campo, que ainda pode disparar o blur: só vale a primeira saída.
    if (finished.current) return;
    finished.current = true;
    action();
  };
  return (
    <input
      aria-label="Novo nome"
      autoFocus
      maxLength={200}
      defaultValue={initial}
      onFocus={(event) => event.currentTarget.select()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') finish(() => onDone(event.currentTarget.value));
        if (event.key === 'Escape') finish(onCancel);
      }}
      onBlur={(event) => finish(() => onDone(event.currentTarget.value))}
      className="h-8 w-full rounded-control border border-border bg-field px-2 text-text-strong focus-visible:outline-2 focus-visible:outline-selection"
    />
  );
}
