export interface BarSeries {
  label: string
  data: (number | null)[]
  /** One colour for the series, or one per bar. */
  color: string | string[]
  hoverColor?: string
}

export interface LineSeries {
  label: string
  data: (number | null)[]
  color: string
  dashed?: boolean
  /** Show points (default) or a plain line. */
  points?: boolean
}
