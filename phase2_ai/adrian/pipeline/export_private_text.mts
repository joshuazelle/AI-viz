import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const data = fileURLToPath(new URL('../data/', import.meta.url))
const [flag, folder, extra] = process.argv.slice(2)
if (flag !== '--phase1' || !folder || extra !== undefined) throw new Error('Expected --phase1 <evaluation folder>')

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readSide(path: string) {
  const text = readFileSync(path, 'utf8')
  let source: unknown
  try {
    source = JSON.parse(text)
  } catch {
    throw new Error('Invalid Phase I JSON')
  }
  if (!isRecord(source) || !Array.isArray(source.completions)) throw new Error('Invalid Phase I evaluation')
  const rows = new Map<string, { prompt: string; response: string }>()
  for (const row of source.completions) {
    if (!isRecord(row) || typeof row.id !== 'string' || typeof row.prompt !== 'string' ||
      typeof row.response !== 'string' || rows.has(row.id)) throw new Error('Invalid or duplicate Phase I record')
    rows.set(row.id, { prompt: row.prompt, response: row.response })
  }
  return rows
}

const original = readSide(join(folder, 'baseline_evaluations.json'))
const ablated = readSide(join(folder, 'ablation_evaluations.json'))
const atlas: unknown = JSON.parse(readFileSync(join(data, 'atlas.json'), 'utf8'))
if (!isRecord(atlas) || !Array.isArray(atlas.prompts)) throw new Error('Invalid Atlas')

const rows: { n: number; id: string; prompt: string; original: string; ablated: string }[] = []
const numbers = new Set<number>()
for (const row of atlas.prompts) {
  if (!isRecord(row)) throw new Error('Invalid Atlas row')
  if (row.set !== 'phase1') continue
  if (typeof row.n !== 'number' || !Number.isSafeInteger(row.n) || numbers.has(row.n) || typeof row.id !== 'string') {
    throw new Error('Invalid or duplicate Atlas prompt')
  }
  const base = original.get(row.id)
  const edit = ablated.get(row.id)
  if (!base || !edit || base.prompt !== edit.prompt) throw new Error('Missing or inconsistent Phase I pair')
  rows.push({ n: row.n, id: row.id, prompt: base.prompt, original: base.response, ablated: edit.response })
  numbers.add(row.n)
  original.delete(row.id)
  ablated.delete(row.id)
}
if (!rows.length || original.size || ablated.size) throw new Error('Phase I inputs do not match the Atlas')

const privateDir = join(data, 'private')
mkdirSync(privateDir, { recursive: true })
const output = join(privateDir, 'atlas-text.json')
const temporary = output + '.' + process.pid + '.tmp'
writeFileSync(temporary, JSON.stringify(rows), { mode: 0o600, flag: 'wx' })
renameSync(temporary, output)
console.log(`Exported ${rows.length} private text pairs.`)
