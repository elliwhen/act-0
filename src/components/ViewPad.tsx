import type { PointerEvent } from 'react';

interface ViewPadProps {
  // Who is being moved, for the buttons' names ("Walk Neighbor forward").
  who: string;
  // A button pressed or let go, named like the key it stands for (KeyW, TurnLeft).
  onHold: (key: string) => void;
  onRelease: (key: string) => void;
}

interface PadButton {
  key: string;
  label: string;
  symbol: string;
  area: string;
}

const MOVES: PadButton[] = [
  { key: 'KeyW', label: 'forward', symbol: '▲', area: 'up' },
  { key: 'KeyA', label: 'left', symbol: '◀', area: 'left' },
  { key: 'KeyD', label: 'right', symbol: '▶', area: 'right' },
  { key: 'KeyS', label: 'back', symbol: '▼', area: 'down' },
];

const TURNS: PadButton[] = [
  { key: 'TurnLeft', label: 'Turn left', symbol: '↺', area: 'turn-left' },
  { key: 'TurnRight', label: 'Turn right', symbol: '↻', area: 'turn-right' },
];

// Game-style controls over a person's or camera's view: arrows to walk (or fly) and buttons to
// turn, each working for as long as it's held, by mouse, trackpad, or finger.
export function ViewPad({ who, onHold, onRelease }: ViewPadProps) {
  const holdable = (button: PadButton, name: string) => {
    const press = (event: PointerEvent<HTMLButtonElement>) => {
      // Keeps the button's let-go even if the pointer slides off it.
      event.currentTarget.setPointerCapture(event.pointerId);
      onHold(button.key);
    };
    const letGo = () => onRelease(button.key);
    return (
      <button
        key={button.key}
        type="button"
        className={`view-pad-button view-pad-${button.area}`}
        aria-label={name}
        title={name}
        onPointerDown={press}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onLostPointerCapture={letGo}
        onContextMenu={(event) => event.preventDefault()}
      >
        {button.symbol}
      </button>
    );
  };
  return (
    <div className="view-pad" aria-label={`Controls for moving ${who}`}>
      <div className="view-pad-arrows">{MOVES.map((button) => holdable(button, `Move ${who} ${button.label}`))}</div>
      <div className="view-pad-turns">{TURNS.map((button) => holdable(button, `${button.label}, as ${who}`))}</div>
    </div>
  );
}
