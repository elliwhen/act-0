interface OpeningCoverProps {
  // The stage lights are coming up, so it lets clicks through.
  rising: boolean;
  onSkip: () => void;
}

// Lies over the stage while it opens, so a click anywhere skips to the lights coming up (any key
// does too; see App). The title itself is part of the 3D picture; its words are here for screen
// readers.
export function OpeningCover({ rising, onSkip }: OpeningCoverProps) {
  return (
    <div className={`opening${rising ? ' is-rising' : ''}`} onPointerDown={onSkip}>
      <h1 className="for-screen-readers">ACT: ZERO</h1>
      <button type="button" className="opening-skip" onClick={onSkip}>
        Skip
      </button>
    </div>
  );
}
