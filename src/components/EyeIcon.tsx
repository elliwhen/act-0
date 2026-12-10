interface EyeIconProps {
  hidden: boolean;
}

// An eye, open when the piece shows, closed when it's hidden (Blender's outliner toggle).
export function EyeIcon({ hidden }: EyeIconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      {hidden ? (
        <path
          d="M2 7c1.6 2.2 3.7 3.3 6 3.3S12.4 9.2 14 7M4.2 9.3 3 11M8 10.3V12.4M11.8 9.3 13 11"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      ) : (
        <>
          <path
            d="M1.6 8C3.2 5.2 5.4 3.8 8 3.8s4.8 1.4 6.4 4.2c-1.6 2.8-3.8 4.2-6.4 4.2S3.2 10.8 1.6 8Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="8" cy="8" r="2.1" fill="currentColor" />
        </>
      )}
    </svg>
  );
}
