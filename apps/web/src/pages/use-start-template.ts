import { useNavigate } from '@tanstack/react-router';
import { createRequestFromProjectTemplate, type ProjectTemplate } from '@trama/core';
import { useState } from 'react';
import { useServices } from '../services';

/**
 * Criar um projeto a partir de um modelo e abrir: "Falar e organizar" abre a tela de voz
 * (tela 5); o "Roteiro de vídeo", o editor de roteiro; a "Página de projeto", a página; os
 * outros, o quadro. Usado no Início e em Templates.
 */
export function useStartTemplate() {
  const { projects } = useServices();
  const navigate = useNavigate();
  const [creating, setCreating] = useState<ProjectTemplate['id'] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async (template: ProjectTemplate) => {
    if (!projects || creating) return;
    setCreating(template.id);
    setError(null);
    try {
      const project = await projects.create(createRequestFromProjectTemplate(template));
      await navigate({
        to: template.id === 'voice' ? '/p/$projectId/falar' : '/p/$projectId',
        params: { projectId: project.id },
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não deu para criar o projeto.');
      setCreating(null);
    }
  };

  return { available: projects !== null, creating, error, start };
}
