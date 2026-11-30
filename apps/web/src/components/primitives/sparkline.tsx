import { cn } from "@/lib/utils";

/** Minimal SVG sparkline; area fill fades to transparent. */
export function Sparkline({
  data,
  className,
  stroke = "var(--muted-foreground)",
  height = 28,
  width = 96,
  fill = true,
  highlightFrom,
}: {
  data: number[];
  className?: string;
  stroke?: string;
  height?: number;
  width?: number;
  fill?: boolean;
  /** Index from which the line is drawn in `stroke`; earlier points are muted. */
  highlightFrom?: number;
}) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pad = 2;
  const pts = data.map((v, i) => [
    (i / (data.length - 1)) * width,
    pad + (1 - (v - min) / span) * (height - pad * 2),
  ]);
  const line = (p: number[][]) => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const id = `sl-${Math.abs(data.reduce((a, b) => a * 31 + b * 1000, 7) | 0)}`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className={cn("overflow-visible", className)} aria-hidden>
      {fill && (
        <>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line(pts)}L${width},${height}L0,${height}Z`} fill={`url(#${id})`} />
        </>
      )}
      {highlightFrom != null ? (
        <>
          <path d={line(pts.slice(0, highlightFrom + 1))} fill="none" stroke="var(--subtle)" strokeWidth={1.25} />
          <path d={line(pts.slice(highlightFrom))} fill="none" stroke={stroke} strokeWidth={1.5} />
        </>
      ) : (
        <path d={line(pts)} fill="none" stroke={stroke} strokeWidth={1.5} />
      )}
    </svg>
  );
}
