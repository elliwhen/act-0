import { useState } from 'react';
import { MAX_BOARD_NAME, type Storyboard } from '../stage/storyboards';
import { MAX_STORY, SCENE_COUNTS } from '../stage/storyScript';

interface StoryPanelProps {
  // This set's storyboards, and the one showing.
  boards: Storyboard[];
  board: Storyboard;
  // What couldn't be staged in each of the showing storyboard's scenes, once staged.
  problems: string[][];
  // Which of its scenes is being shot or looked at, if any.
  shooting: number | null;
  looking: number | null;
  // An answer that couldn't be read, or nothing.
  error: string | null;
  onChoose: (id: string) => void;
  onCreate: () => void;
  onRename: (name: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onChange: (changes: Partial<Storyboard>) => void;
  // Copies the prompt for Claude; says whether the browser allowed it.
  onCopyPrompt: () => Promise<boolean>;
  onBuild: () => void;
  onReshoot: () => void;
  onLook: (index: number) => void;
}

// Stories told on the set on stage, free: several storyboards per set, each written as a story,
// turned into a plan by Claude on claude.ai (copy the prompt, paste the answer back), and staged
// and shot scene by scene on the same set.
export function StoryPanel(props: StoryPanelProps) {
  const { boards, board, problems, shooting, looking, error } = props;
  const { onChoose, onCreate, onRename, onDuplicate, onDelete, onChange, onCopyPrompt, onBuild, onReshoot, onLook } = props;
  const [copied, setCopied] = useState<boolean | null>(null);
  const busy = shooting !== null;
  const scenes = board.plan?.scenes ?? [];
  return (
    <div className="story-panel">
      <section>
        <h2 className="section-bar">
          Storyboards <span className="count">{boards.length}</span>
        </h2>
        <div className="board-bar">
          <select
            className="board-select"
            aria-label="Storyboard showing"
            value={board.id}
            disabled={busy}
            onChange={(changeEvent) => {
              setCopied(null);
              onChoose(changeEvent.target.value);
            }}
          >
            {boards.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
          <button type="button" className="secondary-button" disabled={busy} onClick={onCreate} title="A new storyboard on this set">
            + New
          </button>
          <button type="button" className="secondary-button" disabled={busy} onClick={onDuplicate} title="A copy to try another direction">
            Duplicate
          </button>
          <button type="button" className="secondary-button" disabled={busy} onClick={onDelete}>
            Delete
          </button>
        </div>
        <input
          key={board.id}
          className="board-name"
          aria-label="Storyboard name"
          defaultValue={board.name}
          maxLength={MAX_BOARD_NAME}
          onBlur={(blurEvent) => {
            if (blurEvent.target.value.trim() !== board.name) {
              onRename(blurEvent.target.value);
            }
          }}
          onKeyDown={(keyEvent) => {
            if (keyEvent.key === 'Enter') {
              keyEvent.currentTarget.blur();
            }
          }}
        />
        <p className="story-note-line">Every storyboard here uses this set; changing one leaves the others as they are.</p>
      </section>

      <section>
        <h2 className="section-bar">Story</h2>
        <textarea
          key={`story ${board.id}`}
          className="story-text"
          rows={6}
          maxLength={MAX_STORY}
          placeholder="Paste or write the story: who is there, and what happens on this set."
          aria-label="The story"
          value={board.story}
          onChange={(changeEvent) => onChange({ story: changeEvent.target.value })}
        />
        <div className="story-count" role="group" aria-label="How many scenes">
          <span className="photo-view-label">Scenes</span>
          {SCENE_COUNTS.map((count) => (
            <button
              key={count}
              type="button"
              className={`chip-button${board.sceneCount === count ? ' is-selected' : ''}`}
              aria-pressed={board.sceneCount === count}
              onClick={() => onChange({ sceneCount: count })}
            >
              {count}
            </button>
          ))}
        </div>
        <ol className="story-steps">
          <li>
            <button
              type="button"
              className="secondary-button"
              disabled={board.story.trim() === ''}
              onClick={async () => setCopied(await onCopyPrompt())}
            >
              Copy prompt for Claude
            </button>
            {copied !== null && (
              <span className="story-note">
                {copied ? 'Copied. ' : "Your browser wouldn't copy it. "}
                Paste it into{' '}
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
              rows={3}
              placeholder="Paste Claude's whole answer here."
              aria-label="Claude's answer"
              value={board.answer}
              onChange={(changeEvent) => onChange({ answer: changeEvent.target.value })}
            />
          </li>
          <li className="ask-claude-buttons">
            <button type="button" className="primary-button" disabled={board.answer.trim() === '' || busy} onClick={onBuild}>
              {busy ? `Shooting scene ${shooting + 1} of ${scenes.length}…` : 'Build storyboard'}
            </button>
            {board.plan && !busy && (
              <button type="button" className="secondary-button" onClick={onReshoot} title="Stage and shoot it again on the set as it is now">
                Reshoot
              </button>
            )}
          </li>
        </ol>
        {error && (
          <p className="photo-error" role="alert">
            {error}
          </p>
        )}
      </section>

      {scenes.length > 0 && (
        <section>
          <h2 className="section-bar">
            {board.name} <span className="count">{scenes.length}</span>
          </h2>
          <ol className="story-cards">
            {scenes.map((scene, index) => {
              const picture = board.pictures[index];
              const sceneProblems = problems[index] ?? [];
              return (
                <li key={`${index} ${scene.title}`} className={`story-card${looking === index ? ' is-looking' : ''}`}>
                  {picture ? (
                    <img className="story-picture" src={picture} alt={`Scene ${index + 1}: ${scene.title}`} />
                  ) : (
                    <span className="story-picture is-blank">{shooting === index ? 'Shooting…' : 'Not shot yet: Reshoot'}</span>
                  )}
                  <div className="story-card-text">
                    <span className="story-card-title">
                      {index + 1}. {scene.title}
                    </span>
                    <span className="story-card-description">{scene.description}</span>
                    {sceneProblems.length > 0 && (
                      <details className="story-problems">
                        <summary>
                          {sceneProblems.length === 1 ? '1 direction' : `${sceneProblems.length} directions`} couldn&rsquo;t be staged
                        </summary>
                        <ul>
                          {sceneProblems.map((problem) => (
                            <li key={problem}>{problem}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                    <button type="button" className="secondary-button story-open" disabled={busy} onClick={() => onLook(index)}>
                      Look through its camera
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
