import type { AiOrganizeFormat } from '@trama/core';
import { flowPrompt } from './flow.v1';
import { planPrompt } from './plan.v1';
import { promptPrompt } from './prompt.v1';
import { scriptPrompt } from './script.v1';
import { tidyPrompt } from './tidy.v1';
import { topicsPrompt } from './topics.v1';

export { wrapBoard, wrapSpeech, type OrganizePrompt } from './shared';
export { flowPrompt, planPrompt, promptPrompt, scriptPrompt, tidyPrompt, topicsPrompt };

/** O prompt em uso para arrumar um quadro que já existe. */
export const TIDY_PROMPT = tidyPrompt;

/** O prompt em uso de cada formato. Para trocar a versão, aponte para o arquivo novo. */
export const ORGANIZE_PROMPTS = {
  flow: flowPrompt,
  script: scriptPrompt,
  plan: planPrompt,
  prompt: promptPrompt,
  topics: topicsPrompt,
} as const satisfies Record<AiOrganizeFormat, unknown>;
