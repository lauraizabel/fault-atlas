export const pct = (v: number, digits = 1) =>
  v === 0 ? "0%" : v < 0.001 ? "<0.1%" : `${(v * 100).toFixed(v >= 0.1 ? 0 : digits)}%`;

export const ms = (v: number) =>
  v >= 1000 ? `${(v / 1000).toFixed(v >= 10_000 ? 0 : 1)}s` : `${Math.round(v)}ms`;

export const rps = (v: number) => (v === 0 ? "0/s" : v < 1 ? `${v.toFixed(2)}/s` : `${v.toFixed(1)}/s`);

export const tokens = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${v}`);

export const usd = (v: number) => `$${v.toFixed(3)}`;

export const offset = (v: number) => `+${(v / 1000).toFixed(1)}s`;
