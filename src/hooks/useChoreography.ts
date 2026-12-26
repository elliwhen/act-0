import { type RefObject, useLayoutEffect } from 'react';

// Everything that comes in one after another when a floating group appears, top to bottom: group
// names, each row, the command line, settings, menu entries, help sections.
export const CHOREOGRAPHED = [
  '.section-bar',
  '.selected-note',
  '.paint-field',
  '.facing-field',
  '.prop-row',
  '.component-row',
  '.command-box',
  '.stage-types > *',
  '.stage-type-about',
  '.stage-size',
  '.toggle',
  '.story-panel > *',
  '.menu-title',
  '.menu-note',
  '.new-set-button',
  '.save-set',
  '.share-set',
  '.saved-empty',
  '.set-card',
  '.help-text',
  '.help-list li',
  '.area-map-row',
  '.area-map-audience',
  '.help-example',
].join(', ');

// After this many, the rest arrive together, so a long list never keeps you waiting.
const MOST_STEPS = 14;

// Numbers each choreographed element inside `ref` in reading order (its --i), as the group
// appears, so the stylesheet can start each one a beat after the last. Rows added later get no
// number and simply arrive at once.
export function useChoreography(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    ref.current?.querySelectorAll<HTMLElement>(CHOREOGRAPHED).forEach((element, index) => {
      element.style.setProperty('--i', String(Math.min(index, MOST_STEPS)));
    });
  }, [ref]);
}
