import { cn } from '@trama/ui';
import { useEffect, useState } from 'react';
import { sectionAnchor } from './anchors';

export interface SettingsNavGroup {
  title: string;
  /** Os títulos das seções do grupo, na ordem da tela. */
  items: string[];
}

/**
 * O menu da esquerda das Configurações, como o do Notion: os grupos ("Minha conta",
 * "Preferências", "Integrações") e as seções. Um clique rola até a seção, e a seção que está
 * no alto da tela fica marcada enquanto a pessoa rola. Só em tela larga.
 */
export function SettingsNav({ groups }: { groups: SettingsNavGroup[] }) {
  const anchors = groups.flatMap((group) => group.items.map(sectionAnchor));
  const [active, setActive] = useState(anchors[0]);
  const key = anchors.join(' ');

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    // A seção que cruza a faixa de cima da tela (os 30% do alto) é a marcada.
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: '0px 0px -70% 0px' },
    );
    for (const anchor of key.split(' ')) {
      const section = document.getElementById(anchor);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [key]);

  const go = (anchor: string) => {
    setActive(anchor);
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    document
      .getElementById(anchor)
      ?.scrollIntoView?.({ behavior: still ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <nav
      aria-label="Seções das configurações"
      className="sticky top-16 hidden w-48 shrink-0 flex-col gap-4 self-start lg:flex"
    >
      {groups.map((group) => (
        <div key={group.title} className="flex flex-col">
          <p className="flex h-7 items-center px-2 text-[12px] font-semibold text-text-muted">
            {group.title}
          </p>
          {group.items.map((title) => {
            const anchor = sectionAnchor(title);
            const current = anchor === active;
            return (
              <a
                key={anchor}
                href={`#${anchor}`}
                aria-current={current ? 'location' : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  go(anchor);
                }}
                className={cn(
                  'flex h-[30px] items-center rounded-control px-2 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-selection',
                  current
                    ? 'bg-hover font-medium text-text-strong'
                    : 'text-text-muted hover:bg-hover hover:text-text-strong',
                )}
              >
                {title}
              </a>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
