import { Link } from '@tanstack/react-router';
import {
  getFlowTemplate,
  pageTemplate,
  scriptTemplate,
  type ProjectSummary,
  type ProjectTemplate,
} from '@trama/core';
import { cn, LogoMark } from '@trama/ui';
import {
  BoardIcon,
  CalendarIcon,
  DocIcon,
  HomeIcon,
  PlusIcon,
  ScriptIcon,
  SearchIcon,
  SettingsIcon,
  SignOutIcon,
  StudyIcon,
  SwitchIcon,
  TemplateIcon,
} from '@trama/ui/icons';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { SearchDialog } from './search/SearchDialog';
import { useStartTemplate } from './use-start-template';

type Icon = ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>;

/** Uma linha da barra, como no Notion: 30 px, ícone de 18 px e texto de 14 px. */
const row =
  'flex h-[30px] shrink-0 items-center gap-2 rounded-control px-2 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-selection';
const idle = 'text-text-muted hover:bg-hover hover:text-text-strong';
const active = 'bg-hover font-medium text-text-strong';

export type SidebarPage = 'home' | 'agenda' | 'studies' | 'templates' | 'settings';

/** Um caderno na lista "Cadernos" da barra (tela 6). */
export interface SidebarNotebook {
  id: string;
  title: string;
  /** O caderno aberto agora. */
  active?: boolean;
}

/** Os projetos que a barra lista ("Páginas", "Fluxos" e "Roteiros"), com o aberto marcado. */
export interface SidebarProjects {
  items: readonly ProjectSummary[];
  currentId?: string;
}

/**
 * O topo da barra: o espaço da pessoa, como no Notion. Um clique abre o menu com o e-mail, as
 * Configurações e o Sair (que antes era um botão grande no rodapé).
 */
function Workspace({ email, onSignOut }: { email?: string | undefined; onSignOut: () => void }) {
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
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label="Menu da conta"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
        className="flex h-10 w-full items-center gap-2 rounded-control px-2 text-left text-text-muted transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-selection"
      >
        <LogoMark size={22} />
        <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-text-strong">
          Meu espaço
        </span>
        <SwitchIcon size={14} aria-hidden />
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Conta"
          className="absolute top-full left-0 z-30 mt-1 flex w-64 flex-col rounded-block border border-border bg-floating p-1 shadow-floating"
        >
          {email && <p className="truncate px-2 py-1.5 text-[13px] text-text-muted">{email}</p>}
          <Link
            to="/configuracoes"
            role="menuitem"
            onClick={() => setOpen(false)}
            className={cn(row, idle)}
          >
            <SettingsIcon size={16} aria-hidden />
            Configurações
          </Link>
          <span aria-hidden className="mx-2 my-1 h-px bg-border" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className={cn(row, idle, 'text-left')}
          >
            <SignOutIcon size={16} aria-hidden />
            Sair
          </button>
        </div>
      )}
    </div>
  );
}

function NavLink({
  to,
  label,
  icon: Glyph,
  current,
}: {
  to: '/' | '/agenda' | '/estudos' | '/modelos' | '/configuracoes';
  label: string;
  icon: Icon;
  current: boolean;
}) {
  return (
    <Link
      to={to}
      aria-current={current ? 'page' : undefined}
      title={label}
      className={cn(row, current ? active : idle)}
    >
      <Glyph size={18} strokeWidth={1.75} aria-hidden />
      <span className="max-md:sr-only">{label}</span>
    </Link>
  );
}

/** O ícone de cada tipo de projeto na barra. */
const kindIcons: Record<'page' | 'flow' | 'script', Icon> = {
  page: DocIcon,
  flow: BoardIcon,
  script: ScriptIcon,
};

const newLabels: Record<'page' | 'flow' | 'script', string> = {
  page: 'Nova página',
  flow: 'Novo fluxo',
  script: 'Novo roteiro',
};

/**
 * Uma seção de projetos de um tipo ("Páginas", "Fluxos", "Roteiros"), como as do Notion: o nome
 * em cima e, ao passar o mouse, um "+" que cria um novo daquele tipo. Sem projetos ela some,
 * menos a de páginas (o "+" dela é o jeito mais rápido de começar).
 */
function ProjectSection({
  title,
  kind,
  template,
  projects,
}: {
  title: string;
  kind: 'page' | 'flow' | 'script';
  template: ProjectTemplate;
  projects: SidebarProjects;
}) {
  const { available, creating, start } = useStartTemplate();
  const items = projects.items.filter((project) => project.kind === kind).slice(0, 8);
  if (items.length === 0 && kind !== 'page') return null;
  const Glyph = kindIcons[kind];
  return (
    <section aria-label={title} className="group/section flex flex-col">
      <div className="flex h-7 items-center justify-between pr-1 pl-2">
        <h2 className="text-[12px] font-semibold text-text-muted">{title}</h2>
        {available && (
          <button
            type="button"
            aria-label={newLabels[kind]}
            title={newLabels[kind]}
            disabled={creating !== null}
            onClick={() => void start(template)}
            className="flex size-5 items-center justify-center rounded-tag text-text-muted opacity-0 transition-opacity group-hover/section:opacity-100 hover:bg-border hover:text-text-strong focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-selection"
          >
            <PlusIcon size={14} aria-hidden />
          </button>
        )}
      </div>
      {items.map((project) => (
        <Link
          key={project.id}
          to="/p/$projectId"
          params={{ projectId: project.id }}
          aria-current={project.id === projects.currentId ? 'page' : undefined}
          title={project.title}
          className={cn(row, project.id === projects.currentId ? active : idle)}
        >
          <Glyph size={16} strokeWidth={1.75} aria-hidden />
          <span className="truncate">{project.title}</span>
        </Link>
      ))}
    </section>
  );
}

/**
 * Barra lateral do app, como a do Notion: o espaço da pessoa no alto (menu com Configurações e
 * Sair), a navegação com ícones e as seções de páginas, fluxos e roteiros. Em tela estreita vira
 * uma faixa no alto, só com os ícones.
 */
export function AppSidebar({
  current,
  notebooks,
  email,
  onSignOut,
  projects,
}: {
  /** Sem página ativa, por exemplo quando um projeto está aberto. */
  current?: SidebarPage;
  /** Os cadernos da pessoa, listados abaixo da navegação (só nas telas de Estudos). */
  notebooks?: SidebarNotebook[] | undefined;
  email?: string | undefined;
  onSignOut: () => void;
  /** Se vier, a barra lista as páginas, os fluxos e os roteiros (só em tela larga). */
  projects?: SidebarProjects;
}) {
  const [searching, setSearching] = useState(false);

  // Ctrl+K (ou Cmd+K) abre a busca em qualquer tela que tem a barra lateral.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <aside className="flex items-center gap-2 border-b border-border-subtle bg-sidebar px-2 py-1.5 md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:flex-col md:items-stretch md:gap-4 md:overflow-y-auto md:border-r md:border-b-0 md:py-2">
      <div className="max-md:w-44 max-md:shrink-0">
        <Workspace email={email} onSignOut={onSignOut} />
      </div>

      <nav
        aria-label="Principal"
        className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto md:flex-none md:flex-col"
      >
        <button
          type="button"
          aria-label="Buscar"
          aria-keyshortcuts="Control+K"
          title="Buscar (Ctrl+K)"
          onClick={() => setSearching(true)}
          className={cn(row, idle, 'text-left')}
        >
          <SearchIcon size={18} strokeWidth={1.75} aria-hidden />
          <span className="max-md:sr-only">Buscar</span>
          <kbd className="ml-auto hidden font-sans text-[11px] text-text-muted md:inline">
            Ctrl K
          </kbd>
        </button>
        <NavLink to="/" label="Início" icon={HomeIcon} current={current === 'home'} />
        <NavLink to="/agenda" label="Agenda" icon={CalendarIcon} current={current === 'agenda'} />
        <NavLink to="/estudos" label="Estudos" icon={StudyIcon} current={current === 'studies'} />
        <NavLink
          to="/modelos"
          label="Templates"
          icon={TemplateIcon}
          current={current === 'templates'}
        />
        <NavLink
          to="/configuracoes"
          label="Configurações"
          icon={SettingsIcon}
          current={current === 'settings'}
        />
      </nav>

      {notebooks && notebooks.length > 0 && (
        <nav aria-label="Cadernos" className="hidden flex-col md:flex">
          <h2 className="flex h-7 items-center px-2 text-[12px] font-semibold text-text-muted">
            Cadernos
          </h2>
          {notebooks.map((notebook) => (
            <Link
              key={notebook.id}
              to="/estudos/$notebookId"
              params={{ notebookId: notebook.id }}
              aria-current={notebook.active ? 'page' : undefined}
              className={cn(row, notebook.active ? active : idle)}
            >
              <StudyIcon size={16} strokeWidth={1.75} aria-hidden />
              <span className="truncate">{notebook.title}</span>
            </Link>
          ))}
        </nav>
      )}

      {projects && (
        <div className="hidden min-h-0 flex-col gap-4 md:flex">
          <ProjectSection title="Páginas" kind="page" template={pageTemplate} projects={projects} />
          <ProjectSection
            title="Fluxos"
            kind="flow"
            template={getFlowTemplate('blank')}
            projects={projects}
          />
          <ProjectSection
            title="Roteiros"
            kind="script"
            template={scriptTemplate}
            projects={projects}
          />
        </div>
      )}

      {searching && <SearchDialog onClose={() => setSearching(false)} />}
    </aside>
  );
}
