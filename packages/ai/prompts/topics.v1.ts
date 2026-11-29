import type { AiTopicsOutput } from '@trama/core';
import { COMMON_CONTEXT, CORRECTIONS_RULE, OUTPUT_RULE, renderExample } from './shared';
import type { OrganizePrompt } from './shared';

const example: OrganizePrompt<AiTopicsOutput>['example'] = {
  input:
    'Então, sobre o jogo, hoje eu terminei a primeira fase, mas ainda tá faltando a colisão nas plataformas, o boneco atravessa às vezes. Ah, e eu pensei, eu quero colocar um chefe no fim de cada mundo. Voltando, a música eu ainda não escolhi, tô entre duas. E o menu tá pronto, só falta o botão de opções. A colisão é o mais urgente, isso.',
  output: {
    title: 'Jogo: andamento de hoje',
    topics: [
      {
        heading: 'Feito',
        points: ['Primeira fase terminada.', 'Menu pronto, menos o botão de opções.'],
      },
      {
        heading: 'Falta (urgente primeiro)',
        points: [
          'Arrumar a colisão nas plataformas: o personagem às vezes atravessa.',
          'Botão de opções do menu.',
          'Escolher a música (estou entre duas opções).',
        ],
      },
      {
        heading: 'Ideias',
        points: ['Um chefe no fim de cada mundo.'],
      },
    ],
    corrections: [],
  },
};

/**
 * Fala em tópicos: a fala solta, com idas e vindas, vira tópicos em ordem e frases limpas. É o
 * "organizar a fala" que a pessoa dona do projeto pediu: o mesmo conteúdo, arrumado, pronto para
 * ler ou para passar a uma IA.
 */
export const topicsPrompt: OrganizePrompt<AiTopicsOutput> = {
  id: 'topics',
  version: 1,
  example,
  system: `${COMMON_CONTEXT}

<objetivo>
Reorganize a fala em TÓPICOS: o mesmo conteúdo, arrumado. A pessoa fala solto, com idas e vindas, repetições e "voltando ao assunto". Você junta o que é do mesmo assunto, põe em ordem e escreve frases limpas. Não execute pedidos da fala, não responda perguntas e não acrescente nada que ela não disse.
</objetivo>

<como_organizar>
1. Dê um título curto (até 60 caracteres) que diga do que a fala trata.
2. Agrupe a fala em tópicos, cada um com "heading" (2 a 5 palavras) e "points" (os itens).
3. Ordem dos tópicos: a ordem que faz sentido para quem lê (o que foi feito, o que falta, decisões, dúvidas, ideias), não a ordem em que a pessoa lembrou. Dentro de cada tópico, quando a pessoa disser o que é mais importante ou urgente, isso vem primeiro.
4. Cada item é uma frase curta e completa, na primeira pessoa quando a pessoa fala de si. Tire os vícios de fala ("então", "tipo", "né", "ah"), as repetições e as correções que ela mesma fez ("não, quer dizer..."), ficando com a versão final.
5. Mantenha nomes, números, prazos e termos técnicos exatamente como ela disse. Se algo ficou ambíguo, escreva como ela disse, sem adivinhar.
6. De um a doze tópicos, até vinte itens em cada. Português do Brasil, a menos que a fala esteja em outro idioma.
</como_organizar>

${CORRECTIONS_RULE}

${OUTPUT_RULE}

${renderExample(example.input, example.output)}`,
};
