import { type FormEvent, useEffect, useRef, useState } from 'react';
import { SubmitIcon } from './icons';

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

// One line where anything can be typed: a command ("add a table center stage", "move Sam
// downstage", "make it bigger") or a whole paragraph describing the scene. The app's reply shows
// faintly under it for a moment.
export function CommandBox({ log, onRun, unclear, onCopyAskPrompt, onApplyAnswer, onDismissUnclear }: CommandBoxProps) {
  const [text, setText] = useState('');
  // Up/down arrows walk back through earlier commands, like a terminal.
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  // Ready to type when it appears, without scrolling the page.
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

  const latest = log.at(-1);

  return (
    <div className="command-box">
      <form className="command-form" onSubmit={submit}>
        <textarea
          className="command-input"
          aria-label="What would you like to do? A command, or a paragraph describing the scene"
          placeholder="What would you like to do?"
          rows={Math.min(6, Math.max(1, text.split('\n').length, Math.ceil(text.length / 40)))}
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
        <button type="submit" className="command-submit" aria-label="Run" title="Run (Enter)" disabled={text.trim() === ''}>
          <SubmitIcon />
        </button>
      </form>

      <p className="command-reply-line" aria-live="polite">
        {latest && (
          <span key={latest.id} className={`command-reply${latest.isError ? ' is-error' : ''}`}>
            {latest.reply}
          </span>
        )}
      </p>

      {unclear && <AskClaude unclear={unclear} onCopyPrompt={onCopyAskPrompt} onApply={onApplyAnswer} onDismiss={onDismissUnclear} />}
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
