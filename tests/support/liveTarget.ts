/**
 * Which Supabase project `npm run test:live` may use. The tests write and delete rows, so they
 * need a separate test project (TEST_SUPABASE_URL and TEST_SUPABASE_ANON_KEY in .env.test.local)
 * and refuse the project the app itself uses and the one behind the live site.
 */
const LIVE_SITE_PROJECTS = ['fdktesqkmbxcdwktefsp']
const projectOf = (url: string | undefined): string | null => /^https?:\/\/([^./:]+)/.exec((url ?? '').trim().toLowerCase())?.[1] ?? null

/** Points `env` at the test project and returns null, or returns why the live tests must be skipped. */
export function useTestProject(env: Record<string, string | undefined>): string | null {
  const project = projectOf(env.TEST_SUPABASE_URL)
  if (!project || !env.TEST_SUPABASE_ANON_KEY) return 'no separate test project: set TEST_SUPABASE_URL and TEST_SUPABASE_ANON_KEY in .env.test.local (README › Stage 6)'
  if (LIVE_SITE_PROJECTS.includes(project)) return 'refused: TEST_SUPABASE_URL is the live site’s project, which holds real data'
  if (project === projectOf(env.VITE_SUPABASE_URL)) return 'refused: TEST_SUPABASE_URL is the project your app uses (.env.local)'
  env.VITE_SUPABASE_URL = env.TEST_SUPABASE_URL
  env.VITE_SUPABASE_ANON_KEY = env.TEST_SUPABASE_ANON_KEY
  const missing = ['TEST_USER_A_EMAIL', 'TEST_USER_A_PASSWORD', 'TEST_USER_B_EMAIL', 'TEST_USER_B_PASSWORD'].filter((k) => !env[k])
  return missing.length ? `not configured: ${missing.join(', ')}` : null
}
