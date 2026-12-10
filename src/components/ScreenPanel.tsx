import { useRef } from 'react';
import type { Backdrop } from '../stage/backdrops';
import type { ScreenFit, ScreenSettings } from '../stage/screen';

// A painted backdrop is built in: always there, and never removed.
type ShownBackdrop = Backdrop & { url: string; builtIn?: boolean };

interface ScreenPanelProps {
  // Which wall it's for, in words ("the back wall", "stage left").
  wallName: string;
  settings: ScreenSettings;
  backdrops: ShownBackdrop[];
  videoPaused: boolean;
  onToggle: (visible: boolean) => void;
  onFit: (fit: ScreenFit) => void;
  onAdd: (files: File[]) => void;
  onShow: (backdrop: ShownBackdrop) => void;
  onRemove: (backdrop: ShownBackdrop) => void;
  onTogglePlay: () => void;
}

const FITS: { fit: ScreenFit; label: string }[] = [
  { fit: 'whole', label: 'Whole picture' },
  { fit: 'fill', label: 'Fill the wall (trims edges)' },
];

// Controls for a backdrop on one wall: a library of pictures and videos kept as small previews,
// where clicking one puts it on the wall, and how it fits.
export function ScreenPanel({
  wallName,
  settings,
  backdrops,
  videoPaused,
  onToggle,
  onFit,
  onAdd,
  onShow,
  onRemove,
  onTogglePlay,
}: ScreenPanelProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const onWall = backdrops.find((backdrop) => backdrop.id === settings.backdropId);

  return (
    <div className="screen-panel">
      <label className="toggle">
        <input type="checkbox" checked={settings.visible} onChange={() => onToggle(!settings.visible)} />
        Show a backdrop on {wallName}
      </label>
      {settings.visible && (
        <>
          {backdrops.length > 0 && (
            <ul className="backdrops" aria-label="Backdrops">
              {backdrops.map((backdrop) => {
                const showing = backdrop.id === onWall?.id;
                return (
                  <li key={backdrop.id} className={`backdrop${showing ? ' is-showing' : ''}`}>
                    <button
                      type="button"
                      className="backdrop-preview"
                      aria-pressed={showing}
                      title={`Put "${backdrop.name}" on ${wallName}`}
                      onClick={() => onShow(backdrop)}
                    >
                      {backdrop.kind === 'image' ? (
                        <img src={backdrop.url} alt={backdrop.name} />
                      ) : (
                        <video src={backdrop.url} muted preload="metadata" aria-label={backdrop.name} />
                      )}
                      {backdrop.kind === 'video' && <span className="backdrop-tag">Video</span>}
                    </button>
                    {!backdrop.builtIn && (
                      <button
                        type="button"
                        className="backdrop-remove"
                        aria-label={`Remove "${backdrop.name}" from the backdrops`}
                        onClick={() => onRemove(backdrop)}
                      >
                        ×
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="screen-fit" role="radiogroup" aria-label="How pictures fit the wall">
            {FITS.map(({ fit, label }) => (
              <label key={fit}>
                <input
                  type="radio"
                  name="screen-fit"
                  checked={(settings.fit ?? 'whole') === fit}
                  onChange={() => onFit(fit)}
                />
                {label}
              </label>
            ))}
          </div>
          <div className="screen-controls">
            <button type="button" className="secondary-button" onClick={() => fileInput.current?.click()}>
              Add pictures or videos…
            </button>
            {onWall?.kind === 'video' && (
              <button type="button" className="secondary-button" onClick={onTogglePlay}>
                {videoPaused ? 'Play' : 'Pause'}
              </button>
            )}
            <p className="screen-name">
              {onWall
                ? `Projecting ${onWall.name}`
                : backdrops.length > 0
                  ? `Click a backdrop to put it on ${wallName}`
                  : 'No backdrops yet: add a picture or video'}
            </p>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="image/*,video/*"
            multiple
            hidden
            onChange={(changeEvent) => {
              const files = [...(changeEvent.target.files ?? [])];
              if (files.length > 0) {
                onAdd(files);
              }
              // Clear it, so choosing the same file again still counts as a change.
              changeEvent.target.value = '';
            }}
          />
        </>
      )}
    </div>
  );
}
