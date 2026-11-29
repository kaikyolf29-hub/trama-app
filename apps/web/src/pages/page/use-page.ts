import {
  applyPageOperation,
  pageOperationSchema,
  type PageContent,
  type PageOperationInput,
  type PageProject,
} from '@trama/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ProjectsApi } from '../../api/projects-api';

/** De quanto em quanto tempo a página aberta busca o que a IA anotou (com a aba à vista). */
export const PAGE_POLL_MS = 10_000;

const LOCAL_AUTHOR = { kind: 'person', name: 'Você' } as const;

export interface PageState {
  /** A página como a pessoa vê: a última confirmada pela API mais o que ainda está indo. */
  page: PageProject;
  /** Uma mudança para a página: aparece na hora e vai para a API em fila. */
  dispatch: (operation: PageOperationInput) => void;
  /** Mudanças que ainda não voltaram da API. */
  pending: number;
  /** A última mudança que a API recusou (com a frase dela), até a próxima dar certo. */
  error: string | null;
  /** Busca a página agora (ao voltar para a aba, por exemplo). */
  refresh: () => Promise<void>;
}

/**
 * Dá ids às tarefas e à atualização novas aqui mesmo, na hora do clique: a tela mostra o item com
 * eles e a API grava com os mesmos. Assim dá para marcar (ou apagar) antes de a API responder, e
 * reenviar o pedido não duplica.
 */
function withIds(operation: PageOperationInput): PageOperationInput {
  if (operation.op === 'add_tasks' && operation.ids === undefined) {
    return { ...operation, ids: operation.texts.map(() => crypto.randomUUID()) };
  }
  if (operation.op === 'add_update' && operation.id === undefined) {
    return { ...operation, id: crypto.randomUUID() };
  }
  return operation;
}

/**
 * A página de projeto aberta. Cada mudança aparece na hora (aplicada aqui com o mesmo
 * `applyPageOperation` da API) e vai para a API uma por vez, em ordem. A resposta da API é a
 * verdade: substitui a cópia daqui. Com a aba à vista, busca a página a cada `PAGE_POLL_MS` e
 * quando a pessoa volta para a aba: assim a atualização que a IA anotou aparece sozinha.
 */
export function usePage(
  initial: PageProject,
  api: ProjectsApi,
  pollMs: number = PAGE_POLL_MS,
): PageState {
  const [server, setServer] = useState(initial);
  const [queue, setQueue] = useState<PageOperationInput[]>([]);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(initial);
  const sending = useRef(false);
  const queueRef = useRef<PageOperationInput[]>([]);
  /** Pediram para buscar a página enquanto uma mudança ia: busca quando a fila esvaziar. */
  const wanted = useRef(false);

  /** Guarda a página que veio da API, se for mais nova que a que temos. */
  const accept = useCallback((project: PageProject) => {
    if (project.revision < latest.current.revision) return;
    latest.current = project;
    setServer(project);
  }, []);

  /** Busca a página na API; sem rede, fica a última que deu certo. */
  const fetchLatest = useCallback(async () => {
    try {
      const fresh = await api.get(latest.current.id);
      if (fresh.kind === 'page') accept(fresh);
    } catch {
      // Falhou a busca: tenta de novo na próxima vez.
    }
  }, [accept, api]);

  const pump = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      while (queueRef.current.length > 0) {
        const operation = queueRef.current[0] as PageOperationInput;
        try {
          accept(await api.pageOperation(latest.current.id, operation));
          setError(null);
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : 'Não deu para salvar a mudança.');
          // A página pode ter mudado por fora: busca de novo para a tela não mentir.
          await fetchLatest();
        }
        queueRef.current = queueRef.current.slice(1);
        setQueue(queueRef.current);
      }
    } finally {
      sending.current = false;
    }
    // A IA pode ter anotado enquanto a mudança ia (a resposta dela já veio sem isso).
    if (wanted.current) {
      wanted.current = false;
      await fetchLatest();
    }
  }, [accept, api, fetchLatest]);

  const dispatch = useCallback(
    (operation: PageOperationInput) => {
      queueRef.current = [...queueRef.current, withIds(operation)];
      setQueue(queueRef.current);
      void pump();
    },
    [pump],
  );

  const refresh = useCallback(async () => {
    // Com mudança indo, busca quando ela terminar: buscar agora poderia trazer a página sem ela.
    if (queueRef.current.length > 0) {
      wanted.current = true;
      return;
    }
    await fetchLatest();
  }, [fetchLatest]);

  useEffect(() => {
    const visible = () => document.visibilityState === 'visible';
    const timer = window.setInterval(() => {
      if (visible()) void refresh();
    }, pollMs);
    const onFocus = () => void refresh();
    const onVisibility = () => {
      if (visible()) void refresh();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [pollMs, refresh]);

  const page = useMemo<PageProject>(() => {
    if (queue.length === 0) return server;
    let content: PageContent = server.content;
    const now = new Date().toISOString();
    for (const operation of queue) {
      const parsed = pageOperationSchema.safeParse(operation);
      if (!parsed.success) continue;
      // Os itens novos já vêm com os ids definitivos (`withIds`): a linha não pisca nem muda de
      // id quando a API responde.
      try {
        content = applyPageOperation(content, parsed.data, { now, author: LOCAL_AUTHOR });
      } catch {
        // A API vai recusar e dizer por quê; aqui só não mostra.
      }
    }
    return { ...server, content };
  }, [server, queue]);

  return { page, dispatch, pending: queue.length, error, refresh };
}
