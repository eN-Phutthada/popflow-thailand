interface PopFlowLogoProps {
  className?: string;
}

export default function PopFlowLogo({
  className = 'h-8 w-8',
}: PopFlowLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient
          id="popflow-bg"
          x1="6"
          y1="4"
          x2="58"
          y2="60"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="55%" stopColor="#1e1b4b" />
          <stop offset="100%" stopColor="#4338ca" />
        </linearGradient>
        <linearGradient
          id="popflow-flow"
          x1="14"
          y1="46"
          x2="50"
          y2="18"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#f43f5e" />
        </linearGradient>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#popflow-bg)" />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="15.25"
        stroke="#ffffff"
        strokeOpacity="0.14"
        strokeWidth="1.5"
      />

      <path
        d="M12 22C24 20 38 24 52 20"
        stroke="#ffffff"
        strokeOpacity="0.09"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M12 42C26 44 38 40 52 43"
        stroke="#ffffff"
        strokeOpacity="0.09"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      <circle cx="46" cy="20" r="10.5" fill="#f43f5e" fillOpacity="0.18" />
      <circle cx="18" cy="44" r="8.5" fill="#38bdf8" fillOpacity="0.18" />

      <path
        d="M18 44C23 31 28 35 33 28C37 22.5 40 21 46 20"
        stroke="url(#popflow-flow)"
        strokeWidth="4.5"
        strokeLinecap="round"
      />

      <circle
        cx="18"
        cy="44"
        r="5"
        fill="#38bdf8"
        stroke="#ffffff"
        strokeWidth="2"
      />
      <circle
        cx="32.5"
        cy="28.5"
        r="3.5"
        fill="#a855f7"
        stroke="#ffffff"
        strokeWidth="1.5"
      />
      <circle
        cx="46"
        cy="20"
        r="6"
        fill="#f43f5e"
        stroke="#ffffff"
        strokeWidth="2.2"
      />
    </svg>
  );
}
