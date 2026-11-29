import {
  aiKeyLast4,
  type AiKeySummary,
  type AiModel,
  type AiOrganizeRequest,
  type AiOrganizeResponse,
  type AiProvider,
  type AiSettings,
  type AiTidyResponse,
  type FlowContent,
} from '@trama/core';
import { vi } from 'vitest';
import type { AiApi } from '../api/ai-api';
import { ApiError } from '../api/http';
import { sampleEstimate, sampleResponses } from './ai-samples';

const model = (id: string, name: string): AiModel => ({
  id,
  name,
  maxInputTokens: 200_000,
  maxOutputTokens: 64_000,
});

/** API de IA em memória para os testes das telas. */
export function createFakeAi(
  initial: { settings?: AiSettings | null; keys?: AiKeySummary[]; enabled?: boolean } = {},
) {
  const state = {
    settings: initial.settings ?? (null as AiSettings | null),
    /** Falso: o servidor está sem a chave de cifra (a IA não está ligada). */
    enabled: initial.enabled ?? true,
    keys: new Map<AiProvider, AiKeySummary>((initial.keys ?? []).map((key) => [key.provider, key])),
    /** Chaves coladas, na ordem em que chegaram (só a tela de teste vê). */
    sent: [] as { provider: AiProvider; apiKey: string }[],
    saved: [] as AiSettings[],
    deleted: [] as AiProvider[],
    /** Chaves que o "provedor" recusa. */
    rejected: new Set<string>(),
    models: {
      anthropic: [
        model('claude-opus-5-5', 'Claude Opus 5.5'),
        model('claude-sonnet-5-5', 'Claude Sonnet 5.5'),
        model('claude-haiku-5-5', 'Claude Haiku 5.5'),
      ],
      google: [model('gemini-3-pro', 'Gemini 3 Pro'), model('gemini-3-flash', 'Gemini 3 Flash')],
      openai: [model('gpt-5', 'gpt-5'), model('o4-mini', 'o4-mini')],
    } as Record<AiProvider, AiModel[]>,
    /** Mensagem da próxima chamada à API, gasta ao falhar. */
    failNext: null as { message: string; code?: ApiError['code'] } | null,
    /** Falha só na lista de modelos (gasta ao falhar). */
    failModels: null as { message: string; code?: ApiError['code'] } | null,
    now: '2026-11-28T12:00:00.000Z',
    /** O que `estimate` responde; um erro faz a próxima chamada falhar. */
    estimate: sampleEstimate,
    /** Pedidos de estimativa e de organizar que chegaram, na ordem. */
    estimates: [] as AiOrganizeRequest[],
    organized: [] as AiOrganizeRequest[],
    /** A resposta de `organize` por formato; troque para testar outra saída. */
    responses: { ...sampleResponses } as Record<AiOrganizeRequest['format'], AiOrganizeResponse>,
    /** Erro das próximas chamadas de organizar (uma por item, na ordem). */
    organizeFailures: [] as { message: string; code?: ApiError['code']; status?: number }[],
    estimateFailure: null as { message: string; code?: ApiError['code'] } | null,
    /** Se definido, `organize` só responde quando o teste chama isto (para ver o carregando). */
    hold: null as Promise<void> | null,
    /** Quadros que foram para "arrumar". */
    tidied: [] as FlowContent[],
    /** A resposta de arrumar: por padrão, um grupo com os dois primeiros blocos e uma sugestão. */
    tidyResponse: (flow: FlowContent): AiTidyResponse => ({
      provider: 'anthropic',
      model: 'claude-haiku-5-5',
      usage: { inputTokens: 900, outputTokens: 120 },
      output: {
        groups: [{ title: 'Produção', blockIds: flow.blocks.slice(0, 2).map((block) => block.id) }],
        nextSteps: ['Gravar a introdução'],
      },
    }),
  };
  const fail = () => {
    const next = state.failNext;
    state.failNext = null;
    return next ? new ApiError(next.message, 422, next.code) : null;
  };
  const api: AiApi = {
    getSettings() {
      const error = fail();
      return error
        ? Promise.reject(error)
        : Promise.resolve({ settings: state.settings, enabled: state.enabled });
    },
    saveSettings(settings) {
      const error = fail();
      if (error) return Promise.reject(error);
      state.settings = settings;
      state.saved.push(settings);
      return Promise.resolve(settings);
    },
    listKeys: () => Promise.resolve([...state.keys.values()]),
    saveKey(provider, apiKey) {
      const error = fail();
      if (error) return Promise.reject(error);
      state.sent.push({ provider, apiKey });
      if (state.rejected.has(apiKey)) {
        return Promise.reject(
          new ApiError(
            'O provedor recusou a chave. Confira se ela está ativa.',
            422,
            'key_rejected',
          ),
        );
      }
      const summary: AiKeySummary = { provider, last4: aiKeyLast4(apiKey), savedAt: state.now };
      state.keys.set(provider, summary);
      return Promise.resolve(summary);
    },
    deleteKey(provider) {
      const error = fail();
      if (error) return Promise.reject(error);
      state.keys.delete(provider);
      state.deleted.push(provider);
      return Promise.resolve();
    },
    listModels(provider) {
      const next = state.failModels;
      state.failModels = null;
      const error = next ? new ApiError(next.message, 422, next.code) : fail();
      return error ? Promise.reject(error) : Promise.resolve(state.models[provider]);
    },
    estimate: vi.fn((request: AiOrganizeRequest) => {
      state.estimates.push(request);
      if (state.estimateFailure) {
        const { message, code } = state.estimateFailure;
        return Promise.reject(new ApiError(message, 422, code));
      }
      return Promise.resolve(state.estimate);
    }),
    organize: vi.fn(async (request: AiOrganizeRequest) => {
      state.organized.push(request);
      if (state.hold) await state.hold;
      const failure = state.organizeFailures.shift();
      if (failure) throw new ApiError(failure.message, failure.status ?? 422, failure.code);
      return state.responses[request.format];
    }),
    tidy: vi.fn((flow: FlowContent) => {
      state.tidied.push(flow);
      const failure = state.organizeFailures.shift();
      if (failure) {
        return Promise.reject(new ApiError(failure.message, failure.status ?? 422, failure.code));
      }
      return Promise.resolve(state.tidyResponse(flow));
    }),
  };
  return { api, state };
}
