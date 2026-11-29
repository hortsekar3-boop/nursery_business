interface BrandLogoProps {
  size?: number;
  variant?: 'forest' | 'light';
}

export function BrandLogo({ size = 36, variant = 'forest' }: BrandLogoProps) {
  const bg = variant === 'forest' ? '#1B4332' : '#FFFFFF';
  const leafPrimary = variant === 'forest' ? '#D8F3DC' : '#1B4332';
  const leafSecondary = variant === 'forest' ? '#74C69D' : '#2D6A4F';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="40" height="40" rx="11" fill={bg} />
      <path
        d="M20 31V18.5"
        stroke={leafPrimary}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M20 22C20 15.2 25.4 10 31.5 10C31.5 16.5 26.8 22 20 22Z"
        fill={leafPrimary}
      />
      <path
        d="M20 25C20 19.2 15.2 14.5 9.5 14.5C9.5 20.4 13.8 25 20 25Z"
        fill={leafSecondary}
      />
      <path
        d="M14.5 31H25.5"
        stroke={leafSecondary}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
