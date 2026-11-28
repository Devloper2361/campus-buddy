import React from 'react';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

export function BrandLogo({ variant = 'light', compact = false }: BrandLogoProps) {
  const textColor = variant === 'dark' ? 'text-white' : 'text-navy-900';

  return (
    <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
          variant === 'dark'
            ? 'bg-electric-600 text-white'
            : 'bg-navy-900 text-white'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path
            d="M12 3L2.5 8L12 13L21.5 8L12 3Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M6 10.5V16.2C6 17.6 8.7 19.5 12 19.5C15.3 19.5 18 17.6 18 16.2V10.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M21 9.5V15.5"
            stroke="#60A5FA"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      </div>
      {!compact && (
        <span className={`font-display text-lg font-bold tracking-tight ${textColor}`}>
          Campus Buddy
        </span>
      )}
    </div>
  );
}
