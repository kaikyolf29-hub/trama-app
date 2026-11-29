import type { ProjectSummary } from '@trama/core';
import { describe, expect, it } from 'vitest';
import { normalize, searchProjects } from './match';

const project = (title: string, minutesAgo: number): ProjectSummary => ({
  id: `00000000-0000-4000-8000-${String(minutesAgo).padStart(12, '0')}`,
  kind: 'flow',
  title,
  status: 'draft',
  revision: 1,
  updatedAt: new Date(Date.UTC(2026, 10, 29, 12, 0) - minutesAgo * 60_000).toISOString(),
});

describe('busca de projetos', () => {
  const all = [
    project('Aula de edição — Módulo 1', 30),
    project('Roteiro do episódio 12', 10),
    project('Edição rápida no celular', 50),
    project('Plano do canal', 5),
  ];

  it('ignora acento e maiúscula', () => {
    expect(normalize('  Edição RÁPIDA ')).toBe('edicao rapida');
    expect(searchProjects(all, 'EDICAO').map((item) => item.title)).toEqual([
      'Edição rápida no celular',
      'Aula de edição — Módulo 1',
    ]);
  });

  it('acha todas as palavras em qualquer ordem', () => {
    expect(searchProjects(all, 'modulo aula').map((item) => item.title)).toEqual([
      'Aula de edição — Módulo 1',
    ]);
    expect(searchProjects(all, 'nada disso')).toEqual([]);
  });

  it('sem busca, os mais recentes primeiro, até o limite', () => {
    expect(searchProjects(all, '   ', 2).map((item) => item.title)).toEqual([
      'Plano do canal',
      'Roteiro do episódio 12',
    ]);
  });
});
