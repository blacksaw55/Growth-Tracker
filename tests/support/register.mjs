// Lets `node --test` run the TypeScript sources directly (Node ≥ 22.18 strips
// types natively): resolves the `@/` alias and extension-less imports.
import { register } from 'node:module'

register('./resolve.mjs', import.meta.url)
