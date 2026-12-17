// Lists t('...') text in src/ that has no Khmer in src/i18n/km/.
// Usage: npm run i18n:check
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('../src/', import.meta.url).pathname

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : []
  })
}

const kmKeys = new Set()
let problems = 0
for (const f of files(join(root, 'i18n/km'))) {
  for (const m of readFileSync(f, 'utf8').matchAll(/^\s*(['"])((?:\\.|(?!\1).)*)\1\s*:/gm)) {
    const key = m[2].replace(/\\(.)/g, '$1')
    if (kmKeys.has(key)) {
      problems++
      console.log(`${f.slice(root.length)}: "${key}" is already in another file (one Khmer text per English text)`)
    }
    kmKeys.add(key)
  }
}

let missing = 0
for (const f of files(root)) {
  if (f.includes('/i18n/')) continue
  const src = readFileSync(f, 'utf8')
  for (const m of src.matchAll(/\b(?:t|translate)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) {
    const key = m[2].replace(/\\(.)/g, '$1')
    if (!kmKeys.has(key)) {
      missing++
      console.log(`${f.slice(root.length)}: ${key}`)
    }
  }
}
console.log(missing ? `\n${missing} text(s) without Khmer` : 'All text has Khmer.')
process.exitCode = missing || problems ? 1 : 0
