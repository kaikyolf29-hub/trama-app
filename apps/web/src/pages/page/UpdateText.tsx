import type { ReactNode } from 'react';
import { parseUpdateText } from './update-text';

/** O texto de uma atualização, como no Notion: tópicos, listas e parágrafos (só texto, sem HTML). */
export function UpdateText({ text }: { text: string }): ReactNode {
  return (
    <div className="flex flex-col gap-1.5 text-[15px] leading-relaxed text-text">
      {parseUpdateText(text).map((piece, index) => {
        if (piece.kind === 'heading') {
          return (
            <h4 key={index} className="pt-1 text-[14px] font-semibold text-text-strong">
              {piece.text}
            </h4>
          );
        }
        if (piece.kind === 'list') {
          return (
            <ul key={index} className="flex list-disc flex-col gap-0.5 pl-5 marker:text-text-muted">
              {piece.items.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          );
        }
        return <p key={index}>{piece.text}</p>;
      })}
    </div>
  );
}
