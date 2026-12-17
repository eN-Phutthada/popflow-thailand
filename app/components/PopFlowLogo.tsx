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
      <rect x="4" y="4" width="56" height="56" rx="14" fill="#0F172A" />
      <path
        d="M22 47V19H35.5C42.5 19 46.5 23 46.5 28.5C46.5 34 42.5 38 35.5 38H22"
        stroke="#FFFFFF"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="35" cy="28.5" r="4" fill="#38BDF8" />
      <path
        d="M33 46H45"
        stroke="#38BDF8"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
