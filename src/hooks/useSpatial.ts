import { type RefObject, useEffect } from 'react';
import { breath, eased, nearness } from './spatial';

// Each floating group's distance in front of the stage: nearer ones shift more as the pointer
// moves (parallax). Build's lists also turn toward the stage, like the walls of a set. Stage and
// Storyboard are left out: they're forms to read and fill in, so they stay flat and still.
const GROUPS: { selector: string; depth: number; turns: boolean }[] = [
  { selector: '.on-stage-group', depth: 0.7, turns: true },
  { selector: '.add-group', depth: 1.35, turns: true },
  { selector: '.top-nav', depth: 0.45, turns: false },
  { selector: '.selection-tools', depth: 1.1, turns: false },
  { selector: '.corner-tools', depth: 0.45, turns: false },
];
// What the pointer's light falls on.
const LIT = '.prop-row, .component-name, .toggle, .nav-mode, .nav-icon, .handle-mode, .command-form';

const PARALLAX = 20;
const DRIFT = 4;
const TURN = 14;
// The turn follows the pointer a little, as if you leaned to look.
const LEAN = 3;
const REST_BACK = 70;

interface Standing {
  // How far forward it has come: 0 resting back, 1 with the pointer or the keyboard on it.
  attention: number;
}

// Gives the floating controls inside `ref` depth, light and breath, by setting a few CSS
// variables each frame; the stylesheet says what they do. Off with reduced motion.
export function useSpatial(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, away: true };
    // Where the pointer is from the middle of the window (-1 to 1), eased.
    const look = { x: 0, y: 0 };
    const standing = new WeakMap<Element, Standing>();
    const light = new WeakMap<Element, number>();
    let dragging = false;
    let last = performance.now();
    let frame = 0;

    const move = (event: PointerEvent) => {
      Object.assign(pointer, { x: event.clientX, y: event.clientY, away: event.pointerType === 'touch' });
    };
    const leave = () => {
      pointer.away = true;
    };
    // While the stage is being turned the controls hold still, so only one thing moves.
    const press = (event: PointerEvent) => {
      dragging = event.target instanceof HTMLCanvasElement;
    };
    const release = () => {
      dragging = false;
    };

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const root = ref.current;
      if (!root) {
        return;
      }
      const passed = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!dragging) {
        const wanted = pointer.away
          ? { x: 0, y: 0 }
          : { x: (pointer.x / window.innerWidth) * 2 - 1, y: (pointer.y / window.innerHeight) * 2 - 1 };
        look.x = eased(look.x, wanted.x, passed, 0.16);
        look.y = eased(look.y, wanted.y, passed, 0.16);
      }

      // Everything is measured before anything is moved, so the page lays out once a frame.
      const groups = GROUPS.flatMap((group, index) => {
        const element = root.querySelector<HTMLElement>(group.selector);
        return element ? [{ ...group, index, element, box: element.getBoundingClientRect() }] : [];
      });
      const rows = [...root.querySelectorAll<HTMLElement>(LIT)].flatMap((element) => {
        const wanted = pointer.away || dragging ? 0 : nearness(pointer, element.getBoundingClientRect());
        const before = light.get(element) ?? 0;
        return wanted === before ? [] : [{ element, level: eased(before, wanted, passed, wanted > before ? 0.045 : 0.14) }];
      });

      for (const { element, box, depth, turns, index } of groups) {
        const stand = standing.get(element) ?? { attention: 0 };
        standing.set(element, stand);
        const attended =
          (!pointer.away && nearness(pointer, { ...box, top: pointer.y, bottom: pointer.y }, 220) > 0.05 &&
            pointer.y > box.top - 60 && pointer.y < box.bottom + 60) ||
          element.contains(document.activeElement);
        stand.attention = eased(stand.attention, attended ? 1 : 0, passed, attended ? 0.12 : 0.35);
        const drift = breath(now / 1000, index * 1.7);
        // It holds still under the pointer, so nothing slides away as you aim.
        const calm = 1 - stand.attention;
        const style = element.style;
        style.setProperty('--shift-x', `${(-look.x * PARALLAX * depth * (0.4 + 0.6 * calm) + drift.x * DRIFT * calm).toFixed(2)}px`);
        style.setProperty('--shift-y', `${(-look.y * PARALLAX * 0.6 * depth * (0.4 + 0.6 * calm) + drift.y * DRIFT * calm).toFixed(2)}px`);
        style.setProperty('--attention', stand.attention.toFixed(3));
        if (turns) {
          const side = box.left + box.width / 2 < window.innerWidth / 2 ? 1 : -1;
          style.setProperty('--turn', `${(side * TURN * (0.3 + 0.7 * calm) + look.x * LEAN * calm).toFixed(2)}deg`);
          style.setProperty('--back', `${(-REST_BACK * calm).toFixed(1)}px`);
          style.setProperty('--hinge', side === 1 ? '0%' : '100%');
        }
      }
      for (const { element, level } of rows) {
        light.set(element, level);
        element.style.setProperty('--near', level.toFixed(3));
      }
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', press, { capture: true });
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    document.documentElement.addEventListener('pointerleave', leave);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', press, { capture: true });
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [ref]);
}
