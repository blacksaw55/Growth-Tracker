import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const SRC = new URL('../../src/', import.meta.url)

export async function resolve(specifier, context, next) {
  let spec = specifier
  if (spec.startsWith('@/')) spec = new URL(spec.slice(2), SRC).href
  const isPath = spec.startsWith('.') || spec.startsWith('file:')
  if (isPath && !/\.(m|c)?(j|t)s$/.test(spec)) {
    const base = new URL(spec, context.parentURL)
    for (const ext of ['.ts', '/index.ts']) {
      const candidate = new URL(base.href + ext)
      if (existsSync(fileURLToPath(candidate))) return next(candidate.href, context)
    }
  }
  return next(spec, context)
}
