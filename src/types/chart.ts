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
  /** Holds each value until the next one, and leaves a gap where it is unknown (e.g. a target over time). */
  stepped?: boolean
}
