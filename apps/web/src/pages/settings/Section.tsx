import { cn } from '@trama/ui';
import { useId, type ReactNode } from 'react';
import { sectionAnchor } from './anchors';

interface SectionProps {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** Etapa futura: aparece no lugar, mas desligada. */
  disabled?: boolean;
}

/**
 * Uma seção das Configurações, como as do Notion: o título com uma linha embaixo, a explicação e
 * o conteúdo, sem caixa em volta. O id vem do título, para o menu da esquerda levar até ela.
 */
export function Section({ title, description, children, disabled }: SectionProps) {
  const id = useId();
  return (
    <section
      id={sectionAnchor(title)}
      aria-labelledby={id}
      aria-disabled={disabled || undefined}
      className={cn('flex scroll-mt-8 flex-col', disabled && 'opacity-60')}
    >
      <div className="border-b border-border-subtle pb-3">
        <h2 id={id} className="text-[16px] font-semibold text-text-strong">
          {title}
        </h2>
        {description && <p className="mt-1 text-[14px] text-text-muted">{description}</p>}
      </div>
      <div className="pt-5">{children}</div>
    </section>
  );
}

/** "Salvo" ao lado do botão, anunciado pelo leitor de tela. */
export function SavedNote({ show }: { show: boolean }) {
  return (
    <span role="status" className="text-[13px] text-done-text">
      {show ? 'Salvo' : ''}
    </span>
  );
}
