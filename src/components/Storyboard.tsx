import { useState } from 'react';
import { CAMERA_FIELD_OF_VIEW, lensMillimeters } from '../stage/personView';
import { type Prop, propLabel } from '../stage/scene';
import { MAX_CAPTION } from '../stage/storyboard';

interface StoryboardProps {
  // The cameras, in storyboard order.
  frames: Prop[];
  // Each camera's shot as a picture, by camera id (missing while it's being drawn).
  shots: Record<string, string>;
  // The camera being looked through, if any.
  viewFrom: string | null;
  onLook: (camera: Prop) => void;
  onCaption: (camera: Prop, text: string) => void;
  onClose: () => void;
}

// A film strip along the bottom of the 3D view: each camera's shot in order, with its name, its
// lens, and a caption. Click a shot to look through that camera.
export function Storyboard({ frames, shots, viewFrom, onLook, onCaption, onClose }: StoryboardProps) {
  return (
    <section className="storyboard" aria-label="Storyboard">
      <header className="storyboard-head">
        <h2>Storyboard</h2>
        <span className="storyboard-count">
          {frames.length === 1 ? '1 frame' : `${frames.length} frames`}, one per camera
        </span>
        <button type="button" className="storyboard-close" aria-label="Close the storyboard" onClick={onClose}>
          ×
        </button>
      </header>
      {frames.length === 0 ? (
        <p className="storyboard-empty">
          No cameras yet. Each camera is a frame: add one with &ldquo;add a camera named Frame 1&rdquo;, or the Camera
          button in Add to stage.
        </p>
      ) : (
        <ol className="storyboard-frames">
          {frames.map((camera) => (
            <Frame
              key={camera.id}
              camera={camera}
              shot={shots[camera.id]}
              looking={viewFrom === camera.id}
              onLook={() => onLook(camera)}
              onCaption={(text) => onCaption(camera, text)}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

interface FrameProps {
  camera: Prop;
  shot: string | undefined;
  looking: boolean;
  onLook: () => void;
  onCaption: (text: string) => void;
}

function Frame({ camera, shot, looking, onLook, onCaption }: FrameProps) {
  const label = propLabel(camera);
  const saved = camera.caption ?? '';
  const [draft, setDraft] = useState(saved);
  const [editing, setEditing] = useState(false);
  // While not typing, the box shows the saved caption (which can change from elsewhere).
  const shown = editing ? draft : saved;
  const save = () => {
    setEditing(false);
    if (draft.trim() !== saved) {
      onCaption(draft);
    }
  };
  return (
    <li className={`storyboard-frame${looking ? ' is-looking' : ''}`}>
      <button type="button" className="storyboard-shot" onClick={onLook} aria-label={`Look through ${label}`}>
        {shot ? <img src={shot} alt={`What ${label} sees`} /> : <span className="storyboard-drawing">Drawing the shot…</span>}
      </button>
      <div className="storyboard-title">
        <span className="storyboard-name">{label}</span>
        <span className="storyboard-lens">{lensMillimeters(camera.fov ?? CAMERA_FIELD_OF_VIEW)} mm</span>
      </div>
      <textarea
        id={`caption-${camera.id}`}
        className="storyboard-caption"
        rows={2}
        maxLength={MAX_CAPTION}
        placeholder="What happens in this shot"
        aria-label={`Caption for ${label}`}
        value={shown}
        onFocus={() => {
          setDraft(saved);
          setEditing(true);
        }}
        onChange={(changeEvent) => setDraft(changeEvent.target.value)}
        onBlur={save}
        onKeyDown={(keyEvent) => {
          // Enter saves; Shift-Enter starts a new line.
          if (keyEvent.key === 'Enter' && !keyEvent.shiftKey) {
            keyEvent.preventDefault();
            keyEvent.currentTarget.blur();
          }
        }}
      />
    </li>
  );
}
