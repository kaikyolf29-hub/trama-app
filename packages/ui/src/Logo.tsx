import { useId } from 'react';
import { colors } from '../tokens';
import { cn } from './cn';

/**
 * O "T" no estilo das letras do GTA (pedido da pessoa dona do projeto, 29 nov 2026): grosso,
 * com as pontas da barra abertas como serifas de cartaz, contorno preto pesado e sombra dura,
 * sobre o pôr do sol de Vice City (rosa, roxo e azul). A haste termina no ponto de conexão do
 * Trama. Desenhado aqui, sem a fonte nem a marca do jogo.
 */
const T_PATH =
  'M9.2 8.4 Q22.5 10.2 35.8 8.4 L36.6 20.2 L32.6 17.8 H27.6 V27.8 H17.4 V17.8 H12.4 L8.4 20.2 Z';
/** Onde a sombra dura cai (para a direita e para baixo, como nos cartazes). */
const SHADOW = 'translate(1.4 1.4)';

interface LogoMarkProps {
  /** Lado em px. */
  size?: number;
  className?: string;
  /** Texto para leitores de tela; sem ele, o logo é decorativo. */
  title?: string;
}

/**
 * O símbolo: o "T" grosso, com contorno e sombra dura, num painel de borda grossa (como os
 * quadros das capas do jogo), terminando num ponto de conexão. O painel é o único degradê do
 * Trama: rosa no alto à esquerda, roxo no meio e azul embaixo à direita.
 */
export function LogoMark({ size = 32, className, title }: LogoMarkProps) {
  // Um id por logo: com vários na página (barra lateral, cabeçalho), cada um acha o seu degradê.
  const sky = `trama-vice-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const outline = {
    stroke: colors.brandShadow,
    strokeWidth: 1.7,
    strokeLinejoin: 'round' as const,
  };
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className={cn('shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <linearGradient id={sky} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0.12" stopColor={colors.brandSunset} />
          <stop offset="0.55" stopColor={colors.brandDusk} />
          <stop offset="0.95" stopColor={colors.brandSea} />
        </linearGradient>
      </defs>
      {/* O painel: sombra dura e borda grossa, de canto quase reto, com o céu de Vice City. */}
      <rect x="4" y="4" width="42" height="42" rx="3" fill={colors.brandShadow} />
      <rect
        x="1.5"
        y="1.5"
        width="42"
        height="42"
        rx="3"
        fill={`url(#${sky})`}
        stroke={colors.brandShadow}
        strokeWidth="2.2"
      />
      {/* A sombra da letra e do ponto. */}
      <g transform={SHADOW} fill={colors.brandShadow} {...outline}>
        <path d={T_PATH} />
        <circle cx="22.5" cy="32.4" r="4.4" />
      </g>
      {/* A letra e o ponto, claros, com o contorno pesado. */}
      <g fill={colors.brandPaper} {...outline}>
        <path d={T_PATH} />
        <circle cx="22.5" cy="32.4" r="4.4" />
      </g>
      <circle cx="22.5" cy="32.4" r="1.5" fill={colors.brandInk} />
    </svg>
  );
}

interface LogoProps {
  /** Altura do símbolo em px; o nome acompanha. */
  size?: number;
  className?: string;
}

/** Símbolo e nome. O nome usa a Lora, como na tela 8. */
export function Logo({ size = 32, className }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={size} />
      <span
        className="font-serif font-semibold tracking-tight text-text-strong"
        style={{ fontSize: Math.round(size * 0.72), lineHeight: 1 }}
      >
        Trama
      </span>
    </span>
  );
}
