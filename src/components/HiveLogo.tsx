export const HIVE_LOGO_SRC = '/assets/aistudio/file_000000005b288211b5eb6064a6ce2df2_432f9646.png';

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
      <img
        src={HIVE_LOGO_SRC}
        alt={`${brandName} logo`}
        className={
          size === 'sm'
            ? 'h-9 w-13 rounded-lg object-cover border border-[#FF8A00]/45 shadow-xs shrink-0'
            : 'h-11 w-16 rounded-lg object-cover border border-[#FF8A00]/45 shadow-sm shrink-0'
        }
      />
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
