import { useEffect, useRef, useState } from 'react';
import { CUTOUT_FEET, drawingProblem, paintedBounds } from '../stage/drawings';

// What the pad hands back: the painted picture trimmed to its shape, and how to size it.
export interface PaintedDrawing {
  name: string;
  heightFeet: number;
  file: Blob;
  pixelWidth: number;
  pixelHeight: number;
}

// A saved drawing opened again for changes: its picture, name, and height.
export interface DrawingToEdit {
  name: string;
  heightFeet: number;
  url: string;
}

interface DrawingPadProps {
  // Left out for a new drawing.
  editing?: DrawingToEdit;
  onSave: (drawing: PaintedDrawing) => void;
  onCancel: () => void;
}

// The pad's canvas is square, drawn at a fixed resolution and scaled to fit on screen.
const CANVAS_SIZE = 512;
// Brown first, since that's where the pad starts: near-black paint would vanish on a black stage.
const COLORS = ['#7a4a26', '#262424', '#3f7d3a', '#2f6db3', '#c23b3b', '#e0a526', '#8a5bb5', '#ffffff'];
const BRUSHES = [
  { label: 'Thin', width: 6 },
  { label: 'Medium', width: 16 },
  { label: 'Thick', width: 36 },
];
// Room kept around the painting when it's trimmed, so the edges aren't sliced off.
const TRIM_PADDING = 4;

// A small paint program: paint a picture, name it, give it a height, and it goes on stage as a
// cutout in the shape of what was painted.
export function DrawingPad({ editing, onSave, onCancel }: DrawingPadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const [color, setColor] = useState(COLORS[0]);
  const [brush, setBrush] = useState(BRUSHES[1].width);
  const [erasing, setErasing] = useState(false);
  const [name, setName] = useState(editing?.name ?? '');
  const [heightFeet, setHeightFeet] = useState(editing ? String(Math.round(editing.heightFeet * 2) / 2) : '6');
  const [problem, setProblem] = useState<string | null>(null);

  // Escape closes the pad, as with any dialog.
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => event.key === 'Escape' && onCancel();
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onCancel]);

  const context = () => canvasRef.current!.getContext('2d')!;

  // A drawing being edited starts in the middle of the pad, where painting can carry on.
  const editingUrl = editing?.url;
  useEffect(() => {
    if (!editingUrl) {
      return;
    }
    const picture = new Image();
    picture.onload = () => {
      const ink = canvasRef.current?.getContext('2d');
      if (ink) {
        ink.drawImage(picture, (CANVAS_SIZE - picture.width) / 2, (CANVAS_SIZE - picture.height) / 2);
      }
    };
    picture.src = editingUrl;
  }, [editingUrl]);

  // Where the pointer is on the canvas, in canvas pixels (it's shown smaller than it's drawn).
  const canvasPoint = (event: React.PointerEvent) => {
    const bounds = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * CANVAS_SIZE,
      y: ((event.clientY - bounds.top) / bounds.height) * CANVAS_SIZE,
    };
  };

  const paintTo = (point: { x: number; y: number }) => {
    const ink = context();
    const from = lastPoint.current ?? point;
    ink.globalCompositeOperation = erasing ? 'destination-out' : 'source-over';
    ink.strokeStyle = color;
    ink.lineWidth = brush;
    ink.lineCap = 'round';
    ink.lineJoin = 'round';
    ink.beginPath();
    ink.moveTo(from.x, from.y);
    // A dot when the pointer hasn't moved yet, so a single click leaves a mark.
    ink.lineTo(point.x + (from === point ? 0.01 : 0), point.y);
    ink.stroke();
    lastPoint.current = point;
  };

  const clear = () => context().clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  const save = () => {
    const canvas = canvasRef.current!;
    const { data } = context().getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    const bounds = paintedBounds(data, CANVAS_SIZE, CANVAS_SIZE, TRIM_PADDING);
    const found = drawingProblem(name, heightFeet, bounds !== null);
    setProblem(found);
    if (found || !bounds) {
      return;
    }
    // Only the painted part is kept, so the cutout is the drawing's shape and size.
    const trimmed = document.createElement('canvas');
    trimmed.width = bounds.width;
    trimmed.height = bounds.height;
    trimmed.getContext('2d')!.drawImage(canvas, -bounds.x, -bounds.y);
    trimmed.toBlob((file) => {
      if (!file) {
        setProblem("The browser couldn't save the drawing. Try again.");
        return;
      }
      onSave({
        name: name.trim(),
        heightFeet: Number(heightFeet),
        file,
        pixelWidth: bounds.width,
        pixelHeight: bounds.height,
      });
    }, 'image/png');
  };

  return (
    <div className="dialog-backdrop" onPointerDown={(event) => event.target === event.currentTarget && onCancel()}>
      <div className="drawing-pad" role="dialog" aria-modal="true" aria-labelledby="drawing-pad-title">
        <h2 id="drawing-pad-title" className="drawing-title">
          {editing ? `Edit "${editing.name}"` : 'Draw your own cutout'}
        </h2>
        <p className="section-intro">
          Paint a set piece. It stands on stage as a flat cutout in the shape you paint, like a painted plywood tree.
        </p>
        <div className="drawing-tools">
          <div className="drawing-colors" role="radiogroup" aria-label="Paint color">
            {COLORS.map((swatch) => (
              <button
                key={swatch}
                type="button"
                role="radio"
                aria-checked={!erasing && color === swatch}
                aria-label={`Paint color ${swatch}`}
                className={`swatch${!erasing && color === swatch ? ' is-selected' : ''}`}
                style={{ background: swatch }}
                onClick={() => {
                  setColor(swatch);
                  setErasing(false);
                }}
              />
            ))}
          </div>
          <div className="drawing-brushes" role="radiogroup" aria-label="Brush">
            {BRUSHES.map(({ label, width }) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={brush === width}
                className={`chip-button${brush === width ? ' is-selected' : ''}`}
                onClick={() => setBrush(width)}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={erasing}
              className={`chip-button${erasing ? ' is-selected' : ''}`}
              onClick={() => setErasing(!erasing)}
            >
              Eraser
            </button>
            <button type="button" className="chip-button" onClick={clear}>
              Clear
            </button>
          </div>
        </div>
        <canvas
          ref={canvasRef}
          className="drawing-canvas"
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          aria-label="Drawing area"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            lastPoint.current = null;
            paintTo(canvasPoint(event));
          }}
          onPointerMove={(event) => {
            if (lastPoint.current) {
              paintTo(canvasPoint(event));
            }
          }}
          onPointerUp={() => {
            lastPoint.current = null;
          }}
        />
        <div className="drawing-fields">
          <label className="drawing-field">
            <span>Name</span>
            <input
              type="text"
              value={name}
              placeholder="Tree"
              maxLength={40}
              onChange={(changeEvent) => setName(changeEvent.target.value)}
            />
          </label>
          <label className="drawing-field">
            <span>Height</span>
            <input
              type="number"
              min={CUTOUT_FEET.min}
              max={CUTOUT_FEET.max}
              step={0.5}
              value={heightFeet}
              onChange={(changeEvent) => setHeightFeet(changeEvent.target.value)}
            />
            <span className="unit">ft</span>
          </label>
        </div>
        {problem && (
          <p className="photo-error" role="alert">
            {problem}
          </p>
        )}
        <div className="drawing-actions">
          <button type="button" className="secondary-button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="primary-button" onClick={save}>
            {editing ? 'Save' : 'Add to stage'}
          </button>
        </div>
      </div>
    </div>
  );
}
