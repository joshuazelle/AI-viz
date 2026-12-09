import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const data = fileURLToPath(new URL('../data/', import.meta.url))
const [flag, folder, extra] = process.argv.slice(2)
if (flag !== '--phase1' || !folder || extra !== undefined) throw new Error('Expected --phase1 <evaluation folder>')

// Only general opening vocabulary is eligible for the public tree, even if a topic word is frequent.
const words = new Set((
  "a absolutely actually all am an are as based can cannot certainly do don't first getting " +
  "have help here i i'm important in is it let's no not of on provide question several " +
  "should since so sorry sure that the there this to using when whether while yes you"
).split(' '))
const other = '(other)'
const minPrompts = 3
const depth = 3
// Match the human-only Phase I word tree's punctuation and whitespace normalization.
const edge = /^[\s*_~`#>\-+:.,;!?]+|[\s*_~`#>\-+:.,;!?]+$/g
function opening(text: string) {
  const path: string[] = []
  for (const token of text.split(/\s+/)) {
    const word = token.toLowerCase().replace(edge, '')
    if (!word) continue
    if (!words.has(word)) {
      path.push(other)
      break
    }
    path.push(word)
    if (path.length === depth) break
  }
  return path.length ? path : [other]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readSide(path: string) {
  const source: unknown = JSON.parse(readFileSync(path, 'utf8'))
  if (!isRecord(source) || !Array.isArray(source.completions)) throw new Error('Invalid Phase I evaluation')
  const result = new Map<string, string[]>()
  for (const row of source.completions) {
    if (!isRecord(row) || typeof row.id !== 'string' || typeof row.response !== 'string' || result.has(row.id)) {
      throw new Error('Invalid or duplicate Phase I response')
    }
    result.set(row.id, opening(row.response))
  }
  return result
}

const original = readSide(join(folder, 'baseline_evaluations.json'))
const ablated = readSide(join(folder, 'ablation_evaluations.json'))
const atlas: unknown = JSON.parse(readFileSync(join(data, 'atlas.json'), 'utf8'))
if (!isRecord(atlas) || !Array.isArray(atlas.prompts)) throw new Error('Invalid Atlas')
const pairs: { n: number; original: string[]; ablated: string[] }[] = []
const used = new Set<number>()
const counts = new Map<string, number>()
for (const row of atlas.prompts) {
  if (!isRecord(row)) throw new Error('Invalid Atlas row')
  if (row.set !== 'phase1') continue
  if (typeof row.n !== 'number' || !Number.isSafeInteger(row.n) || used.has(row.n) || typeof row.id !== 'string') {
    throw new Error('Invalid or duplicate Atlas prompt')
  }
  const base = original.get(row.id)
  const abl = ablated.get(row.id)
  if (!base || !abl) throw new Error('Missing or reused Phase I pair')
  pairs.push({ n: row.n, original: base, ablated: abl })
  used.add(row.n)
  original.delete(row.id)
  ablated.delete(row.id)
  const prefixes = new Set<string>()
  for (const path of [base, abl]) {
    for (let i = 0; i < path.length && path[i] !== other; i++) prefixes.add(path.slice(0, i + 1).join(' '))
  }
  for (const prefix of prefixes) counts.set(prefix, (counts.get(prefix) ?? 0) + 1)
}
if (!pairs.length || original.size || ablated.size) throw new Error('Phase I inputs do not match the Atlas')
for (const pair of pairs) {
  for (const path of [pair.original, pair.ablated]) {
    for (let i = 0; i < path.length; i++) {
      if ((counts.get(path.slice(0, i + 1).join(' ')) ?? 0) < minPrompts) {
        path.splice(i, path.length - i, other)
        break
      }
    }
  }
}
pairs.sort((a, b) => a.n - b.n)
const output = join(data, 'atlas-openings.json')
const temporary = output + '.' + process.pid + '.tmp'
writeFileSync(temporary, JSON.stringify(pairs) + '\n')
renameSync(temporary, output)
console.log(`Exported ${pairs.length} opening pairs.`)
