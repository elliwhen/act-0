import { type Drawing, drawingSizeText } from '../stage/drawings';
import { addCommandFor, PROP_INFO, PROP_KINDS, type PropKind, usualSizeText } from '../stage/props';

type ShownDrawing = Drawing & { url: string };

interface AddToStageProps {
  // The drawings painted so far, each ready to go on stage again.
  drawings: ShownDrawing[];
  // Runs a command, just as if it had been typed.
  onRun: (command: string) => void;
  onAddDrawing: (drawing: ShownDrawing) => void;
  onEditDrawing: (drawing: ShownDrawing) => void;
  onRemoveDrawing: (drawing: ShownDrawing) => void;
  onDraw: () => void;
}

// One button per kind that looks different (a stool is a small chair, a desk a table); the rest
// are named in a line below, to type. Cutouts come from the drawings rather than a blank board.
const BUTTON_KINDS: PropKind[] = ['table', 'chair', 'couch', 'platform', 'stairs', 'flat', 'person', 'booth', 'camera'];
const TYPED_KINDS = PROP_KINDS.filter((kind) => kind !== 'cutout' && !BUTTON_KINDS.includes(kind));

// The main things that can go on stage, one click each, for anyone who doesn't know the commands
// yet. Each click runs the same command as typing it, so the log shows how to type it next time.
export function AddToStage({
  drawings,
  onRun,
  onAddDrawing,
  onEditDrawing,
  onRemoveDrawing,
  onDraw,
}: AddToStageProps) {
  return (
    <div className="add-to-stage">
      <div className="add-grid">
        {BUTTON_KINDS.map((kind) => (
          <button key={kind} type="button" className="add-button" onClick={() => onRun(addCommandFor(kind))}>
            <span className="add-name">{PROP_INFO[kind].name}</span>
            <span className="add-size">{usualSizeText(kind)}</span>
          </button>
        ))}
        {drawings.map((drawing) => (
          <div key={drawing.id} className="add-drawing">
            <button
              type="button"
              className="add-button is-drawing"
              title={`Put another "${drawing.name}" cutout on stage`}
              onClick={() => onAddDrawing(drawing)}
            >
              <img className="add-picture" src={drawing.url} alt="" />
              <span className="add-name">{drawing.name}</span>
              <span className="add-size">{drawingSizeText(drawing)}</span>
            </button>
            <div className="drawing-buttons">
              <button
                type="button"
                className="drawing-button"
                aria-label={`Edit "${drawing.name}"`}
                title="Edit"
                onClick={() => onEditDrawing(drawing)}
              >
                ✎
              </button>
              <button
                type="button"
                className="drawing-button"
                aria-label={`Remove "${drawing.name}"`}
                title="Remove"
                onClick={() => onRemoveDrawing(drawing)}
              >
                ×
              </button>
            </div>
          </div>
        ))}
        <button type="button" className="add-button is-draw" onClick={onDraw}>
          <span className="add-name">Draw your own…</span>
          <span className="add-size">Paint a cutout</span>
        </button>
      </div>
      <p className="add-more">More by typing: {TYPED_KINDS.map((kind) => PROP_INFO[kind].name.toLowerCase()).join(', ')}.</p>
    </div>
  );
}
