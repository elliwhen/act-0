import { useRef, useState } from 'react';
import type { DepthProgress } from '../stage/estimateDepth';
import type { StairProgress } from '../stage/estimateStairs';
import type { PhotoView } from '../stage/findFloor';
import type { PhotoBox, PieceKind } from '../stage/findStairs';
import { METERS_PER_FOOT } from '../stage/units';

interface PhotoPanelProps {
  hasPhoto: boolean;
  photoUrl?: string;
  // The stage floor found in the photo, as points 0 to 1 across and down; null if none.
  floorOutline?: { u: number; v: number }[] | null;
  // Pieces found in the photo and built on stage (platforms), outlined and labeled.
  pieces: { outline: { u: number; v: number }[]; label: string }[];
  active: boolean;
  name?: string;
  progress: DepthProgress | null;
  error: string | null;
  // Stairs, ladders, pillars, and benches found in the photo; left out until they've been looked for.
  stairs?: PhotoBox[];
  ladders?: PhotoBox[];
  pillars?: PhotoBox[];
  benches?: PhotoBox[];
  // Which kind is being looked for, while it is.
  lookingFor: PieceKind | null;
  stairProgress: StairProgress | null;
  stairError: string | null;
  // Where the photo was taken from, and changing it (which builds the photo again).
  view: PhotoView;
  onChangeView: (view: PhotoView) => void;
  // From above, how high the top level of platforms is (meters), and changing it.
  topLevel: number;
  onChangeTopLevel: (topLevel: number) => void;
  // Looks for one kind of set piece (again: harder); left out when there's no floor to stand them on.
  onFindPieces?: (kind: PieceKind) => void;
  // The turntable's circles found in the photo, outlined in yellow, and looking for them (from
  // above only).
  turntableCircles: { u: number; v: number }[][];
  onFindTurntable?: () => void;
  // Paints the back wall from the photo; left out when there's no floor or no back wall.
  onPaintWall?: () => void;
  // Whether the stage floor is painted from the photo, and switching it; left out with no floor.
  floorPainted: boolean;
  onPaintFloor?: (painted: boolean) => void;
  onChoose: (file: File) => void;
  onToggle: (active: boolean) => void;
  onRemove: () => void;
}

// The find buttons, and what each kind is called. From above, only what climbs is looked for.
const FIND_BUTTONS: { kind: PieceKind; label: string; fromAbove: boolean }[] = [
  { kind: 'stairs', label: 'Stairs', fromAbove: true },
  { kind: 'ladders', label: 'Ladders', fromAbove: true },
  { kind: 'pillars', label: 'Pillars', fromAbove: false },
  { kind: 'benches', label: 'Benches', fromAbove: false },
];

const PHOTO_VIEWS: { view: PhotoView; label: string }[] = [
  { view: 'audience', label: 'The audience' },
  { view: 'above', label: 'High above' },
];

// Outline points for an SVG polygon drawn 0 to 1 across and down.
const pointsText = (outline: { u: number; v: number }[]) => outline.map((point) => `${point.u},${point.v}`).join(' ');

// Controls for turning a stage photo into 3D, with every state spelled out: nothing yet,
// downloading the model, working out depth, done, or failed.
export function PhotoPanel({
  hasPhoto,
  photoUrl,
  floorOutline,
  pieces,
  active,
  name,
  progress,
  error,
  stairs,
  ladders,
  pillars,
  benches,
  lookingFor,
  stairProgress,
  stairError,
  view,
  onChangeView,
  topLevel,
  onChangeTopLevel,
  onFindPieces,
  turntableCircles,
  onFindTurntable,
  onPaintWall,
  floorPainted,
  onPaintFloor,
  onChoose,
  onToggle,
  onRemove,
}: PhotoPanelProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = progress !== null || stairProgress !== null;
  const piecesCaption = pieces.length === 0 ? 'no platforms found' : 'platforms, built on stage';
  let stairsCaption = '';
  if (stairs) {
    stairsCaption += stairs.length === 0 ? ' No stairs found.' : ' Green: stairs.';
  }
  if (ladders) {
    stairsCaption += ladders.length === 0 ? ' No ladders found.' : ' Pink: ladders.';
  }
  if (pillars) {
    stairsCaption += pillars.length === 0 ? ' No pillars found.' : ' Orange: pillars.';
  }
  if (benches && benches.length > 0) {
    stairsCaption += ' Purple: benches.';
  }

  return (
    <div className="photo-panel">
      <p className="section-intro">Turn a photo of a real stage into 3D. Best: a wide shot from the audience, or from above.</p>
      <div className="photo-view" role="group" aria-label="Where the photo was taken from">
        <span className="photo-view-label">Taken from</span>
        {PHOTO_VIEWS.map((option) => (
          <button
            key={option.view}
            type="button"
            className={`chip-button${view === option.view ? ' is-selected' : ''}`}
            aria-pressed={view === option.view}
            disabled={busy}
            onClick={() => view !== option.view && onChangeView(option.view)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="screen-controls is-flush">
        <button type="button" className="secondary-button" disabled={busy} onClick={() => fileInput.current?.click()}>
          {hasPhoto ? 'Use another photo…' : 'Choose a stage photo…'}
        </button>
        {hasPhoto && !busy && (
          <button type="button" className="secondary-button" onClick={onRemove}>
            Remove
          </button>
        )}
      </div>

      {progress && (
        <div className="photo-progress" role="status">
          <span>
            {progress.stage === 'downloading'
              ? `Downloading the depth model (first time only, about 27 MB)… ${progress.percent}%`
              : 'Working out depth…'}
          </span>
          <div className="progress-track">
            <div
              className={`progress-fill${progress.stage === 'estimating' ? ' is-indeterminate' : ''}`}
              style={progress.stage === 'downloading' ? { width: `${progress.percent}%` } : undefined}
            />
          </div>
        </div>
      )}

      {error && !busy && (
        <p className="photo-error" role="alert">
          {error}
        </p>
      )}

      {photoUrl && !busy && (
        <figure className="photo-floor">
          <div className="photo-floor-frame">
            <img src={photoUrl} alt="The stage photo" />
            {floorOutline && (
              <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
                <polygon className="floor-shape" points={pointsText(floorOutline)} />
                {pieces.map((piece) => (
                  <polygon key={piece.label} className="piece-shape" points={pointsText(piece.outline)} />
                ))}
                {turntableCircles.map((circle, index) => (
                  <polygon key={`circle ${index}`} className="turntable-shape" points={pointsText(circle)} />
                ))}
                {stairs?.map((box, index) => <BoxShape key={`stairs ${index}`} box={box} className="stair-shape" />)}
                {ladders?.map((box, index) => <BoxShape key={`ladder ${index}`} box={box} className="ladder-shape" />)}
                {pillars?.map((box, index) => <BoxShape key={`pillar ${index}`} box={box} className="pillar-shape" />)}
                {benches?.map((box, index) => <BoxShape key={`bench ${index}`} box={box} className="bench-shape" />)}
              </svg>
            )}
            {pieces.map((piece) => {
              const top = Math.min(...piece.outline.map((point) => point.v));
              const middle = piece.outline.reduce((total, point) => total + point.u, 0) / piece.outline.length;
              return (
                <span
                  key={piece.label}
                  className="piece-label"
                  style={{ left: `${middle * 100}%`, top: `${top * 100}%` }}
                >
                  {piece.label}
                </span>
              );
            })}
            {stairs?.map((box, index) => (
              <BoxLabel key={`stairs ${index}`} box={box} className="is-stairs" text={`Stairs ${index + 1}`} />
            ))}
            {ladders?.map((box, index) => (
              <BoxLabel key={`ladder ${index}`} box={box} className="is-ladder" text={`Ladder ${index + 1}`} />
            ))}
            {pillars?.map((box, index) => (
              <BoxLabel key={`pillar ${index}`} box={box} className="is-pillar" text={`Pillar ${index + 1}`} />
            ))}
            {benches?.map((box, index) => (
              <BoxLabel key={`bench ${index}`} box={box} className="is-bench" text={`Bench ${index + 1}`} />
            ))}
          </div>
          <figcaption>
            {floorOutline
              ? `Red: the stage floor. Blue: ${piecesCaption}.${stairsCaption}` +
                (turntableCircles.length > 0 ? ' Yellow: the turntable.' : '')
              : 'No flat stage floor found in this photo'}
          </figcaption>
        </figure>
      )}

      {stairProgress && (
        <div className="photo-progress" role="status">
          <span>
            {stairProgress.stage === 'downloading'
              ? `Downloading the set-piece finder (first time only, about 205 MB)… ${stairProgress.percent}%`
              : `Looking for ${lookingFor ?? 'set pieces'}…`}
          </span>
          <div className="progress-track">
            <div
              className={`progress-fill${stairProgress.stage === 'looking' ? ' is-indeterminate' : ''}`}
              style={stairProgress.stage === 'downloading' ? { width: `${stairProgress.percent}%` } : undefined}
            />
          </div>
        </div>
      )}

      {stairError && !busy && (
        <p className="photo-error" role="alert">
          {stairError}
        </p>
      )}

      {view === 'above' && photoUrl && !busy && <TopLevelField meters={topLevel} onChange={onChangeTopLevel} />}

      {onFindPieces && photoUrl && !busy && (
        <div className="find-pieces">
          <span className="photo-view-label">Look for</span>
          {FIND_BUTTONS.filter((button) => view !== 'above' || button.fromAbove).map((button) => (
            <button
              key={button.kind}
              type="button"
              className="chip-button"
              title={`Look for ${button.kind} (click again to look harder)`}
              onClick={() => onFindPieces(button.kind)}
            >
              {button.label}
            </button>
          ))}
        </div>
      )}
      {onFindPieces && photoUrl && !busy && (
        <p className="find-stairs-note">
          {stairs || ladders || pillars || benches
            ? 'Not right? Click again to look harder.'
            : 'The first look downloads the finder once, about 205 MB.'}
        </p>
      )}

      {onFindTurntable && photoUrl && !busy && (
        <div className="find-stairs">
          <button type="button" className="secondary-button" onClick={onFindTurntable}>
            {turntableCircles.length > 0 ? 'Find the turntable again' : 'Find a turntable'}
          </button>
          <span className="find-stairs-note">Circles in the floor that turn, like Hamilton&rsquo;s</span>
        </div>
      )}

      {onPaintWall && photoUrl && !busy && (
        <div className="find-stairs">
          <button type="button" className="secondary-button" onClick={onPaintWall}>
            Paint the back wall from this photo
          </button>
          <span className="find-stairs-note">Hangs it as a backdrop</span>
        </div>
      )}

      {onPaintFloor && photoUrl && !busy && (
        <label className="toggle">
          <input type="checkbox" checked={floorPainted} onChange={() => onPaintFloor(!floorPainted)} />
          Paint the stage floor from this photo
        </label>
      )}

      {hasPhoto && !busy && (
        <label className="toggle">
          <input type="checkbox" checked={active} onChange={() => onToggle(!active)} />
          Show {name ? `"${name}"` : 'the photo'} in 3D instead of my set
        </label>
      )}

      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(changeEvent) => {
          const file = changeEvent.target.files?.[0];
          if (file) {
            onChoose(file);
          }
          changeEvent.target.value = '';
        }}
      />
    </div>
  );
}

// The top level's height in a photo from above can be typed between these (feet).
const TOP_LEVEL_FEET = { min: 1, max: 40 };

// How high the top level of platforms is, in feet: the photo from above can't tell, so it's typed.
function TopLevelField({ meters, onChange }: { meters: number; onChange: (meters: number) => void }) {
  const feet = Math.round((meters / METERS_PER_FOOT) * 10) / 10;
  // While typing, the box holds text; it resets to the real height whenever that changes.
  const [draft, setDraft] = useState({ for: feet, text: String(feet) });
  const current = draft.for === feet ? draft : { for: feet, text: String(feet) };

  const commit = () => {
    const typed = Number(current.text);
    if (
      current.text.trim() !== '' &&
      typed >= TOP_LEVEL_FEET.min &&
      typed <= TOP_LEVEL_FEET.max &&
      typed !== feet
    ) {
      onChange(typed * METERS_PER_FOOT);
    } else {
      setDraft({ for: feet, text: String(feet) });
    }
  };

  return (
    <label className="facing-field">
      Top level
      <input
        type="number"
        min={TOP_LEVEL_FEET.min}
        max={TOP_LEVEL_FEET.max}
        step={0.5}
        value={current.text}
        onChange={(changeEvent) => setDraft({ for: feet, text: changeEvent.target.value })}
        onBlur={commit}
        onKeyDown={(keyEvent) => keyEvent.key === 'Enter' && commit()}
      />
      ft<span className="facing-hint">the highest platforms; lower ones keep their share</span>
    </label>
  );
}

// A box found in the photo, drawn on it (in the outline's 0-to-1 space).
function BoxShape({ box, className }: { box: PhotoBox; className: string }) {
  return (
    <rect
      className={className}
      x={box.left}
      y={box.top}
      width={box.right - box.left}
      height={box.bottom - box.top}
    />
  );
}

// A box's name, just above its top middle.
function BoxLabel({ box, className, text }: { box: PhotoBox; className: string; text: string }) {
  return (
    <span
      className={`piece-label ${className}`}
      style={{ left: `${((box.left + box.right) / 2) * 100}%`, top: `${box.top * 100}%` }}
    >
      {text}
    </span>
  );
}
