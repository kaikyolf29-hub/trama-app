import { projectTemplates } from '@trama/core';
import { Alert, Button } from '@trama/ui';
import { useAuth } from '../../auth/context';
import { useServices } from '../../services';
import { AppSidebar } from '../AppSidebar';
import { useStartTemplate } from '../use-start-template';
import { templateContents } from './contents';

/**
 * Templates: os modelos de início do Trama, com o que vem dentro de cada um. Um clique cria o
 * projeto e abre, como no Início (tela 4).
 */
export function TemplatesPage() {
  const { user, client } = useAuth();
  const { projects } = useServices();
  const { available, creating, error, start } = useStartTemplate();

  return (
    <div className="min-h-dvh bg-page md:flex">
      <AppSidebar current="templates" email={user?.email} onSignOut={() => void client.signOut()} />
      <main className="mx-auto flex min-w-0 max-w-[1104px] flex-1 flex-col gap-8 px-4 py-10 sm:px-8 md:px-12 md:py-16">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-bold text-text-strong">Templates</h1>
          <p className="max-w-2xl text-[15px] text-text-muted">
            Modelos para começar sem a página em branco. Cada um cria um projeto novo, que você muda
            à vontade.
          </p>
        </div>
        {!projects && (
          <Alert tone="info">
            A API de projetos ainda não está ligada neste ambiente. Preencha VITE_API_URL em
            apps/web/.env.
          </Alert>
        )}
        {error && <Alert tone="error">{error}</Alert>}
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {projectTemplates.map((template) => (
            <li
              key={template.id}
              className="flex flex-col gap-4 rounded-block border border-border bg-surface p-5"
            >
              <div className="flex flex-col gap-1">
                <p className="text-xs font-semibold tracking-wider text-text-muted uppercase">
                  {template.kind === 'script' ? 'Roteiro' : 'Fluxo'}
                </p>
                <h2 className="text-lg font-semibold text-text-strong">{template.title}</h2>
                <p className="text-sm text-text-muted">{template.description}</p>
                <p className="text-[13px] text-text-muted">{templateContents(template)}</p>
              </div>
              <div className="mt-auto">
                <Button
                  aria-label={`Usar o modelo ${template.title}`}
                  loading={creating === template.id}
                  disabled={!available || (creating !== null && creating !== template.id)}
                  onClick={() => void start(template)}
                >
                  Usar este modelo
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
