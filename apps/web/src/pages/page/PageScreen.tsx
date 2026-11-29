import { Link } from '@tanstack/react-router';
import {
  pageIconLabels,
  pageIconSchema,
  pageProgress,
  type PageIcon,
  type PageProject,
  type ProjectSummary,
} from '@trama/core';
import { Alert, cn } from '@trama/ui';
import { useEffect, useRef, useState } from 'react';
import type { ProjectsApi } from '../../api/projects-api';
import { useAuth } from '../../auth/context';
import { AppSidebar } from '../AppSidebar';
import { editedLabel } from '../edited-label';
import { pageIconComponents } from './page-icons';
import { TaskList } from './TaskList';
import { Updates } from './Updates';
import { usePage } from './use-page';

/** Escolher o ícone: uma grade com os doze, aberta pelo ícone grande da página. */
function IconPicker({ icon, onPick }: { icon: PageIcon; onPick: (icon: PageIcon) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const Current = pageIconComponents[icon];
  return (
    <div ref={box} className="relative w-fit">
      <button
        type="button"
        aria-label={`Ícone: ${pageIconLabels[icon]}. Trocar`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex size-[72px] items-center justify-center rounded-block text-text-strong transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-selection"
      >
        <Current size={52} strokeWidth={1.4} aria-hidden />
      </button>
      {open && (
        <div
          role="listbox"
          aria-label="Escolher ícone"
          className="absolute top-full left-0 z-20 mt-2 grid w-[248px] grid-cols-4 gap-1 rounded-block border border-border bg-floating p-2 shadow-floating"
        >
          {pageIconSchema.options.map((option) => {
            const Icon = pageIconComponents[option];
            return (
              <button
                key={option}
                type="button"
                role="option"
                aria-selected={option === icon}
                aria-label={pageIconLabels[option]}
                title={pageIconLabels[option]}
                onClick={() => {
                  onPick(option);
                  setOpen(false);
                }}
                className={cn(
                  'flex aspect-square items-center justify-center rounded-control text-text transition-colors hover:bg-hover hover:text-text-strong focus-visible:outline-2 focus-visible:outline-selection',
                  option === icon && 'bg-hover text-text-strong',
                )}
              >
                <Icon size={22} strokeWidth={1.6} aria-hidden />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Um campo de texto que cresce com o conteúdo e grava ao sair (como os títulos do Notion). */
function InlineField({
  value,
  label,
  placeholder,
  maxLength,
  className,
  singleLine = false,
  onCommit,
}: {
  value: string;
  label: string;
  placeholder: string;
  maxLength: number;
  className: string;
  singleLine?: boolean;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  // Quando a página muda por fora (a IA, outra aba), o campo acompanha, menos durante a edição.
  if (!focused && draft !== value) setDraft(value);
  return (
    <textarea
      value={draft}
      rows={1}
      maxLength={maxLength}
      aria-label={label}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onChange={(event) =>
        setDraft(singleLine ? event.target.value.replace(/\s*\n\s*/g, ' ') : event.target.value)
      }
      onKeyDown={(event) => {
        if (event.key === 'Enter' && (singleLine || !event.shiftKey)) {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === 'Escape') {
          setDraft(value);
          event.currentTarget.blur();
        }
      }}
      onBlur={() => {
        setFocused(false);
        if (draft.trim() !== value.trim()) onCommit(draft.trim());
      }}
      className={cn(
        'field-sizing-content w-full resize-none overflow-hidden bg-transparent outline-none placeholder:text-text-muted/70',
        className,
      )}
    />
  );
}

/**
 * Página de projeto (tela no estilo do Notion): ícone, título, "sobre", o progresso, o que falta
 * (com a bolinha) e as atualizações (a pessoa e a IA conectada). Uma coluna de ~720 px no meio,
 * como uma página do Notion; a barra lateral é a mesma das outras telas.
 */
export function PageScreen({ project, api }: { project: PageProject; api: ProjectsApi }) {
  const { client, user } = useAuth();
  const [sidebarProjects, setSidebarProjects] = useState<ProjectSummary[]>([]);
  useEffect(() => {
    let alive = true;
    // Sem a lista, a página funciona do mesmo jeito: só a barra lateral fica sem projetos.
    api.list().then(
      (list) => alive && setSidebarProjects(list),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [api]);
  const { page, dispatch, pending, error } = usePage(project, api);
  const saving = pending > 0;
  const [title, setTitle] = useState(project.title);
  const [renameError, setRenameError] = useState<string | null>(null);
  const progress = pageProgress(page.content);
  const percent = progress.total === 0 ? 0 : Math.round((progress.done / progress.total) * 100);

  const rename = async (next: string) => {
    if (!next) return;
    const previous = title;
    setTitle(next);
    setRenameError(null);
    try {
      await api.update(page.id, { title: next });
    } catch (failure) {
      setTitle(previous);
      setRenameError(failure instanceof Error ? failure.message : 'Não deu para renomear.');
    }
  };

  const items = sidebarProjects.map((item) => (item.id === page.id ? { ...item, title } : item));

  // Com mudança ainda indo para a API, fechar ou recarregar a aba perderia a mudança: o navegador
  // pergunta antes (como no quadro e no roteiro).
  useEffect(() => {
    if (!saving) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [saving]);

  return (
    <div className="min-h-dvh bg-page md:flex">
      <AppSidebar
        email={user?.email}
        onSignOut={() => void client.signOut()}
        projects={{ items, currentId: page.id }}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 items-center justify-between gap-4 px-4 sm:px-6">
          <nav aria-label="Onde você está" className="flex min-w-0 items-center gap-2 text-[14px]">
            <Link
              to="/"
              className="text-text-muted transition-colors hover:text-text-strong focus-visible:outline-2 focus-visible:outline-selection"
            >
              Páginas
            </Link>
            <span aria-hidden className="text-text-muted">
              /
            </span>
            <span className="truncate text-text-strong">{title}</span>
          </nav>
          <span role="status" className="shrink-0 text-[13px] text-text-muted">
            {saving ? 'Salvando…' : `Atualizada ${editedLabel(page.updatedAt)}`}
          </span>
        </header>

        <main className="mx-auto flex w-full max-w-[720px] flex-col gap-10 px-5 pt-8 pb-32 sm:px-6 sm:pt-14">
          <div className="flex flex-col gap-3">
            <IconPicker
              icon={page.content.icon}
              onPick={(icon) => dispatch({ op: 'set_details', icon })}
            />
            <h1 className="sr-only">{title}</h1>
            <InlineField
              singleLine
              value={title}
              label="Título da página"
              placeholder="Sem título"
              maxLength={200}
              onCommit={(next) => void rename(next)}
              className="text-[34px] leading-tight font-bold tracking-tight text-text-strong sm:text-[40px]"
            />
            <InlineField
              value={page.content.about}
              label="Sobre o projeto"
              placeholder="Em uma frase, do que se trata este projeto"
              maxLength={500}
              onCommit={(about) => dispatch({ op: 'set_details', about })}
              className="text-[16px] leading-relaxed text-text"
            />
            {progress.total > 0 && (
              <div className="flex items-center gap-3 pt-1">
                <div
                  role="progressbar"
                  aria-label="Progresso"
                  aria-valuemin={0}
                  aria-valuemax={progress.total}
                  aria-valuenow={progress.done}
                  className="h-1.5 w-40 overflow-hidden rounded-full bg-hover"
                >
                  <div
                    className="h-full rounded-full bg-done transition-[width] duration-300 ease-out"
                    style={{ width: `${String(percent)}%` }}
                  />
                </div>
                <span className="text-[13px] text-text-muted tabular-nums">
                  {progress.done} de {progress.total} feitas
                </span>
              </div>
            )}
            {(error ?? renameError) && <Alert tone="error">{error ?? renameError}</Alert>}
          </div>

          <TaskList content={page.content} dispatch={dispatch} />
          <Updates title={title} content={page.content} dispatch={dispatch} />
        </main>
      </div>
    </div>
  );
}
