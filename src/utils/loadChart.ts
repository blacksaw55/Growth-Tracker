/**
 * Loads Chart.js on first use (its own chunk, ~200 KB) and registers only the
 * parts the app uses. The dashboard and pages render immediately; charts
 * appear as soon as this resolves. Loaded once, then cached.
 */
import type { Chart as ChartClass } from 'chart.js'
import { chartTheme } from './chartTheme'

let loading: Promise<typeof ChartClass> | null = null

export function loadChart(): Promise<typeof ChartClass> {
  loading ??= import('chart.js').then((m) => {
    m.Chart.register(
      m.BarController,
      m.BarElement,
      m.LineController,
      m.LineElement,
      m.PointElement,
      m.CategoryScale,
      m.LinearScale,
      m.Tooltip,
      m.Filler,
    )
    m.Chart.defaults.font.family = chartTheme.fontFamily
    return m.Chart
  })
  return loading
}
