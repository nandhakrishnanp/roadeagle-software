/** RoadEagle drone mark — front-view quadcopter drawn as inline SVG. */
export function DroneLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Rotors */}
      <ellipse cx="3.8" cy="6.5" rx="2.8" ry="1.1" />
      <ellipse cx="20.2" cy="6.5" rx="2.8" ry="1.1" />
      <path d="M3.8 7.6 V9.4" />
      <path d="M20.2 7.6 V9.4" />
      {/* Arms */}
      <path d="M3.8 9.4 L9.4 12.2" />
      <path d="M20.2 9.4 L14.6 12.2" />
      {/* Body */}
      <rect x="8.6" y="10.8" width="6.8" height="4.6" rx="2.1" />
      {/* Camera */}
      <circle cx="12" cy="13.1" r="1.5" />
      <circle cx="12" cy="13.1" r="0.45" fill="currentColor" stroke="none" />
      {/* Legs */}
      <path d="M9.8 15.4 L9 18.6" />
      <path d="M14.2 15.4 L15 18.6" />
      <path d="M7.6 18.6 H10.4" />
      <path d="M13.6 18.6 H16.4" />
    </svg>
  );
}
