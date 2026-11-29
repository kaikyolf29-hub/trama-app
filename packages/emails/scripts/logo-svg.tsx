import { LogoMark } from '@trama/ui';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// O `tsx` compila o @trama/ui com o JSX clássico (que chama `React.createElement`).
Object.assign(globalThis, { React });

/**
 * O símbolo do Trama (`LogoMark`, com as cores dos tokens) como um SVG solto, para o favicon e o
 * logo dos e-mails. Uso (da raiz):
 *   pnpm --filter @trama/emails exec tsx scripts/logo-svg.tsx 48 > apps/web/public/favicon.svg
 *   rsvg-convert -w 80 -h 80 apps/web/public/favicon.svg -o apps/web/public/email/logo.png
 */
const size = Number(process.argv[2] ?? 48);
process.stdout.write(
  `${renderToStaticMarkup(<LogoMark size={size} />).replace(
    '<svg ',
    '<svg xmlns="http://www.w3.org/2000/svg" ',
  )}\n`,
);
