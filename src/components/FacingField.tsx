import { useState } from 'react';

interface FacingFieldProps {
  // The current facing in whole degrees: 0 faces the audience, 90 stage left.
  degrees: number;
  disabled: boolean;
  // Called with the typed angle when Enter is pressed or the box loses focus.
  onFace: (degrees: number) => void;
}

// An exact facing angle for the selected prop or person.
export function FacingField({ degrees, disabled, onFace }: FacingFieldProps) {
  // While typing, the box holds text; it resets to the real angle whenever that changes.
  const [draft, setDraft] = useState({ for: degrees, text: String(degrees) });
  const current = draft.for === degrees ? draft : { for: degrees, text: String(degrees) };

  const commit = () => {
    const typed = Number(current.text);
    if (current.text.trim() !== '' && Number.isFinite(typed) && typed !== degrees) {
      onFace(typed);
    } else {
      setDraft({ for: degrees, text: String(degrees) });
    }
  };

  return (
    <label className="facing-field" title="0° faces the audience, 90° stage left, 180° upstage, 270° stage right">
      Facing
      <input
        type="number"
        step={5}
        value={current.text}
        disabled={disabled}
        onChange={(changeEvent) => setDraft({ for: degrees, text: changeEvent.target.value })}
        onBlur={commit}
        onKeyDown={(keyEvent) => keyEvent.key === 'Enter' && commit()}
      />
      °<span className="facing-hint">0° = audience, 90° = stage left</span>
    </label>
  );
}
