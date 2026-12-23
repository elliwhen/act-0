import { type Drawing, drawingSizeText } from '../stage/drawings';

type ShownDrawing = Drawing & { url: string };

interface CutoutPickerProps {
  // The drawings painted so far, each ready to go on stage again.
  drawings: ShownDrawing[];
  onAddDrawing: (drawing: ShownDrawing) => void;
  onEditDrawing: (drawing: ShownDrawing) => void;
  onRemoveDrawing: (drawing: ShownDrawing) => void;
  onDraw: () => void;
}

// Painted cutouts: each drawing made so far goes on stage again with one click, and a new one can
// be painted. (Everything else goes on stage by typing.)
export function CutoutPicker({ drawings, onAddDrawing, onEditDrawing, onRemoveDrawing, onDraw }: CutoutPickerProps) {
  return (
    <div className="add-grid">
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
  );
}
