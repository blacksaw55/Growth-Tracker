/** Chart.js cannot read Tailwind classes, so the palette is mirrored here. Keep in sync with `src/style.css`. */
export const chartTheme = {
  accent: '#7c84f6',
  accentMuted: 'rgba(124, 132, 246, 0.38)',
  success: '#4cc38a',
  muted: '#71717a',
  grid: '#1f1f25',
  tick: '#71717a',
  tooltipBg: '#16161a',
  tooltipBorder: '#2f2f37',
  tooltipTitle: '#ededef',
  tooltipBody: '#a1a1aa',
  fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
} as const
