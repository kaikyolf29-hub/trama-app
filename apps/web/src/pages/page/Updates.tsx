import {
  latestPageUpdates,
  topicsOutputToText,
  type PageContent,
  type PageOperationInput,
  type PageUpdate,
} from '@trama/core';
import { Alert, Button, cn, Spinner } from '@trama/ui';
import { AiIcon, CopyIcon, ShapeIcon, TrashIcon, VoiceIcon } from '@trama/ui/icons';
import { useRef, useState } from 'react';
import { ApiError } from '../../api/http';
import { useServices } from '../../services';
import { micErrorText } from '../../voice/mic-errors';
import { DEFAULT_VOICE_MODEL } from '../../voice/models';
import { formatElapsed } from '../../voice/recording-state';
import { realVoiceServices } from '../../voice/services';
import { appendTranscript } from '../../voice/text';
import { useComputeDevice, useVoiceSession } from '../../voice/use-voice-session';
import { editedLabel } from '../edited-label';
import { UpdateText } from './UpdateText';

/**
 * A caixa de escrever da página: a pessoa escreve ou fala (o áudio é transcrito no navegador) e
 * "Organizar em tópicos" arruma a fala com a IA dela, antes de publicar. Publicar vira uma
 * atualização com "Você" como autor.
 */
function Composer({ onPublish }: { onPublish: (text: string) => void }) {
  const { ai, voice = realVoiceServices } = useServices();
  const [text, setText] = useState('');
  const [organizing, setOrganizing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const device = useComputeDevice(voice);
  const { session, state } = useVoiceSession({
    services: voice,
    model: DEFAULT_VOICE_MODEL,
    device,
    onText: (chunk) => setText((current) => appendTranscript(current, chunk)),
  });
  const recording = state.phase === 'recording';
  const transcribing = state.phase === 'finishing' || state.pending > 0;
  const empty = text.trim() === '';

  const organize = async () => {
    if (!ai || empty) return;
    setOrganizing(true);
    setProblem(null);
    try {
      const response = await ai.organize({ text, format: 'topics' });
      if (response.format === 'topics') setText(topicsOutputToText(response.output));
    } catch (failure) {
      setProblem(
        failure instanceof ApiError || failure instanceof Error
          ? failure.message
          : 'Não deu para organizar agora.',
      );
    } finally {
      setOrganizing(false);
    }
  };

  const publish = () => {
    if (empty) return;
    onPublish(text.trim());
    setText('');
    setProblem(null);
    field.current?.focus();
  };

  const status = recording
    ? `Gravando · ${formatElapsed(state.seconds)}`
    : transcribing
      ? 'Transcrevendo…'
      : state.micError
        ? micErrorText[state.micError]
        : state.model.status === 'loading'
          ? 'Preparando o modelo de voz…'
          : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col rounded-block border border-border bg-surface transition-colors focus-within:border-text-muted">
        <textarea
          ref={field}
          value={text}
          rows={3}
          aria-label="Escrever uma atualização"
          placeholder="Escreva o que mudou no projeto, ou aperte o microfone e fale do jeito que vier…"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Ctrl+Enter (Cmd no Mac) publica, como nos editores.
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              publish();
            }
          }}
          className="field-sizing-content max-h-96 min-h-24 w-full resize-none bg-transparent px-4 pt-3 pb-2 text-[15px] leading-relaxed text-text-strong outline-none placeholder:text-text-muted"
        />
        <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle px-2 py-2">
          <button
            type="button"
            aria-label={recording ? 'Parar de gravar' : 'Falar'}
            aria-pressed={recording}
            title={recording ? 'Parar' : 'Falar (transcreve no seu navegador)'}
            disabled={!session || state.phase === 'starting' || state.phase === 'finishing'}
            onClick={() => void (recording ? session?.stop() : session?.start())}
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-selection disabled:cursor-not-allowed disabled:opacity-50',
              recording
                ? 'bg-recording text-text-strong'
                : 'text-text hover:bg-hover hover:text-text-strong',
            )}
          >
            {recording ? (
              <ShapeIcon size={12} strokeWidth={0} fill="currentColor" aria-hidden />
            ) : (
              <VoiceIcon size={17} aria-hidden />
            )}
          </button>
          {status && (
            <span role="status" className="min-w-0 truncate text-[13px] text-text-muted">
              {status}
            </span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="ghost"
              disabled={!ai || empty || organizing || recording}
              onClick={() => void organize()}
              title={
                ai ? 'Arruma a fala em tópicos com a IA das Configurações' : 'A IA não está ligada'
              }
            >
              {organizing ? <Spinner /> : <AiIcon size={14} aria-hidden />}
              Organizar em tópicos
            </Button>
            <Button disabled={empty || recording} onClick={publish}>
              Publicar
            </Button>
          </div>
        </div>
      </div>
      {problem && <Alert tone="error">{problem}</Alert>}
    </div>
  );
}

/** Quem escreveu: a IA com um ícone, a pessoa com a inicial. */
function Avatar({ update }: { update: PageUpdate }) {
  return (
    <span
      aria-hidden
      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-hover text-[12px] font-semibold text-text-strong"
    >
      {update.author.kind === 'ai' ? <AiIcon size={14} /> : update.author.name.charAt(0)}
    </span>
  );
}

/** A linha do tempo: a atualização mais nova em cima, com quem escreveu e quando. */
function Timeline({
  updates,
  dispatch,
}: {
  updates: PageUpdate[];
  dispatch: (operation: PageOperationInput) => void;
}) {
  return (
    <ol aria-label="Linha do tempo" className="flex flex-col">
      {updates.map((update, index) => (
        <li key={update.id} className="group/update relative flex gap-3 pb-6">
          {index < updates.length - 1 && (
            <span
              aria-hidden
              className="absolute top-8 bottom-0 left-[13px] w-px bg-border-subtle"
            />
          )}
          <Avatar update={update} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="flex items-baseline gap-2 text-[14px]">
              <span className="font-semibold text-text-strong">{update.author.name}</span>
              <time
                dateTime={update.at}
                title={new Date(update.at).toLocaleString('pt-BR')}
                className="text-[13px] text-text-muted"
              >
                {editedLabel(update.at)}
              </time>
              <button
                type="button"
                aria-label="Apagar atualização"
                title="Apagar"
                onClick={() => dispatch({ op: 'remove_update', updateId: update.id })}
                className="ml-auto flex size-6 items-center justify-center rounded-tag text-text-muted opacity-0 transition-opacity group-hover/update:opacity-100 hover:bg-hover hover:text-text-strong focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-selection max-sm:opacity-100"
              >
                <TrashIcon size={13} aria-hidden />
              </button>
            </p>
            <UpdateText text={update.text} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * Sem atualizações ainda: como deixar a IA anotar aqui. Mostra o endereço do conector para colar
 * no Claude Code, no Claude ou no ChatGPT, e o que dizer a ela.
 */
function ConnectCard({ title }: { title: string }) {
  const { connectors } = useServices();
  const [copied, setCopied] = useState(false);
  const endpoint = connectors?.endpoint;
  return (
    <div className="flex flex-col gap-3 rounded-block border border-border-subtle bg-surface p-5">
      <p className="flex items-center gap-2 text-[15px] font-semibold text-text-strong">
        <AiIcon size={16} aria-hidden />
        Deixe a sua IA anotar aqui
      </p>
      <p className="text-[14px] leading-relaxed text-text">
        Conecte o Trama no Claude Code, no Claude ou no ChatGPT e diga:{' '}
        <q className="text-text-strong">
          anota no Trama, na página “{title}”, o que falta e as atualizações do projeto
        </q>
        . Ela escreve aqui com o nome dela, e você marca as tarefas.
      </p>
      {endpoint && (
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 truncate rounded-tag bg-hover px-2 py-1 text-[13px] text-text-strong">
            {endpoint}
          </code>
          <Button
            variant="secondary"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(endpoint)
                .then(() => setCopied(true))
                .catch(() => undefined);
            }}
          >
            <CopyIcon size={14} aria-hidden />
            {copied ? 'Copiado' : 'Copiar endereço'}
          </Button>
        </div>
      )}
      <p className="text-[13px] text-text-muted">
        No Claude Code:{' '}
        <code className="text-text">
          claude mcp add --transport http trama {endpoint ?? '<endereço>'}
        </code>
      </p>
    </div>
  );
}

/** "Atualizações": a caixa de escrever, e a linha do tempo (ou como conectar a IA). */
export function Updates({
  title,
  content,
  dispatch,
}: {
  title: string;
  content: PageContent;
  dispatch: (operation: PageOperationInput) => void;
}) {
  const updates = latestPageUpdates(content);
  return (
    <section aria-labelledby="atualizacoes" className="flex flex-col gap-4">
      <h2
        id="atualizacoes"
        className="flex items-baseline gap-2 text-xl font-semibold text-text-strong"
      >
        Atualizações
        <span className="text-[15px] font-normal text-text-muted tabular-nums">
          {updates.length}
        </span>
      </h2>
      <Composer onPublish={(text) => dispatch({ op: 'add_update', text })} />
      {updates.length > 0 ? (
        <Timeline updates={updates} dispatch={dispatch} />
      ) : (
        <ConnectCard title={title} />
      )}
    </section>
  );
}
