import type { ProjectSummary } from '@trama/core';

/** Minúsculas e sem acento: "Edição" acha "edicao" e o contrário. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/**
 * Os projetos cujo nome tem todas as palavras da busca, em qualquer ordem. Os que começam com a
 * busca vêm primeiro; depois, do editado mais recente ao mais antigo. Busca vazia devolve os mais
 * recentes. No máximo `limit`.
 */
export function searchProjects(
  projects: readonly ProjectSummary[],
  query: string,
  limit = 8,
): ProjectSummary[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const recent = (a: ProjectSummary, b: ProjectSummary) => b.updatedAt.localeCompare(a.updatedAt);
  if (words.length === 0) return [...projects].sort(recent).slice(0, limit);
  const whole = words.join(' ');
  return projects
    .map((project) => ({ project, title: normalize(project.title) }))
    .filter(({ title }) => words.every((word) => title.includes(word)))
    .sort(
      (a, b) =>
        Number(b.title.startsWith(whole)) - Number(a.title.startsWith(whole)) ||
        recent(a.project, b.project),
    )
    .slice(0, limit)
    .map(({ project }) => project);
}
