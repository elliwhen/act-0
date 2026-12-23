// Thin line icons for the interface, all drawn the same way: a 20-unit square, a 1.25-unit stroke
// in the text's color, no fill. Brightness comes from the text color and opacity around them.

import type { ReactNode } from 'react';

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      className="line-icon"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const UndoIcon = () => (
  <Icon>
    <path d="M7.5 5 3.5 9l4 4" />
    <path d="M3.5 9h8.25a4.75 4.75 0 0 1 0 9.5H9" />
  </Icon>
);

export const RedoIcon = () => (
  <Icon>
    <path d="m12.5 5 4 4-4 4" />
    <path d="M16.5 9H8.25a4.75 4.75 0 0 0 0 9.5H11" />
  </Icon>
);

export const FolderIcon = () => (
  <Icon>
    <path d="M2.75 5.5v9.75c0 .55.45 1 1 1h12.5c.55 0 1-.45 1-1V7.5c0-.55-.45-1-1-1H9.5L8 4.5H3.75c-.55 0-1 .45-1 1Z" />
  </Icon>
);

export const AccountIcon = () => (
  <Icon>
    <circle cx="10" cy="7" r="3.25" />
    <path d="M3.75 17.25c.9-3 3.3-4.75 6.25-4.75s5.35 1.75 6.25 4.75" />
  </Icon>
);

// Reset view: a framing mark, the camera back to the audience.
export const FrameIcon = () => (
  <Icon>
    <path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" />
    <circle cx="10" cy="10" r="1.5" />
  </Icon>
);

// Clean view: the picture out to the edges.
export const ExpandIcon = () => (
  <Icon>
    <path d="M12 3h5v5M8 17H3v-5M17 3l-5.5 5.5M3 17l5.5-5.5" />
  </Icon>
);

// Run a command: an arrow into the line.
export const SubmitIcon = () => (
  <Icon size={16}>
    <path d="M4 10h11M11 6l4 4-4 4" />
  </Icon>
);

// Help: a question mark in a ring.
export const HelpIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.25" />
    <path d="M7.9 7.9a2.15 2.15 0 1 1 3 2c-.6.27-.9.7-.9 1.35v.25" />
    <circle cx="10" cy="14" r="0.4" fill="currentColor" />
  </Icon>
);

export const CloseIcon = () => (
  <Icon size={14}>
    <path d="m5 5 10 10M15 5 5 15" />
  </Icon>
);
