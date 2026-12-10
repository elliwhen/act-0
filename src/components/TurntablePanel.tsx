import type { Turntable } from '../stage/turntable';
import { formatLength } from '../stage/units';

interface TurntablePanelProps {
  turntable: Turntable;
  spinning: boolean;
  onPlay: () => void;
  onStop: () => void;
  // A part's new speed, in turns a minute (positive is counterclockwise seen from above).
  onSpeed: (part: 'disc' | 'ring', speed: number) => void;
  onRemove: () => void;
}

// Turns a minute to choose from: a slow drift to a quick spin.
const SPEEDS = [0.5, 1, 2, 3, 4, 6];

// One part's controls: which way it turns, and how fast.
function PartControls({ label, speed, onSpeed }: { label: string; speed: number; onSpeed: (speed: number) => void }) {
  const turns = Math.abs(speed);
  const ways = [
    { name: 'Counterclockwise', sign: 1 },
    { name: 'Clockwise', sign: -1 },
  ];
  return (
    <div className="turntable-part" role="group" aria-label={`${label} turning`}>
      <span className="photo-view-label">{label}</span>
      {ways.map((way) => (
        <button
          key={way.name}
          type="button"
          className={`chip-button${Math.sign(speed) === way.sign ? ' is-selected' : ''}`}
          aria-pressed={Math.sign(speed) === way.sign}
          onClick={() => onSpeed(way.sign * turns)}
        >
          {way.name}
        </button>
      ))}
      <select
        aria-label={`${label} speed`}
        value={turns}
        onChange={(event) => onSpeed(Math.sign(speed) * Number(event.target.value))}
      >
        {SPEEDS.map((choice) => (
          <option key={choice} value={choice}>
            {choice} {choice === 1 ? 'turn' : 'turns'} a minute
          </option>
        ))}
      </select>
    </div>
  );
}

// The stage's turntable: how big it is, which way and how fast its disc and ring turn, and
// spinning it. Whatever stands on a part turns with it.
export function TurntablePanel({ turntable, spinning, onPlay, onStop, onSpeed, onRemove }: TurntablePanelProps) {
  const disc = formatLength(turntable.discRadius * 2);
  const ring = turntable.ringRadius === undefined ? null : formatLength(turntable.ringRadius * 2);
  return (
    <div className="turntable-panel">
      <p className="section-intro">
        {ring
          ? `A disc ${disc} across, inside a ring ${ring} across. Each turns on its own, carrying what stands on it.`
          : `A disc ${disc} across. It turns carrying what stands on it.`}
      </p>
      <PartControls label="Disc" speed={turntable.discSpeed} onSpeed={(speed) => onSpeed('disc', speed)} />
      {ring && <PartControls label="Ring" speed={turntable.ringSpeed} onSpeed={(speed) => onSpeed('ring', speed)} />}
      <div className="screen-controls is-flush">
        <button type="button" className="primary-button" onClick={spinning ? onStop : onPlay}>
          {spinning ? 'Stop' : 'Play'}
        </button>
        {!spinning && (
          <button type="button" className="secondary-button" onClick={onRemove}>
            Remove turntable
          </button>
        )}
      </div>
    </div>
  );
}
