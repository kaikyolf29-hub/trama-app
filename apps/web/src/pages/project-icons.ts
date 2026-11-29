import type { ProjectKind, ProjectTemplate } from '@trama/core';
import {
  BoardIcon,
  DocIcon,
  LessonIcon,
  MindMapIcon,
  PlanIcon,
  ScriptIcon,
  ShapeIcon,
  StudyIcon,
  VideoIcon,
  VoiceIcon,
} from '@trama/ui/icons';
import type { ComponentType } from 'react';

export type IconComponent = ComponentType<{
  size?: number;
  strokeWidth?: number;
  className?: string;
  'aria-hidden'?: boolean;
}>;

/** O ícone de cada tipo de projeto, o mesmo na barra lateral, nos cartões e na lista. */
export const projectKindIcons: Record<ProjectKind, IconComponent> = {
  page: DocIcon,
  flow: BoardIcon,
  script: ScriptIcon,
  notebook: StudyIcon,
};

/** O ícone de cada modelo da tela Início e da tela Templates. */
export const templateIcons: Record<ProjectTemplate['id'], IconComponent> = {
  page: DocIcon,
  blank: BoardIcon,
  mindmap: MindMapIcon,
  visual: ShapeIcon,
  lesson: LessonIcon,
  video: VideoIcon,
  plan: PlanIcon,
  script: ScriptIcon,
  voice: VoiceIcon,
};
