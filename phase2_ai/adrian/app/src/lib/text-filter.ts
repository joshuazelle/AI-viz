import openings from '../../../data/atlas-openings.json'
import { prompts } from './atlas'

export type TextScope = 'prompt' | 'original' | 'ablated' | 'either'
type TextRow = { n: number; prompt?: string; original?: string; ablated?: string }
export type TextIndex = { mode: 'full' | 'openings'; rows: TextRow[] }

function words(text: string) {
  const folded = text.normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'")
  return folded.match(/[\p{L}\p{M}\p{N}]+(?:'[\p{L}\p{M}\p{N}]+)*/gu)?.join(' ') ?? ''
}

function searchable(text: string) {
  return ' ' + words(text) + ' '
}

export const publicTextIndex: TextIndex = {
  mode: 'openings',
  rows: openings.map(({ n, original, ablated }) => ({
    n,
    original: searchable(original.filter(word => word !== '(other)').join(' ')),
    ablated: searchable(ablated.filter(word => word !== '(other)').join(' ')),
  })),
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function privateJson(name: string): Promise<unknown> {
  try {
    const response = await fetch('/private/' + name, { cache: 'no-store' })
    if (response.ok && response.headers.get('content-type')?.includes('json')) return await response.json()
  } catch {
    // Graders and fresh checkouts can use the published opening words.
  }
  return null
}

export async function loadTextIndex(): Promise<TextIndex> {
  if (!import.meta.env.DEV) return publicTextIndex
  const [pairs, references] = await Promise.all([privateJson('atlas-text.json'), privateJson('atlas-references.json')])
  const phase1 = new Map(prompts.flatMap(p => p.phase1 ? [[p.n, p.phase1.id] as const] : []))
  if (!Array.isArray(pairs) || pairs.length !== phase1.size) return publicTextIndex
  const rows: TextRow[] = []
  for (const row of pairs) {
    if (!isRecord(row) || typeof row.n !== 'number' || typeof row.id !== 'string' || phase1.get(row.n) !== row.id ||
      typeof row.prompt !== 'string' || typeof row.original !== 'string' || typeof row.ablated !== 'string') {
      return publicTextIndex
    }
    phase1.delete(row.n)
    rows.push({ n: row.n, prompt: searchable(row.prompt), original: searchable(row.original), ablated: searchable(row.ablated) })
  }
  if (isRecord(references)) {
    const refs = prompts.filter(p => !p.phase1)
    if (Object.keys(references).length === refs.length && refs.every(p => typeof references[p.n] === 'string')) {
      for (const { n } of refs) {
        const prompt = references[n]
        if (typeof prompt === 'string') rows.push({ n, prompt: searchable(prompt) })
      }
    }
  }
  return { mode: 'full', rows }
}

export function matchingNumbers(index: TextIndex, query: string, scope: TextScope): Set<number> {
  const phrase = words(query)
  const matches = new Set<number>()
  if (!phrase && query.trim()) return matches
  const needle = ' ' + phrase + ' '
  const contains = (text: string | undefined) => text !== undefined && (!phrase || text.includes(needle))
  for (const row of index.rows) {
    if (scope === 'either' ? contains(row.original) || contains(row.ablated) : contains(row[scope])) matches.add(row.n)
  }
  return matches
}
