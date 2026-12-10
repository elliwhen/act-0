import { useState } from 'react';
import type { SavedSet } from '../stage/savedSets';

// What sharing gave: the link, and whether it was copied for pasting.
export type ShareResult = { link: string; copied: boolean } | { error: string };

interface SavedSetsProps {
  sets: SavedSet[];
  // The name of the set on stage, if it has one: saving uses it unless another is typed.
  title: string | undefined;
  onNew: () => void;
  onShare: () => Promise<ShareResult>;
  onSave: (name: string) => void;
  onOpen: (set: SavedSet) => void;
  onDelete: (set: SavedSet) => void;
}

// When a set was saved, in words: "Nov 3, 2026, 2:15 PM".
const savedWhen = (savedAt: string) =>
  new Date(savedAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

// Several designs kept by name, like a game's saves: start a new set, save what's on stage (with a
// picture of it), and open or delete one saved before from its card.
export function SavedSets({ sets, title, onNew, onShare, onSave, onOpen, onDelete }: SavedSetsProps) {
  const [name, setName] = useState('');
  const [shared, setShared] = useState<ShareResult | null>(null);
  const [sharing, setSharing] = useState(false);
  const share = async () => {
    setSharing(true);
    setShared(await onShare());
    setSharing(false);
  };
  const saveAs = name.trim() || title || '';
  const save = () => {
    if (saveAs !== '') {
      onSave(saveAs);
      setName('');
    }
  };

  return (
    <div className="saved-sets">
      <button type="button" className="secondary-button new-set-button" onClick={onNew}>
        + New set
      </button>
      <form
        className="save-set"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          save();
        }}
      >
        <input
          type="text"
          value={name}
          placeholder={title ?? 'Name this set'}
          maxLength={40}
          aria-label="Name for this set"
          onChange={(changeEvent) => setName(changeEvent.target.value)}
        />
        <button type="submit" className="secondary-button" disabled={saveAs === ''}>
          {sets.some((set) => set.name.toLowerCase() === saveAs.toLowerCase()) ? 'Save again' : 'Save'}
        </button>
      </form>
      <div className="share-set">
        <button type="button" className="secondary-button" disabled={sharing} onClick={share}>
          {sharing ? 'Making a link…' : 'Share this set'}
        </button>
        <span className="share-about">A link that opens this stage in any browser.</span>
      </div>
      {shared && 'error' in shared && (
        <p className="share-status is-error" role="alert">
          {shared.error}
        </p>
      )}
      {shared && 'link' in shared && (
        <div className="share-status" role="status">
          <p>{shared.copied ? 'Link copied. Paste it anywhere to share this stage.' : 'Copy this link to share this stage:'}</p>
          <input
            type="text"
            readOnly
            value={shared.link}
            aria-label="Link to this set"
            onFocus={(focusEvent) => focusEvent.target.select()}
          />
        </div>
      )}
      {sets.length === 0 ? (
        <p className="saved-empty">No saved sets yet. Saving keeps a picture of the stage here.</p>
      ) : (
        <ul className="set-cards" aria-label="Saved sets">
          {sets.map((set) => (
            <li key={set.name} className={`set-card${set.name === title ? ' is-current' : ''}`}>
              <button type="button" className="set-card-open" title={`Open "${set.name}"`} onClick={() => onOpen(set)}>
                {set.picture ? (
                  <img className="set-card-picture" src={set.picture} alt="" />
                ) : (
                  <span className="set-card-picture is-blank" aria-hidden="true">
                    {set.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="set-card-name">{set.name}</span>
                <span className="set-card-when">{savedWhen(set.savedAt)}</span>
              </button>
              <button
                type="button"
                className="set-card-delete"
                aria-label={`Delete "${set.name}"`}
                title="Delete"
                onClick={() => onDelete(set)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
