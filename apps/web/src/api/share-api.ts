import {
  projectShareResponseSchema,
  sharedFlowSchema,
  type ProjectShare,
  type SharedFlow,
} from '@trama/core';
import { ApiError, createCaller, OFFLINE } from './http';

/** O link só para leitura de um fluxo (etapa 4.1), pela dona. */
export interface ShareApi {
  status(projectId: string): Promise<ProjectShare | null>;
  enable(projectId: string): Promise<ProjectShare>;
  disable(projectId: string): Promise<void>;
}

export function createShareApi(config: {
  baseUrl: string;
  getToken: () => Promise<string | null>;
  fetch?: typeof fetch;
}): ShareApi {
  const call = createCaller(config);
  const path = (id: string) => `/projects/${encodeURIComponent(id)}/share`;
  return {
    status: async (id) => (await call(path(id), projectShareResponseSchema)).share,
    enable: async (id) => {
      const { share } = await call(path(id), projectShareResponseSchema, { method: 'POST' });
      if (!share) throw new ApiError('Não deu para ligar o link agora.', 502);
      return share;
    },
    disable: async (id) => {
      await call(path(id), projectShareResponseSchema, { method: 'DELETE' });
    },
  };
}

/** O que o link mostra, sem login (`GET /share/:token`). */
export interface SharedFlowsApi {
  get(token: string): Promise<SharedFlow>;
}

export function createSharedFlowsApi(config: {
  baseUrl: string;
  fetch?: typeof fetch;
}): SharedFlowsApi {
  const root = config.baseUrl.replace(/\/$/, '');
  const fetcher = config.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  return {
    async get(token) {
      let response: Response;
      try {
        response = await fetcher(`${root}/share/${encodeURIComponent(token)}`);
      } catch {
        throw new ApiError('Sem conexão com o Trama. Tente de novo em instantes.', 0);
      }
      const body: unknown = await response.json().catch(() => undefined);
      if (!response.ok) {
        const message =
          typeof body === 'object' && body !== null && 'error' in body
            ? String(body.error)
            : 'Este link não existe ou foi desligado.';
        throw new ApiError(message, response.status);
      }
      const parsed = sharedFlowSchema.safeParse(body);
      if (!parsed.success) throw new ApiError('O fluxo veio num formato inesperado.', 502);
      return parsed.data;
    },
  };
}

export { OFFLINE };
