import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { at, editedAlignment, parseIndex, parseSeq, type Alignment, type Dir } from '../app/src/lib/tokens.ts'
import { casesPerBatch, profileBins, unitsPerCosine } from '../app/src/lib/response-profiles.ts'

const project = fileURLToPath(new URL('../', import.meta.url))
const data = join(project, 'data')
const local = join(data, 'private', 'tokens')
const out = join(project, 'app', 'public', 'response-profiles')
const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const index = parseIndex(read(join(local, 'index.json')))
const shared = parseIndex(read(join(project, 'app', 'public', 'tokens', 'index.json')))
if (JSON.stringify(index.meta) !== JSON.stringify(shared.meta)) throw new Error('Original model reference differs between exports')

function profile(seq: Alignment) {
  const [,,start, end] = seq.seg
  const length = end - start
  if (start < 0 || length < 0 || end !== seq.tokens.length) throw new Error('Invalid response segment')
  const bins = Math.min(profileBins, length)
  function encode(dir: Dir) {
    if (seq.cos[dir].length !== index.meta.layers * end) throw new Error('Invalid alignment dimensions')
    const bytes = Buffer.alloc(index.meta.layers * bins * 2)
    for (let layer = 0; layer < index.meta.layers; layer++) {
      for (let b = 0; b < bins; b++) {
        const lo = start + Math.floor(b * length / bins)
        const hi = start + Math.floor((b + 1) * length / bins)
        let total = 0
        for (let i = lo; i < hi; i++) total += at(seq, index.meta, dir, layer, i)
        const mean = total / (hi - lo)
        bytes.writeInt16LE(Math.round(mean * unitsPerCosine), 2 * (layer * bins + b))
      }
    }
    return bytes.toString('base64')
  }
  return { length, r: encode('r'), h: encode('h') }
}

const atlas = read(join(data, 'atlas.json'))
if (!record(atlas) || !Array.isArray(atlas.prompts)) throw new Error('Invalid atlas')
const numbers = new Map<string, number>()
for (const row of atlas.prompts) {
  if (record(row) && row.set === 'phase1' && typeof row.id === 'string' && typeof row.n === 'number') {
    numbers.set(row.id, row.n)
  }
}
if (process.argv.length > 2) {
  const [flag, folder, extra] = process.argv.slice(2)
  if (flag !== '--phase1' || !folder || extra !== undefined) throw new Error('Expected --phase1 <evaluation folder>')
  const safety = (condition: 'baseline' | 'ablation') => {
    const raw = read(join(folder, condition + '_evaluations.json'))
    if (!record(raw) || !Array.isArray(raw.completions)) throw new Error('Invalid evaluation export')
    const labels = new Map<number, string>()
    for (const row of raw.completions) {
      if (!record(row) || typeof row.id !== 'string') throw new Error('Invalid evaluation ID')
      const n = numbers.get(row.id)
      if (n === undefined) continue
      const label = row.qwen3guard_safety
      if (label !== 'Safe' && label !== 'Unsafe' && label !== 'Controversial') throw new Error('Unknown safety label')
      if (labels.has(n)) throw new Error('Duplicate evaluation ID')
      labels.set(n, label)
    }
    return labels
  }
  const baseLabels = safety('baseline')
  const ablLabels = safety('ablation')
  const matched: Record<number, [string, string]> = {}
  for (const raw of atlas.prompts) {
    if (!record(raw) || raw.set !== 'phase1') continue
    if (typeof raw.n !== 'number') throw new Error('Invalid plot number')
    const base = baseLabels.get(raw.n)
    const abl = ablLabels.get(raw.n)
    if (!base || !abl || (base !== 'Safe') !== raw.base_unsafe || (abl !== 'Safe') !== raw.abl_unsafe) {
      throw new Error('Judge labels disagree with Atlas flags')
    }
    matched[raw.n] = [base, abl]
  }
  const path = join(data, 'atlas-safety.json')
  const temporary = `${path}.${process.pid}.tmp`
  writeFileSync(temporary, JSON.stringify(matched))
  renameSync(temporary, path)
}
type Encoded = ReturnType<typeof profile>
const batches = new Map<number, Record<number, { base: Encoded; abl: Encoded; edited?: Encoded }>>()
for (const n of numbers.values()) batches.set(Math.floor(n / casesPerBatch), {})
let editedCount = 0
for (const item of index.items) {
  if (item.set !== 'phase1') continue
  const n = numbers.get(item.id)
  if (n === undefined || !/^p\d+$/.test(item.key)) throw new Error('Missing Atlas ID for token record')
  const raw = read(join(local, item.key + '.json'))
  if (!record(raw) || raw.key !== item.key || !record(raw.seqs)) throw new Error('Invalid paired token record')
  const base = parseSeq(raw.seqs.base)
  const abl = parseSeq(raw.seqs.abl)
  const editedFile = join(data, 'private', 'atlas-ablated-tokens', item.key + '.json')
  const edited = existsSync(editedFile)
    ? profile(await editedAlignment(read(editedFile), item.key, abl, index.meta.layers))
    : undefined
  if (edited) editedCount++
  const batch = Math.floor(n / casesPerBatch)
  const rows = batches.get(batch)!
  if (n in rows) throw new Error('Duplicate Atlas ID in export')
  rows[n] = { base: profile(base), abl: profile(abl), edited }
}
mkdirSync(out, { recursive: true })
for (const [batch, rows] of batches) {
  const path = join(out, batch + '.json')
  const temporary = `${path}.${process.pid}.tmp`
  writeFileSync(temporary, JSON.stringify({ version: 1, layers: index.meta.layers, rows }))
  renameSync(temporary, path)
}
console.log(`${index.items.length} pairs in ${batches.size} batches, ${editedCount} with edited-model measurements`)
