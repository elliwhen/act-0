// The opening: the page starts black, the ghost light comes on (the one bulb theaters leave
// burning on an empty stage), the title shows and burns out, then the stage lights rise and the
// controls come in. The timing lives here; the 3D view reads the light levels each frame, the page the phases.

// A scene change, later on: how long the stage lights take to go out, and to come up on the new
// stage (milliseconds).
export const BLACKOUT_MS = 420;
export const LIGHTS_UP_MS = 1100;

export interface OpeningTimes {
  // When each part starts, in milliseconds from the first frame, and when it's all over.
  ghost: number;
  title: number;
  titleOut: number;
  rise: number;
  end: number;
}

// The first visit takes its time; after that it's a short curtain-raiser.
export const FIRST_OPENING: OpeningTimes = { ghost: 300, title: 800, titleOut: 2500, rise: 2900, end: 4400 };
export const SHORT_OPENING: OpeningTimes = { ghost: 50, title: 250, titleOut: 1150, rise: 1400, end: 2500 };

export interface Opening {
  // When its first frame was drawn (performance.now()); null until then, all dark.
  startedAt: number | null;
  times: OpeningTimes;
}

// The bulb catches, dips, and settles, like an old lamp.
const BULB_CATCHES: [number, number][] = [
  [0, 0],
  [60, 0.7],
  [130, 0.15],
  [260, 0.55],
  [340, 0.35],
  [900, 1],
];

// How long the title takes to burn out (milliseconds).
const TITLE_OUT_MS = 600;

// How bright the ghost light, the title, and the stage lights are (0 dark, 1 full) at `now`.
export function openingLevels(opening: Opening, now: number): { ghost: number; title: number; stage: number } {
  if (opening.startedAt === null) {
    return { ghost: 0, title: 0, stage: 0 };
  }
  const { times } = opening;
  const elapsed = now - opening.startedAt;
  return {
    ghost: alongCurve(BULB_CATCHES, elapsed - times.ghost),
    title: alongCurve(BULB_CATCHES, elapsed - times.title) * (1 - smooth((elapsed - times.titleOut) / TITLE_OUT_MS)),
    stage: smooth((elapsed - times.rise) / (times.end - times.rise)),
  };
}

function alongCurve(points: [number, number][], at: number): number {
  const next = points.findIndex(([time]) => time > at);
  if (next === 0) {
    return points[0][1];
  }
  if (next === -1) {
    return points[points.length - 1][1];
  }
  const [startTime, start] = points[next - 1];
  const [endTime, end] = points[next];
  return start + ((end - start) * (at - startTime)) / (endTime - startTime);
}

function smooth(progress: number): number {
  const t = Math.min(1, Math.max(0, progress));
  return t * t * (3 - 2 * t);
}

const SEEN_KEY = 'act0.opening.v1';
type Remembers = Pick<Storage, 'getItem' | 'setItem'>;

// Which opening to play: the long one on the first visit ever, the short one in a new tab later,
// and none on a refresh (this tab has already seen it) or when motion is turned down.
export function openingFor(
  reducedMotion: boolean,
  visits: Remembers = globalThis.localStorage,
  tab: Remembers = globalThis.sessionStorage,
): OpeningTimes | null {
  try {
    if (reducedMotion || tab.getItem(SEEN_KEY)) {
      return null;
    }
    return visits.getItem(SEEN_KEY) ? SHORT_OPENING : FIRST_OPENING;
  } catch {
    // Storage is blocked, so it can't tell visits apart: keep it short.
    return SHORT_OPENING;
  }
}

export function rememberOpening(
  visits: Remembers = globalThis.localStorage,
  tab: Remembers = globalThis.sessionStorage,
) {
  try {
    visits.setItem(SEEN_KEY, 'seen');
    tab.setItem(SEEN_KEY, 'seen');
  } catch {
    // It just plays again next time.
  }
}
