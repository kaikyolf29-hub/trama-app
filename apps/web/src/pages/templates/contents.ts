import type { ProjectTemplate } from '@trama/core';

/** Uma frase com o que vem dentro do modelo ("8 blocos · 2 molduras · 4 passos da aula"). */
export function templateContents(template: ProjectTemplate): string {
  if (template.kind === 'script') {
    const scenes = template.content().scenes.length;
    return scenes === 1 ? '1 cena' : `${String(scenes)} cenas`;
  }
  if (template.kind === 'page') return 'Tarefas e atualizações';
  const flow = template.content();
  const parts: string[] = [];
  const count = (n: number, one: string, many: string) =>
    parts.push(`${String(n)} ${n === 1 ? one : many}`);
  if (flow.blocks.length === 0 && flow.frames.length === 0) return 'Quadro vazio';
  count(flow.blocks.length, 'bloco', 'blocos');
  if (flow.frames.length > 0) count(flow.frames.length, 'moldura', 'molduras');
  if (flow.arrows.length > 0) count(flow.arrows.length, 'seta', 'setas');
  if (flow.presentation.length > 0)
    count(flow.presentation.length, 'passo da aula', 'passos da aula');
  return parts.join(' · ');
}
