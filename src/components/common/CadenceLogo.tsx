import React from 'react';
import { getAppIconMeta, getStoredAppIcon } from '../../services/appIcon';
import type { AppIconId } from '../../types/domain';
import { cn } from '../../utils/cn';

interface CadenceLogoProps {
  size?: 'sm' | 'md' | 'lg';
  layout?: 'horizontal' | 'stacked';
  showWordmark?: boolean;
  subtitle?: string;
  iconVariant?: AppIconId;
  className?: string;
}

export const CadenceMark: React.FC<{
  className?: string;
  accentColor?: string;
  primaryColor?: string;
}> = ({ className, accentColor = 'var(--accent)', primaryColor = 'currentColor' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M6.5 21.5L10.1 12.5"
      stroke={primaryColor}
      strokeOpacity="0.45"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M12.6 24L19 8"
      stroke={primaryColor}
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M21.1 20.5L25.5 9.5"
      stroke={accentColor}
      strokeWidth="3.2"
      strokeLinecap="round"
    />
  </svg>
);

const SIZE_MAP = {
  sm: {
    box: 'h-8 w-8 rounded-xl',
    svg: 'h-5 w-5',
    wordmark: 'text-base',
  },
  md: {
    box: 'h-9 w-9 rounded-xl',
    svg: 'h-5 w-5',
    wordmark: 'text-base',
  },
  lg: {
    box: 'h-12 w-12 rounded-2xl shadow-sm',
    svg: 'h-7 w-7',
    wordmark: 'text-xl',
  },
} as const;

export const CadenceLogo: React.FC<CadenceLogoProps> = ({
  size = 'md',
  layout = 'horizontal',
  showWordmark = true,
  subtitle,
  iconVariant,
  className,
}) => {
  const s = SIZE_MAP[size];
  const variant = getAppIconMeta(iconVariant ?? getStoredAppIcon());
  const useCustomBg = variant.id !== 'midnight_purple';

  return (
    <div
      className={cn(
        'inline-flex items-center',
        layout === 'stacked' ? 'flex-col text-center gap-3' : 'gap-2.5',
        className
      )}
    >
      <div
        style={useCustomBg ? { backgroundColor: variant.bgHex, borderColor: variant.accentHex } : undefined}
        className={cn(
          'flex shrink-0 items-center justify-center border shadow-xs',
          !useCustomBg &&
            'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]',
          s.box
        )}
      >
        <CadenceMark
          className={s.svg}
          primaryColor={useCustomBg ? variant.barHex : 'currentColor'}
          accentColor={useCustomBg ? variant.accentHex : 'var(--accent)'}
        />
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
            <div className="mt-1 text-xs font-medium text-[var(--text-muted)]">
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
