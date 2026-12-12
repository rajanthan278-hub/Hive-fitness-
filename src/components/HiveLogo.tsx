interface HiveLogoProps {
  brandName?: string;
  size?: 'sm' | 'md';
}

export function HiveLogo({ brandName = 'HIVE FITNESS', size = 'md' }: HiveLogoProps) {
  const parts = brandName.trim().split(/\s+/);
  const firstWord = parts[0] || 'HIVE';
  const restWords = parts.slice(1).join(' ');

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={size === 'sm' ? 'w-7 h-7 shrink-0' : 'w-8 h-8 shrink-0'}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="hiveHexGrad" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF8A00" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <path
          d="M20 2.5L35 11.2V28.8L20 37.5L5 28.8V11.2L20 2.5Z"
          stroke="url(#hiveHexGrad)"
          strokeWidth="2.4"
          fill="#070C18"
        />
        <path
          d="M14 12.5V27.5M26 12.5V27.5M14 20H26"
          stroke="url(#hiveHexGrad)"
          strokeWidth="3.2"
          strokeLinecap="square"
        />
        <path d="M11 16H14M26 24H29" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="square" />
      </svg>
      <span
        className={`font-display font-bold tracking-tight leading-none text-white ${
          size === 'sm' ? 'text-xl' : 'text-2xl'
        }`}
      >
        {firstWord}{' '}
        {restWords && <span className="text-[#FF8A00]">{restWords}</span>}
      </span>
    </span>
  );
}
