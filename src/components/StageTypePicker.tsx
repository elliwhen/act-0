import { useState } from 'react';
import { STAGE_LAYOUTS, STAGE_TYPES, type StageType } from '../stage/stageTypes';

interface StageTypePickerProps {
  chosen: StageType;
  onChoose: (type: StageType) => void;
}

// The stage types in a row, each with a bird's-eye picture of where the stage and the audience
// are, so someone new to theater words can choose by looking. One line below says what the chosen
// one is, or the one being pointed at.
export function StageTypePicker({ chosen, onChoose }: StageTypePickerProps) {
  const [pointedAt, setPointedAt] = useState<StageType | null>(null);
  return (
    <>
      <div className="stage-types" role="radiogroup" aria-label="Stage type">
        {STAGE_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            role="radio"
            aria-checked={chosen === type}
            className={`stage-type${chosen === type ? ' is-selected' : ''}`}
            onClick={() => onChoose(type)}
            onPointerEnter={() => setPointedAt(type)}
            onPointerLeave={() => setPointedAt(null)}
            onFocus={() => setPointedAt(type)}
            onBlur={() => setPointedAt(null)}
          >
            <StageTypeMap type={type} />
            <span className="stage-type-name">{STAGE_LAYOUTS[type].label}</span>
          </button>
        ))}
      </div>
      <p className="stage-type-about">{STAGE_LAYOUTS[pointedAt ?? chosen].description}</p>
    </>
  );
}

// A row of seats, drawn as small rounded squares from (x, y) going right.
function SeatRow({ x, y, count, vertical = false }: { x: number; y: number; count: number; vertical?: boolean }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <rect
          key={index}
          className="map-seat"
          x={vertical ? x : x + index * 7}
          y={vertical ? y + index * 7 : y}
          width={5}
          height={5}
          rx={1}
        />
      ))}
    </>
  );
}

// The picture for one stage type, seen from above with the audience at the bottom.
function StageTypeMap({ type }: { type: StageType }) {
  return (
    <svg className="stage-type-map" viewBox="0 0 80 60" aria-hidden="true">
      {type === 'endOn' && (
        <>
          {/* The raised stage, with a darker front edge where it drops to the audience. */}
          <rect className="map-stage" x={12} y={4} width={56} height={24} rx={1} />
          <rect className="map-stage-edge" x={12} y={26} width={56} height={4} />
          <SeatRow x={12} y={38} count={8} />
          <SeatRow x={12} y={46} count={8} />
          <SeatRow x={12} y={54} count={8} />
        </>
      )}
      {type === 'arena' && (
        <>
          <rect className="map-stage" x={26} y={16} width={28} height={28} rx={1} />
          <SeatRow x={26} y={6} count={4} />
          <SeatRow x={26} y={50} count={4} />
          <SeatRow x={15} y={16.5} count={4} vertical />
          <SeatRow x={60} y={16.5} count={4} vertical />
        </>
      )}
      {(type === 'room' || type === 'home') && (
        <>
          {/* An ordinary room: walls on three sides, windows along the back. */}
          <rect className="map-room" x={8} y={6} width={64} height={50} rx={2} />
          <rect className="map-floor" x={14} y={12} width={52} height={38} rx={1} />
          <rect className="map-stage-edge" x={16} y={6} width={12} height={2} />
          <rect className="map-stage-edge" x={34} y={6} width={12} height={2} />
          <rect className="map-stage-edge" x={52} y={6} width={12} height={2} />
        </>
      )}
      {type === 'blackBox' && (
        <>
          {/* A dark room; the stage is just the part of its floor nearest the back. */}
          <rect className="map-room" x={4} y={2} width={72} height={56} rx={2} />
          <rect className="map-floor" x={14} y={8} width={52} height={26} rx={1} />
          <SeatRow x={15} y={40} count={8} />
          <SeatRow x={15} y={48} count={8} />
        </>
      )}
    </svg>
  );
}
