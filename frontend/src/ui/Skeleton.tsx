/** Grey block shown while data loads. Pulses only if motion is allowed. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`rounded-control bg-line motion-safe:animate-pulse ${className}`} />;
}
