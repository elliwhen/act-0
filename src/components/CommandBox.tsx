import { type FormEvent, useEffect, useRef, useState } from 'react';
import { EXAMPLE_COMMANDS } from '../stage/commands';

export interface CommandLogEntry {
  id: number;
  text: string;
  reply: string;
  isError: boolean;
}

interface CommandBoxProps {
  log: CommandLogEntry[];
  onRun: (text: string) => void;
  // Parts of the last paragraph the app couldn't do, offered to Claude (on claude.ai, free).
  unclear: string[] | null;
  onCopyAskPrompt: () => Promise<boolean>;
  // Runs the commands in Claude's answer; returns what's wrong with the answer, if anything.
  onApplyAnswer: (answer: string) => string | null;
  onDismissUnclear: () => void;
}

// Where commands are typed, with the replies so far and example commands to click.
export function CommandBox({ log, onRun, unclear, onCopyAskPrompt, onApplyAnswer, onDismissUnclear }: CommandBoxProps) {
  const [text, setText] = useState('');
  // Up/down arrows walk back through earlier commands, like a terminal.
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  // Ready to type on load, without scrolling there: on a narrow screen the box is below the stage,
  // and scrolling to it would hide the stage on a first visit.
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => inputRef.current?.focus({ preventScroll: true }), []);

  const submit = (submitEvent?: FormEvent) => {
    submitEvent?.preventDefault();
    if (text.trim() === '') {
      return;
    }
    onRun(text);
    setText('');
    setHistoryIndex(null);
  };

  const recall = (step: number) => {
    if (log.length === 0) {
      return;
    }
    const index = Math.min(log.length - 1, Math.max(0, (historyIndex ?? log.length) + step));
    setHistoryIndex(index);
    setText(log[index].text);
  };

  const latest = log.slice(-4);

  return (
    <div className="command-box">
      <ol className="command-log" aria-live="polite">
        {latest.length === 0 && <li className="command-hint">Type a command below, or click an example.</li>}
        {latest.map((entry) => (
          <li key={entry.id}>
            <span className="command-said">› {entry.text}</span>
            <span className={`command-reply${entry.isError ? ' is-error' : ''}`}>{entry.reply}</span>
          </li>
        ))}
      </ol>

      <form className="command-form" onSubmit={submit}>
        <textarea
          className="command-input"
          aria-label="Command, or a paragraph describing the scene"
          placeholder='A command, like "add a table center stage", or a whole paragraph describing the scene'
          rows={Math.min(6, Math.max(1, text.split('\n').length, Math.ceil(text.length / 38)))}
          value={text}
          onChange={(changeEvent) => setText(changeEvent.target.value)}
          onKeyDown={(keyEvent) => {
            // Enter runs it; Shift-Enter starts a new line. On a single line, the arrows bring
            // back earlier commands, like a terminal.
            if (keyEvent.key === 'Enter' && !keyEvent.shiftKey) {
              keyEvent.preventDefault();
              submit();
            } else if (keyEvent.key === 'ArrowUp' && !text.includes('\n')) {
              keyEvent.preventDefault();
              recall(-1);
            } else if (keyEvent.key === 'ArrowDown' && !text.includes('\n')) {
              keyEvent.preventDefault();
              recall(1);
            }
          }}
          ref={inputRef}
        />
        <button type="submit" className="primary-button">
          Run
        </button>
      </form>

      {unclear && <AskClaude unclear={unclear} onCopyPrompt={onCopyAskPrompt} onApply={onApplyAnswer} onDismiss={onDismissUnclear} />}

      <div className="examples">
        {EXAMPLE_COMMANDS.map((example) => (
          <button key={example} type="button" className="example-chip" onClick={() => onRun(example)}>
            {example}
          </button>
        ))}
      </div>
    </div>
  );
}

interface AskClaudeProps {
  unclear: string[];
  onCopyPrompt: () => Promise<boolean>;
  onApply: (answer: string) => string | null;
  onDismiss: () => void;
}

// For the parts of a paragraph the app couldn't read: copy a prompt for Claude on claude.ai
// (free), paste its answer back, and its commands run as one step.
function AskClaude({ unclear, onCopyPrompt, onApply, onDismiss }: AskClaudeProps) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="ask-claude" role="region" aria-label="Ask Claude">
      <p className="ask-claude-intro">
        {unclear.length === 1 ? `"${unclear[0]}" isn't a command` : `${unclear.length} parts aren't commands`} the app knows.
        Claude can turn the paragraph into commands, free on claude.ai:
      </p>
      <ol className="story-steps">
        <li>
          <button type="button" className="secondary-button" onClick={async () => setCopied(await onCopyPrompt())}>
            Copy prompt for Claude
          </button>
          {copied !== null && (
            <span className="story-note">
              {copied ? 'Copied. ' : "Your browser wouldn't copy it. "}Paste it into{' '}
              <a href="https://claude.ai/new" target="_blank" rel="noreferrer">
                claude.ai
              </a>
              .
            </span>
          )}
        </li>
        <li>
          <textarea
            className="story-answer"
            rows={2}
            placeholder="Paste Claude's whole answer here."
            aria-label="Claude's answer"
            value={answer}
            onChange={(changeEvent) => {
              setAnswer(changeEvent.target.value);
              setError(null);
            }}
          />
        </li>
        <li className="ask-claude-buttons">
          <button
            type="button"
            className="primary-button"
            disabled={answer.trim() === ''}
            onClick={() => {
              const problem = onApply(answer);
              setError(problem);
              if (!problem) {
                setAnswer('');
              }
            }}
          >
            Apply Claude&rsquo;s commands
          </button>
          <button type="button" className="secondary-button" onClick={onDismiss}>
            Not now
          </button>
        </li>
      </ol>
      {error && (
        <p className="photo-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
