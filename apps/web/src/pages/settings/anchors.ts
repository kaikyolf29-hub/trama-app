/** A âncora de uma seção das Configurações ("Fuso horário" → "fuso-horario"), para o menu. */
export function sectionAnchor(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
