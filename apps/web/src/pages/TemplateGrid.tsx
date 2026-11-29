import { projectTemplates } from '@trama/core';
import { Alert, cn } from '@trama/ui';
import { useStartTemplate } from './use-start-template';

/**
 * "Começar algo novo" (tela 4): um clique num modelo cria o projeto e já abre no quadro,
 * dentro do limite de 3 cliques para criar um fluxo. O "Roteiro de vídeo" cria um roteiro em texto
 * (tela 3); os outros criam um fluxo.
 */
export function TemplateGrid() {
  const { available, creating, error, start } = useStartTemplate();

  return (
    <section aria-labelledby="comecar" className="flex flex-col gap-4">
      <h2 id="comecar" className="text-sm text-text-muted">
        Começar algo novo
      </h2>
      {error && <Alert tone="error">{error}</Alert>}
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {projectTemplates.map((template) => (
          <li key={template.id} className="flex">
            <button
              type="button"
              disabled={!available || creating !== null}
              aria-busy={creating === template.id || undefined}
              onClick={() => void start(template)}
              className={cn(
                'flex min-h-20 w-full flex-col items-start justify-center gap-0.5 rounded-block border border-border bg-surface px-5 py-4 text-left transition-colors',
                'hover:border-text-strong focus-visible:border-text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selection',
                'disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-border',
              )}
            >
              <span className="text-base font-semibold text-text-strong">{template.title}</span>
              <span className="text-[13px] text-text-muted">
                {creating === template.id ? 'Criando…' : template.description}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
