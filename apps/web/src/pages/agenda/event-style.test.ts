import type { AgendaEvent } from '@trama/core';
import { describe, expect, it } from 'vitest';
import { eventHeadline, eventStyles, eventSubline, openableProjectId } from './event-style';

const base: AgendaEvent = {
  id: '00000000-0000-4000-8000-000000000009',
  type: 'created',
  occurredAt: '2026-11-29T10:00:00-03:00',
  projectId: '00000000-0000-4000-8000-000000000001',
  projectKind: 'flow',
  lessonId: null,
  title: 'Episódio 12',
  detail: null,
  source: 'auto',
  createdAt: '2026-11-29T10:00:00-03:00',
};

describe('linhas de cada evento da Agenda', () => {
  it('projeto: o tipo na primeira linha e o nome na segunda', () => {
    expect(eventHeadline(base)).toBe('Fluxo criado');
    expect(eventSubline(base)).toBe('Episódio 12');
  });

  it('selo marcado: o texto do selo, depois o cartão e o fluxo, e abre o fluxo', () => {
    const badge: AgendaEvent = {
      ...base,
      type: 'badge',
      title: 'Vídeo pronto',
      detail: 'Thumbnail do vídeo 12 · Episódio 12',
    };
    expect(eventHeadline(badge)).toBe('Vídeo pronto');
    expect(eventSubline(badge)).toBe('Thumbnail do vídeo 12 · Episódio 12');
    expect(openableProjectId(badge)).toBe(base.projectId);
    expect(eventStyles.badge.chip).toBe(eventStyles.completed.chip);
  });
});
