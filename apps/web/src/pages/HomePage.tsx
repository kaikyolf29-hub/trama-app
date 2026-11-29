import { Alert } from '@trama/ui';
import { useAuth } from '../auth/context';
import { DriveConnect } from '../drive';
import { useServices } from '../services';
import { AppSidebar } from './AppSidebar';
import { greetingFor } from './greeting';
import { RecentCards } from './RecentCards';
import { RecentProjects } from './RecentProjects';
import { TemplateGrid } from './TemplateGrid';
import { useProjectList } from './use-project-list';

/**
 * Início depois do login (tela 4), como o Início do Notion: a saudação no centro, os projetos
 * visitados por último em cartões, os modelos para começar e a lista com todos os projetos. A
 * barra lateral lista as páginas, os fluxos e os roteiros da mesma lista.
 */
export function HomePage() {
  const { user, client } = useAuth();
  const { projects } = useServices();
  const projectList = useProjectList(projects);
  const firstName = user?.name.trim().split(/\s+/)[0];
  const items = projectList.list.state === 'ready' ? projectList.list.projects : [];

  return (
    <div className="min-h-dvh bg-page md:flex">
      <AppSidebar
        current="home"
        email={user?.email}
        onSignOut={() => void client.signOut()}
        projects={{ items }}
      />
      <main className="mx-auto flex w-full min-w-0 max-w-[1040px] flex-1 flex-col gap-12 px-4 py-10 sm:px-8 md:px-12 md:py-16">
        <h1 className="text-center text-[32px] leading-tight font-bold text-text-strong">
          {greetingFor(new Date())}
          {firstName ? `, ${firstName}` : ''}
        </h1>
        {projects ? (
          <>
            <RecentCards projects={items} />
            <TemplateGrid />
            <RecentProjects api={projects} list={projectList} />
          </>
        ) : (
          <Alert tone="info">
            A API de projetos ainda não está ligada neste ambiente. Preencha VITE_API_URL em
            apps/web/.env.
          </Alert>
        )}
        <DriveConnect />
      </main>
    </div>
  );
}
