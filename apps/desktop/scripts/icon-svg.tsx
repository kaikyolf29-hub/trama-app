import { LogoMark } from '@trama/ui';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// O `tsx` compila o @trama/ui com o JSX clássico (que chama `React.createElement`).
Object.assign(globalThis, { React });

/**
 * O SVG do ícone do app: o mesmo símbolo do site (`LogoMark`, com as cores dos tokens), num
 * quadrado de 1024 px. `pnpm --filter @trama/desktop app:icon` gera o PNG e os ícones de cada
 * sistema a partir dele.
 */
const svg = renderToStaticMarkup(<LogoMark size={1024} />).replace(
  '<svg ',
  '<svg xmlns="http://www.w3.org/2000/svg" ',
);
process.stdout.write(`${svg}\n`);
