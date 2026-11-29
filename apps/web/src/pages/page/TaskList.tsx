import {
  splitPageTasks,
  type PageContent,
  type PageOperationInput,
  type PageTask,
} from '@trama/core';
import { cn } from '@trama/ui';
import { AiIcon, CheckIcon, ChevronRightIcon, PlusIcon, TrashIcon } from '@trama/ui/icons';
import { useState, type KeyboardEvent } from 'react';

/**
 * A bolinha de marcar, como nos Lembretes do iPhone: vazia, e cheia com o "certo" quando a tarefa
 * está feita. 22 px de bolinha num alvo de 32 px (o dedo acerta no celular).
 */
function TaskCheck({ task, onToggle }: { task: PageTask; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={task.done}
      aria-label={task.done ? `Desmarcar "${task.text}"` : `Marcar "${task.text}" como feita`}
      onClick={onToggle}
      className="group/check -m-[5px] flex size-8 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-selection"
    >
      <span
        className={cn(
          'flex size-[22px] items-center justify-center rounded-full border-[1.5px] transition-[background-color,border-color,transform] duration-150 ease-out',
          task.done
            ? 'scale-100 border-done bg-done text-canvas'
            : 'border-text-muted text-transparent group-hover/check:border-text-strong group-active/check:scale-90',
        )}
      >
        <CheckIcon size={13} strokeWidth={3} aria-hidden />
      </span>
    </button>
  );
}

/** Uma tarefa: a bolinha, o texto (clique edita), quem anotou e, ao passar o mouse, apagar. */
function TaskRow({
  task,
  dispatch,
}: {
  task: PageTask;
  dispatch: (operation: PageOperationInput) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.text);
  const commit = () => {
    setEditing(false);
    const text = draft.trim();
    if (text && text !== task.text) dispatch({ op: 'set_task', taskId: task.id, text });
    else setDraft(task.text);
  };
  return (
    <li className="group/row flex min-h-10 items-center gap-3 rounded-control px-2 py-1 transition-colors hover:bg-hover">
      <TaskCheck
        task={task}
        onToggle={() => dispatch({ op: 'set_task', taskId: task.id, done: !task.done })}
      />
      {editing ? (
        <input
          autoFocus
          value={draft}
          maxLength={300}
          aria-label="Texto da tarefa"
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              setDraft(task.text);
              setEditing(false);
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-text-strong outline-none"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setDraft(task.text);
            setEditing(true);
          }}
          className={cn(
            'min-w-0 flex-1 cursor-text text-left text-[15px] leading-snug break-words transition-colors',
            task.done ? 'text-text-muted line-through decoration-text-muted' : 'text-text-strong',
          )}
        >
          {task.text}
        </button>
      )}
      {task.by.kind === 'ai' && (
        // Só o ícone (o nome repetido em cada linha poluía a lista); o nome vem ao passar o mouse.
        <span
          title={`Anotada por ${task.by.name}`}
          aria-label={`Anotada por ${task.by.name}`}
          className="flex size-6 shrink-0 items-center justify-center text-text-muted"
        >
          <AiIcon size={13} aria-hidden />
        </span>
      )}
      <button
        type="button"
        aria-label={`Apagar "${task.text}"`}
        title="Apagar"
        onClick={() => dispatch({ op: 'remove_task', taskId: task.id })}
        className="flex size-7 shrink-0 items-center justify-center rounded-tag text-text-muted opacity-0 transition-opacity group-hover/row:opacity-100 hover:bg-border hover:text-text-strong focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-selection max-sm:opacity-100"
      >
        <TrashIcon size={14} aria-hidden />
      </button>
    </li>
  );
}

/** O campo de nova tarefa: Enter adiciona e o campo fica pronto para a próxima. */
function NewTask({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    const value = text.trim();
    if (!value) return;
    onAdd(value);
    setText('');
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      add();
    }
  };
  return (
    <div className="flex min-h-10 items-center gap-3 rounded-control px-2 py-1 text-text-muted focus-within:bg-hover">
      <span className="flex size-[22px] shrink-0 items-center justify-center">
        <PlusIcon size={16} aria-hidden />
      </span>
      <input
        value={text}
        maxLength={300}
        aria-label="Nova tarefa"
        placeholder="Adicionar tarefa"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={add}
        className="min-w-0 flex-1 bg-transparent text-[15px] text-text-strong outline-none placeholder:text-text-muted"
      />
    </div>
  );
}

/** "O que falta": as tarefas que faltam, a nova tarefa e, recolhidas, as feitas. */
export function TaskList({
  content,
  dispatch,
}: {
  content: PageContent;
  dispatch: (operation: PageOperationInput) => void;
}) {
  const { pending, done } = splitPageTasks(content);
  const [showDone, setShowDone] = useState(false);
  return (
    <section aria-labelledby="o-que-falta" className="flex flex-col gap-1">
      <h2
        id="o-que-falta"
        className="mb-1 flex items-baseline gap-2 text-xl font-semibold text-text-strong"
      >
        O que falta
        <span className="text-[15px] font-normal text-text-muted tabular-nums">
          {pending.length}
        </span>
      </h2>
      <ul className="flex flex-col">
        {pending.map((task) => (
          <TaskRow key={task.id} task={task} dispatch={dispatch} />
        ))}
      </ul>
      <NewTask onAdd={(text) => dispatch({ op: 'add_tasks', texts: [text] })} />
      {done.length > 0 && (
        <div className="mt-2 flex flex-col">
          <button
            type="button"
            aria-expanded={showDone}
            onClick={() => setShowDone((open) => !open)}
            className="flex h-8 w-fit items-center gap-1.5 rounded-control px-2 text-[14px] text-text-muted transition-colors hover:bg-hover hover:text-text-strong focus-visible:outline-2 focus-visible:outline-selection"
          >
            <ChevronRightIcon
              size={14}
              aria-hidden
              className={cn('transition-transform duration-150', showDone && 'rotate-90')}
            />
            Feitas
            <span className="tabular-nums">{done.length}</span>
          </button>
          {showDone && (
            <ul aria-label="Tarefas feitas" className="flex flex-col">
              {done.map((task) => (
                <TaskRow key={task.id} task={task} dispatch={dispatch} />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
