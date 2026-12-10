import { useState } from 'react';
import { formatLength, METERS_PER_FOOT } from '../stage/units';

interface StageSizeFieldsProps {
  width: number;
  depth: number;
  // Called with the typed size in meters when Enter is pressed or a field loses focus.
  onResize: (width: number, depth: number) => void;
}

// Width and depth of the acting area, typed in feet.
export function StageSizeFields({ width, depth, onResize }: StageSizeFieldsProps) {
  // While typing, the fields hold text; they reset to the real size whenever it changes.
  const shown = `${width}x${depth}`;
  const [draft, setDraft] = useState({ for: shown, width: toFeet(width), depth: toFeet(depth) });
  const current = draft.for === shown ? draft : { for: shown, width: toFeet(width), depth: toFeet(depth) };

  const commit = () => {
    const newWidth = Number(current.width) * METERS_PER_FOOT;
    const newDepth = Number(current.depth) * METERS_PER_FOOT;
    if (newWidth > 0 && newDepth > 0 && (newWidth !== width || newDepth !== depth)) {
      onResize(newWidth, newDepth);
    } else {
      setDraft({ for: shown, width: toFeet(width), depth: toFeet(depth) });
    }
  };

  const field = (label: string, key: 'width' | 'depth') => (
    <label className="size-field">
      <span>{label}</span>
      <input
        type="number"
        min={1}
        step={1}
        value={current[key]}
        onChange={(changeEvent) => setDraft({ ...current, [key]: changeEvent.target.value })}
        onBlur={commit}
        onKeyDown={(keyEvent) => keyEvent.key === 'Enter' && commit()}
      />
      <span className="unit">ft</span>
    </label>
  );

  return (
    <div className="stage-size" title={`${formatLength(width)} × ${formatLength(depth)}`}>
      {field('Width', 'width')}
      {field('Depth', 'depth')}
    </div>
  );
}

function toFeet(meters: number): string {
  return String(Math.round(meters / METERS_PER_FOOT));
}
