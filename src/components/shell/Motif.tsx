import { cn } from "../ui/cn";

/** Decorative palm frond line art. Purely ornamental (aria-hidden). Colour via currentColor. */
export function PalmFrond({ className }: { className?: string }) {
  const leaves = Array.from({ length: 14 }, (_, i) => i);
  return (
    <svg viewBox="0 0 400 400" fill="none" className={cn("pointer-events-none", className)} aria-hidden>
      <path d="M40 380 C 120 300, 210 210, 360 60" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      {leaves.map((i) => {
        const t = 0.1 + i * 0.062;
        // point along the rachis (approximate the curve linearly)
        const x = 40 + (360 - 40) * t;
        const y = 380 - (380 - 60) * t - Math.sin(t * Math.PI) * 30;
        const len = 120 * (1 - t * 0.7);
        return (
          <g key={i}>
            <path
              d={`M${x} ${y} q ${-len * 0.25} ${-len * 0.55} ${-len * 0.62} ${-len * 0.78}`}
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <path
              d={`M${x} ${y} q ${len * 0.55} ${len * 0.15} ${len * 0.8} ${len * 0.5}`}
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </g>
        );
      })}
    </svg>
  );
}

/** Soft concentric rings, used behind brand panels. */
export function Rings({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" fill="none" className={cn("pointer-events-none", className)} aria-hidden>
      {[60, 100, 140, 180].map((r) => (
        <circle key={r} cx="200" cy="200" r={r} stroke="currentColor" strokeWidth="1" />
      ))}
    </svg>
  );
}
