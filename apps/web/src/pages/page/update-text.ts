export type UpdatePiece =
  | { kind: 'heading'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'text'; text: string };

/** Lê o texto de uma atualização: "## " vira tópico, linhas com "- " viram lista, o resto é texto. */
export function parseUpdateText(text: string): UpdatePiece[] {
  const pieces: UpdatePiece[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (line.trim() === '') continue;
    const heading = /^#{1,3}\s+(.*)$/.exec(line.trim());
    if (heading) {
      pieces.push({ kind: 'heading', text: heading[1] ?? '' });
      continue;
    }
    const item = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (item) {
      const last = pieces.at(-1);
      if (last?.kind === 'list') last.items.push(item[1] ?? '');
      else pieces.push({ kind: 'list', items: [item[1] ?? ''] });
      continue;
    }
    pieces.push({ kind: 'text', text: line.trim() });
  }
  return pieces;
}
