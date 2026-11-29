import { localMedia, type CanvasMedia } from '@trama/canvas';
import { DEFAULT_TIME_ZONE } from '@trama/core';
import { createContext, useContext } from 'react';
import type { DriveApi } from './api/drive-api';
import { DRIVE_COPY_INTERVAL } from './api/drive-copier';
import { AUTOSAVE_DELAY } from './api/autosave';
import type { AccountApi } from './api/account-api';
import type { AgendaApi } from './api/agenda-api';
import type { AiApi } from './api/ai-api';
import type { ConnectorsApi } from './api/connectors-api';
import type { LessonsApi } from './api/lessons-api';
import type { NotebooksApi } from './api/notebooks-api';
import type { ProjectsApi } from './api/projects-api';
import type { ShareApi, SharedFlowsApi } from './api/share-api';
import type { PickDriveFile } from './drive/picker';
import type { VoiceServices } from './voice/services';

/** O que as telas usam fora do login: a API de projetos e onde guardar imagens. */
export interface Services {
  /** null quando o site não tem a API configurada (VITE_API_URL). */
  projects: ProjectsApi | null;
  /** Eventos da Agenda (null sem API configurada, como `projects`). */
  agenda: AgendaApi | null;
  /** Aulas dos cadernos de Estudos (null sem API configurada). */
  lessons: LessonsApi | null;
  /** Cadernos de Estudos (null sem API configurada). */
  notebooks: NotebooksApi | null;
  /** Google Drive (conectar, copiar, abrir); null quando o site não tem a API. */
  drive: DriveApi | null;
  /** Perfil (Configurações) e e-mail de boas-vindas; null quando o site não tem a API. */
  account: AccountApi | null;
  /** Chaves, modelos e organização por IA (Configurações → IA); null quando o site não tem a API. */
  ai: AiApi | null;
  /** Conector MCP (consentimento e Configurações → Conectores); null sem VITE_MCP_URL. */
  connectors: ConnectorsApi | null;
  /** O link só para leitura de um fluxo (etapa 4.1); null sem API configurada. */
  share: ShareApi | null;
  /** O que o link mostra, sem login; null sem API configurada. */
  sharedFlows: SharedFlowsApi | null;
  /** As imagens do quadro do link (sem login). */
  sharedMedia: CanvasMedia;
  /** Endereço do site, para montar o link (`/s/<token>`). */
  appUrl: string;
  /** O seletor de arquivos do Google; null quando faltam a chave de API e o ID do cliente. */
  pickDriveFile: PickDriveFile | null;
  /** Imagens do quadro de uma pessoa (Supabase Storage); sem armazenamento, ficam na aba. */
  mediaFor: (userId: string) => CanvasMedia;
  /** Espera antes de salvar sozinho; os testes encurtam. */
  autosaveDelay: number;
  /** Intervalo da cópia para o Drive; os testes encurtam. */
  driveCopyInterval: number;
  /** Espera, em ms, antes de pedir a estimativa de custo da IA; os testes encurtam. */
  aiEstimateDelay?: number;
  /** Microfone e Whisper da tela "Falar e organizar"; sem isto, usa os de verdade. */
  voice?: VoiceServices;
  /** Leva o navegador a outro site (a tela de consentimento do Google); os testes trocam. */
  redirectTo: (url: string) => void;
  /**
   * Fuso horário de reserva: vale quando o perfil não chega (sem API ou com erro). Com a API, as
   * telas usam o fuso do perfil (`useProfile`).
   */
  timeZone: string;
  /** O relógio das telas; os testes fixam. */
  now: () => Date;
}

export const defaultServices: Services = {
  projects: null,
  agenda: null,
  lessons: null,
  notebooks: null,
  drive: null,
  account: null,
  ai: null,
  connectors: null,
  share: null,
  sharedFlows: null,
  sharedMedia: localMedia,
  appUrl: typeof window === 'undefined' ? '' : window.location.origin,
  pickDriveFile: null,
  mediaFor: () => localMedia,
  autosaveDelay: AUTOSAVE_DELAY,
  driveCopyInterval: DRIVE_COPY_INTERVAL,
  redirectTo: (url) => window.location.assign(url),
  timeZone: DEFAULT_TIME_ZONE,
  now: () => new Date(),
};

export const ServicesContext = createContext<Services>(defaultServices);

export function useServices(): Services {
  return useContext(ServicesContext);
}
