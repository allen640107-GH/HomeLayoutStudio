interface Props {
  className?: string;
  animated?: boolean;
  sheen?: boolean;
}

export function StudioLogo({
  className = 'w-9 h-9',
  animated = false,
  sheen = false,
}: Props) {
  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-[11px] overflow-hidden ${
        sheen ? 'pf-logo-sheen' : ''
      } ${className}`}
    >
      <svg
        viewBox="0 0 44 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
        aria-label="PlanFlow Studio Logo"
      >
        <defs>
          <linearGradient id="pfBg" x1="0" y1="0" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#342D27" />
            <stop offset="100%" stopColor="#1B1612" />
          </linearGradient>
          <linearGradient id="pfGold" x1="8" y1="8" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F5E2C8" />
            <stop offset="55%" stopColor="#DFC096" />
            <stop offset="100%" stopColor="#B88E5C" />
          </linearGradient>
        </defs>

        <rect
          x="1"
          y="1"
          width="42"
          height="42"
          rx="12"
          fill="url(#pfBg)"
          stroke="#4E4339"
          strokeWidth="1.1"
        />

        <path
          d="M12 32V12H32V22"
          stroke="url(#pfGold)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={animated ? 'pf-draw-main' : undefined}
        />
        <path
          d="M12 32H21.5"
          stroke="url(#pfGold)"
          strokeWidth="2.4"
          strokeLinecap="round"
          className={animated ? 'pf-draw-main' : undefined}
        />
        <path
          d="M12 21.5H22V12"
          stroke="#F7F2EA"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.9"
          className={animated ? 'pf-draw-sub' : undefined}
        />
        <path
          d="M32 22V32"
          stroke="#DFC096"
          strokeWidth="1.7"
          strokeLinecap="round"
          className={animated ? 'pf-draw-sub' : undefined}
        />
        <path
          d="M21.5 32A10.5 10.5 0 0 1 32 21.5"
          stroke="#DFC096"
          strokeWidth="1.35"
          strokeDasharray="2.4 2.2"
          opacity="0.92"
        />
        <circle cx="17" cy="16.8" r="1.8" fill="#E6C9A2" />
      </svg>
    </div>
  );
}
