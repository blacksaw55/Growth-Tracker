/** Shared button styles — used by <AppButton> and by RouterLinks that look like buttons. */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md'

const base =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 [&>svg]:shrink-0'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-canvas hover:bg-white',
  secondary: 'border border-line-strong bg-surface-2 text-ink hover:border-ink-faint hover:bg-surface-3',
  ghost: 'text-ink-muted hover:bg-surface-2 hover:text-ink',
  danger: 'border border-red-500/30 bg-red-500/10 text-red-300 hover:border-red-500/50 hover:bg-red-500/15',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-xs [&>svg]:size-3.5',
  md: 'h-9 px-3.5 text-sm [&>svg]:size-4',
}

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md'): string {
  return `${base} ${variants[variant]} ${sizes[size]}`
}
