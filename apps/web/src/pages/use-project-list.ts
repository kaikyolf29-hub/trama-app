import type { ProjectSummary } from '@trama/core';
import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { ProjectsApi } from '../api/projects-api';

export type ProjectListState =
  | { state: 'loading' }
  | { state: 'ready'; projects: ProjectSummary[] }
  | { state: 'failed'; message: string };

export interface ProjectList {
  list: ProjectListState;
  setList: Dispatch<SetStateAction<ProjectListState>>;
  /** Carrega de novo, depois de uma falha. */
  retry: () => void;
}

/**
 * A lista de projetos da pessoa, carregada uma vez e dividida entre as partes da tela (os
 * cartões de "Visitados recentemente", a lista completa e a barra lateral).
 */
export function useProjectList(api: ProjectsApi | null | undefined): ProjectList {
  const [list, setList] = useState<ProjectListState>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!api) return;
    let alive = true;
    api.list().then(
      (projects) => alive && setList({ state: 'ready', projects }),
      (error: unknown) =>
        alive &&
        setList({
          state: 'failed',
          message: error instanceof Error ? error.message : 'Não deu para carregar os projetos.',
        }),
    );
    return () => {
      alive = false;
    };
  }, [api, attempt]);

  const retry = useCallback(() => {
    setList({ state: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { list, setList, retry };
}
