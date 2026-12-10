import { type KeyboardEvent, useRef, useState } from 'react';
import { MAX_NOTES, MAX_TITLE } from '../stage/setInfo';

interface SetHeaderProps {
  title: string | undefined;
  notes: string | undefined;
  // "Started Nov 23, 2026 · Last edited today at 3:42 PM".
  dates: string;
  onRename: (text: string) => void;
  onNotes: (text: string) => void;
}

// The top of the panel: the set's name (click to edit; "Untitled draft" until it has one), when it
// was started and last edited, and a box for notes about it.
export function SetHeader({ title, notes, dates, onRename, onNotes }: SetHeaderProps) {
  return (
    <header className="panel-header set-header">
      <EditableText
        className="set-title"
        label="Set name"
        placeholder="Untitled draft"
        saved={title ?? ''}
        maxLength={MAX_TITLE}
        onSave={onRename}
      />
      {dates && <p className="set-dates">{dates}</p>}
      <EditableText
        className="set-notes"
        label="Notes about this set"
        placeholder="Notes"
        saved={notes ?? ''}
        maxLength={MAX_NOTES}
        multiline
        onSave={onNotes}
      />
    </header>
  );
}

interface EditableTextProps {
  className: string;
  label: string;
  placeholder: string;
  saved: string;
  maxLength: number;
  multiline?: boolean;
  onSave: (text: string) => void;
}

// A box showing saved text that becomes editable on click, saved when you click away (or press
// Enter in a one-line box; Escape puts it back).
function EditableText({ className, label, placeholder, saved, maxLength, multiline = false, onSave }: EditableTextProps) {
  const [draft, setDraft] = useState(saved);
  const [editing, setEditing] = useState(false);
  // Escape throws the edit away: the box is left without saving.
  const cancelled = useRef(false);
  const cancel = (keyEvent: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    cancelled.current = true;
    keyEvent.currentTarget.blur();
  };
  // While not typing, the box shows what's saved (which changes when another set is opened).
  const shown = editing ? draft : saved;
  const common = {
    className,
    'aria-label': label,
    placeholder,
    maxLength,
    value: shown,
    onFocus: () => {
      setDraft(saved);
      setEditing(true);
    },
    onBlur: () => {
      setEditing(false);
      if (cancelled.current) {
        cancelled.current = false;
      } else if (draft !== saved) {
        onSave(draft);
      }
    },
  };
  if (multiline) {
    return (
      <textarea
        {...common}
        rows={Math.min(8, Math.max(2, shown.split('\n').length))}
        onChange={(changeEvent) => setDraft(changeEvent.target.value)}
        onKeyDown={(keyEvent) => {
          if (keyEvent.key === 'Escape') {
            cancel(keyEvent);
          }
        }}
      />
    );
  }
  return (
    <input
      {...common}
      type="text"
      onChange={(changeEvent) => setDraft(changeEvent.target.value)}
      onKeyDown={(keyEvent) => {
        if (keyEvent.key === 'Enter') {
          keyEvent.currentTarget.blur();
        } else if (keyEvent.key === 'Escape') {
          cancel(keyEvent);
        }
      }}
    />
  );
}
