import { projectTemplates } from '@trama/core';
import { Alert, cn } from '@trama/ui';
import { PlusIcon } from '@trama/ui/icons';
import { templateIcons } from './project-icons';
import { useStartTemplate } from './use-start-template';

/**
 * "Começar algo novo" (tela 4): um clique num modelo cria o projeto e já abre no quadro,
 * dentro do limite de 3 cliques para criar um fluxo. O "Roteiro de vídeo" cria um roteiro em texto
 * (tela 3); os outros criam um fluxo. Cada modelo tem o seu ícone, como os modelos do Notion.
 */
export function TemplateGrid() {
  const { available, creating, error, start } = useStartTemplate();

  return (
    <section aria-labelledby="comecar" className="flex flex-col gap-3">
      <h2 id="comecar" className="flex items-center gap-2 text-[14px] font-medium text-text-muted">
        <PlusIcon size={14} aria-hidden />
        Começar algo novo
      </h2>
      {error && <Alert tone="error">{error}</Alert>}
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {projectTemplates.map((template) => {
          const Glyph = templateIcons[template.id];
          return (
            <li key={template.id} className="flex">
              <button
                type="button"
                disabled={!available || creating !== null}
                aria-busy={creating === template.id || undefined}
                onClick={() => void start(template)}
                className={cn(
                  'group/template flex min-h-16 w-full items-center gap-3 rounded-block border border-border-subtle bg-surface px-3 py-2 text-left transition-colors',
                  'hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selection',
                  'disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-surface',
                )}
              >
                <span
                  aria-hidden
                  className="flex size-10 shrink-0 items-center justify-center rounded-control bg-hover text-text-strong transition-colors group-hover/template:bg-border"
                >
                  <Glyph size={18} strokeWidth={1.75} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[14px] font-semibold text-text-strong">
                    {template.title}
                  </span>
                  <span className="line-clamp-2 text-[13px] leading-snug text-text-muted">
                    {creating === template.id ? 'Criando…' : template.description}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
