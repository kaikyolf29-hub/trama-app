import { useNavigate } from '@tanstack/react-router';
import { projectKindLabels, type ProjectSummary } from '@trama/core';
import { Alert, cn, Spinner } from '@trama/ui';
import { SearchIcon } from '@trama/ui/icons';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useServices } from '../../services';
import { searchProjects } from './match';

type Loaded =
  | { state: 'loading' }
  | { state: 'ready'; projects: ProjectSummary[] }
  | { state: 'failed'; message: string };

/**
 * Buscar (Ctrl+K ou o item da barra lateral): procura fluxos, roteiros e cadernos pelo nome,
 * sem ligar para acento nem maiúscula. Setas escolhem, Enter abre, Esc fecha.
 */
export function SearchDialog({ onClose }: { onClose: () => void }) {
  const { projects } = useServices();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>(
    projects
      ? { state: 'loading' }
      : { state: 'failed', message: 'A API de projetos ainda não está ligada neste ambiente.' },
  );
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    if (!projects) return;
    let alive = true;
    projects.list().then(
      (list) => alive && setLoaded({ state: 'ready', projects: list }),
      (error: unknown) =>
        alive &&
        setLoaded({
          state: 'failed',
          message: error instanceof Error ? error.message : 'Não deu para buscar agora.',
        }),
    );
    return () => {
      alive = false;
    };
  }, [projects]);

  const results = useMemo(
    () => (loaded.state === 'ready' ? searchProjects(loaded.projects, query) : []),
    [loaded, query],
  );

  const open = (project: ProjectSummary) => {
    onClose();
    void (project.kind === 'notebook'
      ? navigate({ to: '/estudos/$notebookId', params: { notebookId: project.id } })
      : navigate({ to: '/p/$projectId', params: { projectId: project.id } }));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowDown' && results.length > 0) {
      event.preventDefault();
      setActive((index) => (index + 1) % results.length);
    } else if (event.key === 'ArrowUp' && results.length > 0) {
      event.preventDefault();
      setActive((index) => (index - 1 + results.length) % results.length);
    } else if (event.key === 'Enter') {
      const chosen = results[active];
      if (chosen) {
        event.preventDefault();
        open(chosen);
      }
    }
  };

  const optionId = (index: number) => `busca-opcao-${String(index)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-canvas/70 p-4 pt-[12vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buscar"
        onKeyDown={onKeyDown}
        className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-block border border-border bg-floating shadow-floating"
      >
        <div className="flex items-center gap-3 border-b border-border-subtle px-4">
          <SearchIcon className="size-4 shrink-0 text-text-muted" aria-hidden />
          <input
            ref={input}
            value={query}
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="busca-resultados"
            aria-activedescendant={results[active] ? optionId(active) : undefined}
            aria-label="Buscar projetos e cadernos"
            placeholder="Buscar projetos e cadernos"
            autoComplete="off"
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            className="h-14 w-full bg-transparent text-[15px] text-text-strong placeholder:text-text-muted focus:outline-none"
          />
        </div>
        <div className="overflow-y-auto p-2">
          {loaded.state === 'loading' && (
            <p role="status" className="flex items-center gap-3 px-3 py-4 text-sm text-text-muted">
              <Spinner />
              Carregando…
            </p>
          )}
          {loaded.state === 'failed' && <Alert tone="error">{loaded.message}</Alert>}
          {loaded.state === 'ready' && results.length === 0 && (
            <p className="px-3 py-4 text-sm text-text-muted">
              {query.trim() ? 'Nada com esse nome.' : 'Você ainda não tem projetos.'}
            </p>
          )}
          {results.length > 0 && (
            <ul id="busca-resultados" role="listbox" aria-label="Resultados">
              {results.map((project, index) => (
                <li
                  key={project.id}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => open(project)}
                  className={cn(
                    'flex cursor-pointer items-center justify-between gap-4 rounded-control px-3 py-2.5',
                    index === active ? 'bg-hover' : '',
                  )}
                >
                  <span className="truncate text-[15px] text-text-strong">{project.title}</span>
                  <span className="shrink-0 text-[13px] text-text-muted">
                    {projectKindLabels[project.kind]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
