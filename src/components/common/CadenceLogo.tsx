import React from 'react';
import { cn } from '../../utils/cn';

interface CadenceLogoProps {
  size?: 'sm' | 'md' | 'lg';
  layout?: 'horizontal' | 'stacked';
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}

export const CadenceMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M6.5 21.5L10.1 12.5"
      stroke="currentColor"
      strokeOpacity="0.45"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M12.6 24L19 8"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M21.1 20.5L25.5 9.5"
      stroke="var(--accent)"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
  </svg>
);

const SIZE_MAP = {
  sm: {
    box: 'h-7 w-7 rounded-lg',
    svg: 'h-4.5 w-4.5',
    wordmark: 'text-sm',
  },
  md: {
    box: 'h-8 w-8 rounded-xl',
    svg: 'h-5 w-5',
    wordmark: 'text-sm',
  },
  lg: {
    box: 'h-12 w-12 rounded-2xl shadow-sm',
    svg: 'h-7 w-7',
    wordmark: 'text-lg',
  },
} as const;

export const CadenceLogo: React.FC<CadenceLogoProps> = ({
  size = 'md',
  layout = 'horizontal',
  showWordmark = true,
  subtitle,
  className,
}) => {
  const s = SIZE_MAP[size];

  return (
    <div
      className={cn(
        'inline-flex items-center',
        layout === 'stacked' ? 'flex-col text-center gap-3' : 'gap-2.5',
        className
      )}
    >
      <div
        className={cn(
          'flex shrink-0 items-center justify-center border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]',
          s.box
        )}
      >
        <CadenceMark className={s.svg} />
      </div>

      {showWordmark && (
        <div>
          <div
            className={cn(
              'font-bold leading-none tracking-[-0.02em] text-[var(--text-primary)]',
              s.wordmark
            )}
          >
            Cadence
          </div>
          {subtitle && (
            <div className="mt-1 text-[10px] font-medium text-[var(--text-muted)]">
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
