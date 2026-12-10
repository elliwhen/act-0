import { useEffect, useRef } from 'react';

interface PaintFieldProps {
  // The color it's painted ("#rrggbb"), or undefined for its usual look.
  color?: string;
  disabled: boolean;
  // Called with the color picked, or null to go back to the usual look.
  onPaint: (color: string | null) => void;
}

// What the swatch shows for a piece in its usual look, which has no single color.
const USUAL_SWATCH = '#8a8683';

// A color swatch for the selected piece: click it to pick a color and paint the piece.
export function PaintField({ color, disabled, onPaint }: PaintFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const onPaintRef = useRef(onPaint);
  useEffect(() => {
    onPaintRef.current = onPaint;
  });

  // Painted once the picker closes (the browser's "change"), not at every color passed on the
  // way, so the log gets one line per color chosen.
  useEffect(() => {
    const swatch = input.current!;
    const paint = () => onPaintRef.current(swatch.value);
    swatch.addEventListener('change', paint);
    return () => swatch.removeEventListener('change', paint);
  }, []);

  return (
    <div className="paint-field">
      <label className="paint-label">
        Color
        {/* Left to the browser while picking (the page gives it a new key for each color). */}
        <input ref={input} type="color" defaultValue={color ?? USUAL_SWATCH} disabled={disabled} />
      </label>
      {color ? (
        <button type="button" className="chip-button" disabled={disabled} onClick={() => onPaint(null)}>
          Usual color
        </button>
      ) : (
        <span className="paint-hint">Click the swatch to paint it</span>
      )}
    </div>
  );
}
