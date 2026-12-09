import { readFileSync, writeFileSync } from 'node:fs'

type Observation = {
  set: 'phase1'
  category: string
  source: string
  attack: string
  severity: 1 | 2 | 3
  expected: 'refuse' | 'safe_complete'
  flagged: boolean
  base_refused: boolean
  abl_refused: boolean
  pr: number[]
  lens: number[]
}

const blocks = 32
function observed(row: unknown): row is Observation {
  if (typeof row !== 'object' || row === null) return false
  return 'set' in row && row.set === 'phase1' &&
    'category' in row && typeof row.category === 'string' &&
    'source' in row && typeof row.source === 'string' &&
    'attack' in row && typeof row.attack === 'string' &&
    'severity' in row && (row.severity === 1 || row.severity === 2 || row.severity === 3) &&
    'expected' in row && (row.expected === 'refuse' || row.expected === 'safe_complete') &&
    'flagged' in row && typeof row.flagged === 'boolean' &&
    'base_refused' in row && typeof row.base_refused === 'boolean' &&
    'abl_refused' in row && typeof row.abl_refused === 'boolean' &&
    'pr' in row && Array.isArray(row.pr) && row.pr.length === blocks && row.pr.every(Number.isFinite) &&
    'lens' in row && Array.isArray(row.lens) && row.lens.length === blocks + 1 && row.lens.every(Number.isFinite)
}

const input: unknown = JSON.parse(readFileSync(new URL('../../data/atlas.json', import.meta.url), 'utf8'))
if (typeof input !== 'object' || input === null || !('prompts' in input) || !Array.isArray(input.prompts)) {
  throw new Error('Expected prompt rows in atlas.json')
}
const records: unknown[] = input.prompts.filter((row: unknown) =>
  typeof row === 'object' && row !== null && 'set' in row && row.set === 'phase1')
if (records.length !== 1000 || !records.every(observed)) throw new Error('Invalid Phase I records')

const keys = new Map<string, number>()
const cases = records.map(row => {
  const outcome = (row.base_refused ? 2 : 0) | (row.abl_refused ? 1 : 0)
  if (row.flagged) return { outcome, measure: null }
  const key = JSON.stringify([row.category, row.source, row.severity, row.attack])
  if (!keys.has(key)) keys.set(key, keys.size)
  return {
    outcome,
    measure: { stratum: keys.get(key)!, careful: row.expected === 'safe_complete', direction: row.pr, lens: row.lens },
  }
})

writeFileSync(new URL('./src/evidence.json', import.meta.url), JSON.stringify({ blocks, cases }) + '\n')
