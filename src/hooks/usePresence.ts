import { useEffect, useState } from 'react';

// How long a floating control takes to leave (milliseconds): matches --settle in index.css.
export const LEAVE_MS = 320;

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
