import { Link } from '@tanstack/react-router';
import { projectKindLabels, type ProjectSummary } from '@trama/core';
import { cn } from '@trama/ui';
import { ClockIcon } from '@trama/ui/icons';
import { editedLabel } from './edited-label';
import { projectKindIcons } from './project-icons';

/** Seis cartões no máximo: uma fileira em tela larga, duas no tablet e no celular (4). */
const CARDS = 6;

function RecentCard({ project, extra }: { project: ProjectSummary; extra: boolean }) {
  const Glyph = projectKindIcons[project.kind];
  const card = cn(
    'group/card flex h-36 min-w-0 flex-col overflow-hidden rounded-block border border-border-subtle bg-surface transition-colors',
    'hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selection',
  );
  const body = (
    <>
      <span aria-hidden className="relative h-10 shrink-0 bg-hover group-hover/card:bg-border">
        <span className="absolute -bottom-4 left-4 flex size-8 items-center justify-center rounded-control bg-surface text-text-strong transition-colors group-hover/card:bg-hover">
          <Glyph size={18} strokeWidth={1.75} />
        </span>
      </span>
      <span className="flex min-h-0 flex-1 flex-col justify-between gap-2 px-4 pt-6 pb-3">
        <span className="line-clamp-2 text-[14px] leading-snug font-semibold break-words text-text-strong">
          {project.title}
        </span>
        <span className="truncate text-[12px] text-text-muted">
          {projectKindLabels[project.kind]} · {editedLabel(project.updatedAt)}
        </span>
      </span>
    </>
  );
  return (
    // Do quinto em diante: fora no celular (duas fileiras de dois) e no "lg" (uma fileira de 4).
    <li className={cn('flex min-w-0 flex-col', extra && 'max-sm:hidden lg:max-xl:hidden')}>
      {project.kind === 'notebook' ? (
        <Link to="/estudos/$notebookId" params={{ notebookId: project.id }} className={card}>
          {body}
        </Link>
      ) : (
        <Link to="/p/$projectId" params={{ projectId: project.id }} className={card}>
          {body}
        </Link>
      )}
    </li>
  );
}

/**
 * "Visitados recentemente", como no Início do Notion: os projetos mexidos por último em
 * cartões, com o ícone do tipo, o nome e quando foi editado. Some enquanto não há projetos.
 */
export function RecentCards({ projects }: { projects: readonly ProjectSummary[] }) {
  if (projects.length === 0) return null;
  return (
    <section aria-labelledby="visitados" className="flex flex-col gap-3">
      <h2
        id="visitados"
        className="flex items-center gap-2 text-[14px] font-medium text-text-muted"
      >
        <ClockIcon size={14} aria-hidden />
        Visitados recentemente
      </h2>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {projects.slice(0, CARDS).map((project, index) => (
          <RecentCard key={project.id} project={project} extra={index >= 4} />
        ))}
      </ul>
    </section>
  );
}
