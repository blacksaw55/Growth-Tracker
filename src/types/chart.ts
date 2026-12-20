export interface BarSeries {
  label: string
  data: (number | null)[]
  /** One colour for the series, or one per bar. */
  color: string | string[]
  hoverColor?: string
}
