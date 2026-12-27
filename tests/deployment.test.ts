/** What is published: addresses, headers, ignored files and the example settings. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { it } from 'node:test'
import { buildReport, NO_PRIVATE_PARTS } from '@/services/journey/reports'
import { challengeContext, fullJourney } from './support/challengeData'

const root = new URL('../', import.meta.url)
const text = (path: string) => readFileSync(new URL(path, root), 'utf8')
const vercel = JSON.parse(text('vercel.json')) as { rewrites: { source: string; destination: string }[]; headers: { source: string; headers: { key: string; value: string }[] }[] }

it('pages open the app from any address; a missing file is an error, never the HTML page', () => {
  const page = new RegExp(`^${vercel.rewrites[0]!.source}$`)
  for (const p of ['/', '/learning', '/fitness', '/progress', '/settings', '/auth/login', '/auth/register', '/auth/forgot', '/auth/reset', '/auth/callback', '/welcome', '/some/nested/page']) assert.match(p, page)
  for (const p of ['/assets/index-old123.js', '/assets/anything', '/missing.png', '/favicon.ico', '/sw.js', '/icons/none.png']) assert.doesNotMatch(p, page)
})

it('security headers are set and still allow what the app uses', () => {
  const all = Object.fromEntries(vercel.headers.find((h) => h.source === '/(.*)')!.headers.map((h) => [h.key, h.value]))
  assert.equal(all['X-Content-Type-Options'], 'nosniff')
  assert.match(all['Permissions-Policy']!, /camera=\(self\)/)
  const csp = all['Content-Security-Policy']!
  assert.match(csp, /connect-src [^;]*https:\/\/\*\.supabase\.co wss:\/\/\*\.supabase\.co/, 'data, photos and Realtime')
  assert.match(csp, /img-src [^;]*blob:/, 'photos')
  assert.match(csp, /frame-ancestors 'none'/)
  assert.doesNotMatch(csp.match(/script-src[^;]*/)![0], /unsafe/)
  assert.match(vercel.headers.find((h) => h.source === '/sw.js')!.headers[0]!.value, /no-store/)
})

it('the example settings hold no values, and private files stay out of Git', { skip: existsSync(new URL('.git', root)) ? false : 'not a Git folder' }, () => {
  for (const f of ['.env.example', '.env.test.example']) assert.doesNotMatch(text(f), /^[A-Z_]+=.+$/m, `${f} must only list names`)
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' })
  const tracked = git('ls-files').split('\n')
  assert.deepEqual(tracked.filter((f) => /(^|\/)\.env/.test(f) && !f.endsWith('.example')), [])
  const priv = ['.env', '.env.local', '.env.test.local', '.vercel/project.json', 'audit52-page-01.png', 'audit52-sample.pdf', 'dist/index.html', 'supabase/.temp/x']
  assert.deepEqual(git('check-ignore', '--no-index', ...priv).trim().split('\n').sort(), [...priv].sort())
})

it('a report about an unfinished challenge names only the days it covers', () => {
  const today = '2026-11-05'
  const c = challengeContext(today, fullJourney())
  const { startDate, endDate } = c.source.challenge
  const report = buildReport(c, { kind: 'challenge', range: { from: startDate, to: endDate }, compare: 'none', include: { ...NO_PRIVATE_PARTS } } as never)
  assert.match(report.period, /5 Nov 2026 \(so far\)$/)
  assert.ok(report.notes.some((n) => n.includes('isn’t finished: it runs to')))
  const done = buildReport(challengeContext(endDate, fullJourney()), { kind: 'challenge', range: { from: startDate, to: endDate }, compare: 'none', include: { ...NO_PRIVATE_PARTS } } as never)
  assert.doesNotMatch(done.period, /so far/)
})

it('a chart can never be wider than its card, even when the phone is turned while it is made', () => {
  for (const f of ['BarChart', 'LineChart']) {
    const chart = text(`src/components/common/${f}.vue`)
    assert.match(chart, /<canvas[^>]*class="max-w-full"/, f)
    assert.match(chart, /requestAnimationFrame\(\(\) => chart\?\.resize\(\)\)/, f)
  }
})
