import type { PageIcon } from '@trama/core';
import {
  CameraIcon,
  CodeIcon,
  FolderIcon,
  GameIcon,
  HeartIcon,
  MusicIcon,
  PenIcon,
  RocketIcon,
  StarIcon,
  StudyIcon,
  VideoIcon,
  WorkIcon,
} from '@trama/ui/icons';
import type { ComponentType } from 'react';

type Icon = ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>;

/** O desenho de cada ícone de página (o dado guarda só o nome, nunca emoji). */
export const pageIconComponents: Record<PageIcon, Icon> = {
  folder: FolderIcon,
  gamepad: GameIcon,
  video: VideoIcon,
  book: StudyIcon,
  rocket: RocketIcon,
  code: CodeIcon,
  music: MusicIcon,
  camera: CameraIcon,
  pen: PenIcon,
  star: StarIcon,
  heart: HeartIcon,
  briefcase: WorkIcon,
};
