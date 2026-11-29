import type { Profile } from '@trama/core';
import { Alert, Button, Spinner } from '@trama/ui';
import { useEffect, useState } from 'react';
import type { AccountApi } from '../api/account-api';
import type { AiApi } from '../api/ai-api';
import type { ConnectorsApi } from '../api/connectors-api';
import { useAuth } from '../auth/context';
import { GENERIC_ERROR } from '../auth/errors';
import { useServices } from '../services';
import { AppSidebar } from './AppSidebar';
import { AiSection } from './settings/AiSection';
import { ConnectorsSection } from './settings/ConnectorsSection';
import { SettingsNav, type SettingsNavGroup } from './settings/SettingsNav';
import {
  AccountSection,
  EmailPreferencesSection,
  EmailSection,
  PasswordSection,
  TimeZoneSection,
} from './settings/sections';

type Load =
  { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; profile: Profile };

/**
 * Configurações (etapa 2.5): conta, e-mail, senha, fuso, e-mails do Trama, IA e conectores. Como
 * no Notion: um menu à esquerda com os grupos e as seções numa coluna só, sem caixas.
 */
export function SettingsPage() {
  const { user, client } = useAuth();
  const { account, ai, connectors } = useServices();

  return (
    <div className="min-h-dvh bg-page md:flex">
      <AppSidebar email={user?.email} onSignOut={() => void client.signOut()} current="settings" />
      <main className="mx-auto flex w-full min-w-0 max-w-[1040px] flex-1 flex-col gap-8 px-4 py-10 sm:px-8 md:px-12 md:py-16">
        <h1 className="text-[32px] leading-tight font-bold text-text-strong">Configurações</h1>
        {account ? (
          <SettingsBody api={account} ai={ai} connectors={connectors} />
        ) : (
          <Alert tone="info">
            A API ainda não está ligada neste ambiente. Preencha VITE_API_URL em apps/web/.env.
          </Alert>
        )}
      </main>
    </div>
  );
}

function SettingsBody({
  api,
  ai,
  connectors,
}: {
  api: AccountApi;
  ai: AiApi | null;
  connectors: ConnectorsApi | null;
}) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });

  const [attempt, setAttempt] = useState(0);

  // Carrega ao abrir e a cada "Tentar de novo". Sem setState direto no efeito: o estado já
  // começa em "carregando", e o botão de tentar de novo o recoloca antes de subir `attempt`.
  useEffect(() => {
    let alive = true;
    api.getProfile().then(
      (profile) => alive && setLoad({ kind: 'ready', profile }),
      (error: unknown) =>
        alive &&
        setLoad({
          kind: 'error',
          message: error instanceof Error && error.message ? error.message : GENERIC_ERROR,
        }),
    );
    return () => {
      alive = false;
    };
  }, [api, attempt]);

  function retry() {
    setLoad({ kind: 'loading' });
    setAttempt((n) => n + 1);
  }

  if (load.kind === 'loading') {
    return (
      <p role="status" className="flex items-center gap-2.5 text-text-muted">
        <Spinner /> Carregando…
      </p>
    );
  }

  if (load.kind === 'error') {
    return (
      <div className="flex flex-col items-start gap-4">
        <Alert tone="error">{load.message}</Alert>
        <Button variant="secondary" onClick={retry}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  const shared = {
    profile: load.profile,
    api,
    onProfile: (profile: Profile) => setLoad({ kind: 'ready', profile }),
  };
  const integrations = [ai ? 'IA' : null, connectors ? 'Conectores' : null].filter(
    (title): title is string => title !== null,
  );
  const groups: SettingsNavGroup[] = [
    { title: 'Minha conta', items: ['Conta', 'E-mail', 'Senha'] },
    { title: 'Preferências', items: ['Fuso horário', 'E-mails do Trama'] },
    ...(integrations.length > 0 ? [{ title: 'Integrações', items: integrations }] : []),
  ];
  return (
    <div className="flex gap-12">
      <SettingsNav groups={groups} />
      <div className="flex max-w-[640px] min-w-0 flex-1 flex-col gap-12">
        <AccountSection {...shared} />
        <EmailSection />
        <PasswordSection />
        <TimeZoneSection {...shared} />
        <EmailPreferencesSection {...shared} />
        {ai ? <AiSection api={ai} /> : null}
        {connectors ? <ConnectorsSection api={connectors} /> : null}
      </div>
    </div>
  );
}
