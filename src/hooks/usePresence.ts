import { useEffect, useState } from 'react';

// How long a floating control takes to leave (milliseconds): matches --settle in index.css.
export const LEAVE_MS = 320;
// How long a group whose rows leave one after another takes: the last row's start (--row-gap-out
// times the most steps, 14) plus one row's exit (--row-out), in index.css.
export const CHOREOGRAPHY_LEAVE_MS = 14 * 14 + 180 + 20;

// Keeps something on screen a moment after it's told to go, so it can animate out: `mounted` is
// whether to draw it, `leaving` whether it's on its way out (for the leaving animation).
export function usePresence(visible: boolean, duration = LEAVE_MS): { mounted: boolean; leaving: boolean } {
  const [lingering, setLingering] = useState(visible);
  // Shown again: remember it at once, during this render (React's way to derive state from props).
  if (visible && !lingering) {
    setLingering(true);
  }
  useEffect(() => {
    if (visible) {
      return;
    }
    const timer = window.setTimeout(() => setLingering(false), duration);
    return () => window.clearTimeout(timer);
  }, [visible, duration]);
  return { mounted: visible || lingering, leaving: !visible && lingering };
}
