import type { ProjectShare, ProjectVersion } from '@trama/core';
import type { ProjectStore, SharedFlowReader, StoredProject } from './store';

/**
 * Armazém em memória com as mesmas regras do banco (save_project): revisão sobe a cada
 * gravação, conflito guarda a gravação substituída. Só para testes.
 */
export function createMemoryStore(clock: () => Date = () => new Date()): ProjectStore & {
  projects: Map<string, StoredProject>;
  shares: Map<string, ProjectShare>;
  /** O que o link público mostraria (como a função shared_flow do banco). */
  sharedFlows: SharedFlowReader;
} {
  const projects = new Map<string, StoredProject>();
  const shares = new Map<string, ProjectShare>();
  const newToken = () =>
    (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, '').toLowerCase();
  const versions = new Map<string, (ProjectVersion & { content: unknown })[]>();
  let nextVersion = 1;
  const now = () => clock().toISOString();
  const keep = (id: string, project: StoredProject, reason: ProjectVersion['reason']) => {
    const list = versions.get(id) ?? [];
    list.unshift({
      id: nextVersion++,
      revision: project.revision,
      reason,
      savedAt: now(),
      content: project.content,
    });
    versions.set(id, list);
  };

  return {
    projects,
    shares,
    sharedFlows: {
      get: (token) => {
        const id = [...shares.entries()].find(([, share]) => share.token === token)?.[0];
        const project = id === undefined ? undefined : projects.get(id);
        return Promise.resolve(
          project?.kind === 'flow'
            ? { title: project.title, content: project.content, updatedAt: project.updatedAt }
            : null,
        );
      },
    },
    list: () =>
      Promise.resolve(
        [...projects.values()]
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .map(({ id, kind, title, status, revision, updatedAt }) => ({
            id,
            kind,
            title,
            status,
            revision,
            updatedAt,
          })),
      ),
    listByKind: (kind) =>
      Promise.resolve(
        [...projects.values()]
          .filter((project) => project.kind === kind)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)),
      ),
    get: (id) => Promise.resolve(projects.get(id) ?? null),
    kindOf: (id) => Promise.resolve(projects.get(id)?.kind ?? null),
    create: ({ kind, title, content }) => {
      const at = now();
      const project: StoredProject = {
        id: crypto.randomUUID(),
        kind,
        title,
        status: 'draft',
        revision: 1,
        driveFileId: null,
        createdAt: at,
        updatedAt: at,
        content,
      };
      projects.set(project.id, project);
      return Promise.resolve(project);
    },
    update: (id, { title, status }) => {
      const project = projects.get(id);
      if (!project) return Promise.resolve(null);
      const updated = {
        ...project,
        title: title ?? project.title,
        status: status ?? project.status,
        updatedAt: now(),
      };
      projects.set(id, updated);
      return Promise.resolve({
        id: updated.id,
        kind: updated.kind,
        title: updated.title,
        status: updated.status,
        revision: updated.revision,
        updatedAt: updated.updatedAt,
      });
    },
    save: (id, { content, title, baseRevision }) => {
      const project = projects.get(id);
      if (!project) return Promise.resolve(null);
      const overwrote = project.revision !== baseRevision;
      if (overwrote) keep(id, project, 'conflict');
      else if ((versions.get(id) ?? []).length === 0) keep(id, project, 'autosave');
      const saved = {
        ...project,
        content,
        title: title ?? project.title,
        revision: project.revision + 1,
        updatedAt: now(),
      };
      projects.set(id, saved);
      return Promise.resolve({ revision: saved.revision, updatedAt: saved.updatedAt, overwrote });
    },
    savePage: (id, baseRevision, content) => {
      const project = projects.get(id);
      if (!project) return Promise.resolve(null);
      if (project.revision !== baseRevision) return Promise.resolve('conflict' as const);
      const saved = { ...project, content, revision: project.revision + 1, updatedAt: now() };
      projects.set(id, saved);
      return Promise.resolve({ revision: saved.revision, updatedAt: saved.updatedAt });
    },
    setDriveFileId: (id, driveFileId) => {
      const project = projects.get(id);
      if (project) projects.set(id, { ...project, driveFileId });
      return Promise.resolve();
    },
    remove: (id) => {
      shares.delete(id);
      return Promise.resolve(projects.delete(id));
    },
    getShare: (id) => Promise.resolve(shares.get(id) ?? null),
    createShare: (id) => {
      const project = projects.get(id);
      if (project?.kind !== 'flow') return Promise.reject(new Error('só fluxo tem link'));
      const share = shares.get(id) ?? { token: newToken(), createdAt: now() };
      shares.set(id, share);
      return Promise.resolve(share);
    },
    deleteShare: (id) => {
      shares.delete(id);
      return Promise.resolve();
    },
    versions: (id) =>
      Promise.resolve(
        projects.has(id)
          ? (versions.get(id) ?? []).map(({ id: versionId, revision, reason, savedAt }) => ({
              id: versionId,
              revision,
              reason,
              savedAt,
            }))
          : null,
      ),
    restore: (id, versionId) => {
      const project = projects.get(id);
      const version = (versions.get(id) ?? []).find((v) => v.id === versionId);
      if (!project || !version) return Promise.resolve(null);
      keep(id, project, 'restore');
      const restored = {
        ...project,
        content: version.content,
        revision: project.revision + 1,
        updatedAt: now(),
      };
      projects.set(id, restored);
      return Promise.resolve({ revision: restored.revision, updatedAt: restored.updatedAt });
    },
  };
}
