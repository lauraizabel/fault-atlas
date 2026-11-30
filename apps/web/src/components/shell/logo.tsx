/** Fault Atlas mark: a contour (atlas) cut by a fault line. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none">
      <rect x="0.5" y="0.5" width="23" height="23" rx="6" fill="var(--surface-3)" stroke="oklch(1 0 0 / 0.1)" />
      <path d="M5 15.5c2.2-3.6 4.6-5.4 7-5.4s4.8 1.8 7 5.4" stroke="var(--muted-foreground)" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M7.5 18c1.4-1.9 2.9-2.9 4.5-2.9s3.1 1 4.5 2.9" stroke="var(--subtle)" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M14.5 4.5 10.2 12l3.2.4L9.5 19.5" stroke="var(--amber)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
