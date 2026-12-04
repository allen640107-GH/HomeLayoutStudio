export function StudioLogo({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="築室繪境 AtelierPlan Logo"
    >
      <defs>
        <linearGradient id="apBg" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#352E28" />
          <stop offset="100%" stopColor="#1E1915" />
        </linearGradient>
        <linearGradient id="apGold" x1="8" y1="8" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F1DCC0" />
          <stop offset="100%" stopColor="#C89F6E" />
        </linearGradient>
      </defs>
      {/* Rounded Architectural Monolith Badge */}
      <rect x="1" y="1" width="38" height="38" rx="11" fill="url(#apBg)" stroke="#4C4238" strokeWidth="1" />
      {/* Floorplan Outer Walls with Door Opening on Bottom-Right */}
      <path
        d="M11 29V11H29V21"
        stroke="url(#apGold)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 29H20"
        stroke="url(#apGold)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Interior Partition & Isometric Accent */}
      <path
        d="M11 19.5H20V11"
        stroke="#F6F0E6"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.85"
      />
      {/* Architectural Door Swing Quarter Arc */}
      <path
        d="M29 21V29"
        stroke="#DFC39D"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M20 29A9 9 0 0 1 29 20"
        stroke="#DFC39D"
        strokeWidth="1.2"
        strokeDasharray="2.2 2"
        opacity="0.9"
      />
      {/* Warm Golden Accent Dot (Center Focus) */}
      <circle cx="15.5" cy="15.2" r="1.6" fill="#DFC39D" />
    </svg>
  );
}
