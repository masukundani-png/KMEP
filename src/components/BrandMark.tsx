import React from 'react';

export function BrandMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 2L20.66 7V17L12 22L3.34 17V7L12 2Z"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M12 7L16.33 9.5V14.5L12 17L7.67 14.5V9.5L12 7Z"
        className="text-sky-500 dark:text-sky-400"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M12 2V7M20.66 7L16.33 9.5M20.66 17L16.33 14.5M12 22V17M3.34 17L7.67 14.5M3.34 7L7.67 9.5"
        stroke="currentColor"
        strokeWidth="1.25"
        opacity="0.45"
      />
    </svg>
  );
}

export function CornerReticles() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t border-l border-sky-500/60 dark:border-sky-400/60"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t border-r border-sky-500/60 dark:border-sky-400/60"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 w-2.5 h-2.5 border-b border-l border-sky-500/60 dark:border-sky-400/60"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 w-2.5 h-2.5 border-b border-r border-sky-500/60 dark:border-sky-400/60"
      />
    </>
  );
}
