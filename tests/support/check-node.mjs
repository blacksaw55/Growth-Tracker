// Fails early with a clear message on Node versions that can't run the
// TypeScript tests directly (type stripping needs Node 22.6+; Vite 8 needs 22.12+).
const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 12)) {
  console.error(`My Growth Tracker needs Node.js 22.12 or newer (found ${process.version}). See README › Getting started.`)
  process.exit(1)
}
