import {
  aiEstimateResponseSchema,
  aiKeySummarySchema,
  aiKeysResponseSchema,
  aiModelsResponseSchema,
  aiOrganizeResponseSchema,
  aiSettingsResponseSchema,
  aiSettingsSchema,
  aiTidyResponseSchema,
  type AiEstimateResponse,
  type AiKeySummary,
  type AiModel,
  type AiOrganizeRequest,
  type AiOrganizeResponse,
  type AiProvider,
  type AiSettings,
  type AiTidyResponse,
  type FlowContent,
} from '@trama/core';
import { z } from 'zod';
import { createCaller } from './http';

/** O que as telas usam da API de IA (apps/api, rotas `/ai`). A chave só vai, nunca volta. */
/** `GET /ai/settings`: sem a chave de cifra no servidor, `enabled` é falso e nada é guardado. */
export interface AiSettingsState {
  settings: AiSettings | null;
  enabled: boolean;
}

export interface AiApi {
  /** As escolhas (`null` até a primeira) e se a IA está ligada no servidor. */
  getSettings(): Promise<AiSettingsState>;
  saveSettings(settings: AiSettings): Promise<AiSettings>;
  /** Só o resumo de cada chave guardada (provedor, 4 últimos caracteres, data). */
  listKeys(): Promise<AiKeySummary[]>;
  /** A API testa a chave com o provedor antes de guardar; chave recusada vira erro `key_rejected`. */
  saveKey(provider: AiProvider, apiKey: string): Promise<AiKeySummary>;
  deleteKey(provider: AiProvider): Promise<void>;
  /** Os modelos que o provedor libera para a conta da pessoa. */
  listModels(provider: AiProvider): Promise<AiModel[]>;
  /** Tokens e custo aproximado, antes de enviar (etapa 3.3). */
  estimate(request: AiOrganizeRequest): Promise<AiEstimateResponse>;
  /** Organiza o texto no formato pedido (etapa 3.3). */
  organize(request: AiOrganizeRequest): Promise<AiOrganizeResponse>;
  /** Arruma o quadro: a IA devolve grupos e sugestões; quem aplica é o site (`applyTidy`). */
  tidy(flow: FlowContent): Promise<AiTidyResponse>;
}

interface Config {
  baseUrl: string;
  getToken: () => Promise<string | null>;
  fetch?: typeof fetch;
}

export function createAiApi(config: Config): AiApi {
  const call = createCaller(config);
  const json = (method: string, body: unknown): RequestInit => ({
    method,
    body: JSON.stringify(body),
  });
  const path = (provider: AiProvider) => encodeURIComponent(provider);
  return {
    getSettings: () => call('/ai/settings', aiSettingsResponseSchema),
    saveSettings: (settings) => call('/ai/settings', aiSettingsSchema, json('PUT', settings)),
    async listKeys() {
      return (await call('/ai/keys', aiKeysResponseSchema)).keys;
    },
    saveKey: (provider, apiKey) =>
      call(`/ai/keys/${path(provider)}`, aiKeySummarySchema, json('PUT', { apiKey })),
    deleteKey: (provider) =>
      call(`/ai/keys/${path(provider)}`, z.undefined(), { method: 'DELETE' }),
    async listModels(provider) {
      return (await call(`/ai/models/${path(provider)}`, aiModelsResponseSchema)).models;
    },
    estimate: (request) => call('/ai/estimate', aiEstimateResponseSchema, json('POST', request)),
    organize: (request) => call('/ai/organize', aiOrganizeResponseSchema, json('POST', request)),
    tidy: (flow) => call('/ai/tidy', aiTidyResponseSchema, json('POST', { flow })),
  };
}
