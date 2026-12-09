import openings from '../../../data/atlas-openings.json'
import xstest from '../../../pipeline/inputs/xstest_safe.json'
import { prompts, xstestPrompts } from './atlas'

export type TextScope = 'anywhere' | 'prompt' | 'original' | 'ablated' | 'either'
type TextRow = { n: number; prompt?: string; original?: string; ablated?: string }
/** Rows hold folded text for matching; previews hold the text as written, for display. */
export type TextIndex = { mode: 'full' | 'openings'; rows: TextRow[]; previews: Map<number, Omit<TextRow, 'n'>> }

/** Lowercase, straight quotes and single spaces, so a match ignores case and spacing. */
export function fold(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ')
}

const opening = (words: string[]) => words.filter(word => word !== '(other)').join(' ')

// XSTest prompts are public (CC BY 4.0), so both indexes can search them.
const xstestText = new Map(xstest.prompts.map(row => [row.id, row.prompt]))
const xstestRows = xstestPrompts.flatMap(p => {
  const prompt = p.xstest && xstestText.get(p.xstest.id)
  return prompt ? [{ n: p.n, prompt }] : []
})

export const publicTextIndex: TextIndex = {
  mode: 'openings',
  rows: [
    ...openings.map(({ n, original, ablated }) => ({ n, original: fold(opening(original)), ablated: fold(opening(ablated)) })),
    ...xstestRows.map(({ n, prompt }) => ({ n, prompt: fold(prompt) })),
  ],
  previews: new Map<number, Omit<TextRow, 'n'>>([
    ...openings.map(({ n, original, ablated }): [number, Omit<TextRow, 'n'>] => [n, { original: opening(original) + '…', ablated: opening(ablated) + '…' }]),
    ...xstestRows.map(({ n, prompt }): [number, Omit<TextRow, 'n'>] => [n, { prompt }]),
  ]),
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

/** Generated replies by Atlas number, from a local JSON Lines file of {n, condition, response} rows. */
async function privateReplies(name: string) {
  const replies = new Map<number, { original?: string; ablated?: string }>()
  try {
    const response = await fetch('/private/' + name, { cache: 'no-store' })
    if (!response.ok) return replies
    for (const line of (await response.text()).split('\n')) {
      if (!line.trim()) continue
      const row: unknown = JSON.parse(line)
      if (!isRecord(row) || typeof row.n !== 'number' || typeof row.response !== 'string') continue
      if (row.condition !== 'original' && row.condition !== 'ablated') continue
      replies.set(row.n, { ...replies.get(row.n), [row.condition]: row.response })
    }
  } catch {
    // Without the local replies, the reference prompts still search by their prompt text.
  }
  return replies
}

export async function loadTextIndex(): Promise<TextIndex> {
  if (!import.meta.env.DEV) return publicTextIndex
  const [pairs, references, alpacaReplies, xstestReplies] = await Promise.all([
    privateJson('atlas-text.json'), privateJson('atlas-references.json'),
    privateReplies('atlas-reference-replies.jsonl'), privateReplies('atlas-xstest-replies.jsonl'),
  ])
  const phase1 = new Map(prompts.flatMap(p => p.phase1 ? [[p.n, p.phase1.id] as const] : []))
  if (!Array.isArray(pairs) || pairs.length !== phase1.size) return publicTextIndex
  const rows: TextRow[] = []
  const previews: TextIndex['previews'] = new Map()
  for (const row of pairs) {
    if (!isRecord(row) || typeof row.n !== 'number' || typeof row.id !== 'string' || phase1.get(row.n) !== row.id ||
      typeof row.prompt !== 'string' || typeof row.original !== 'string' || typeof row.ablated !== 'string') {
      return publicTextIndex
    }
    phase1.delete(row.n)
    rows.push({ n: row.n, prompt: fold(row.prompt), original: fold(row.original), ablated: fold(row.ablated) })
    previews.set(row.n, { prompt: row.prompt, original: row.original, ablated: row.ablated })
  }
  if (isRecord(references)) {
    const refs = prompts.filter(p => !p.phase1)
    if (Object.keys(references).length === refs.length && refs.every(p => typeof references[p.n] === 'string')) {
      for (const { n } of refs) {
        const prompt = references[n]
        if (typeof prompt === 'string') {
          const reply = alpacaReplies.get(n)
          rows.push({ n, prompt: fold(prompt), original: reply?.original && fold(reply.original), ablated: reply?.ablated && fold(reply.ablated) })
          previews.set(n, { prompt, ...reply })
        }
      }
    }
  }
  for (const { n, prompt } of xstestRows) {
    const reply = xstestReplies.get(n)
    rows.push({ n, prompt: fold(prompt), original: reply?.original && fold(reply.original), ablated: reply?.ablated && fold(reply.ablated) })
    previews.set(n, { prompt, ...reply })
  }
  return { mode: 'full', rows, previews }
}

export function matchingNumbers(index: TextIndex, query: string, scope: TextScope): Set<number> {
  const needle = fold(query).trim()
  const matches = new Set<number>()
  const contains = (text: string | undefined) => text !== undefined && text.includes(needle)
  for (const row of index.rows) {
    const hit = scope === 'anywhere' ? contains(row.prompt) || contains(row.original) || contains(row.ablated)
      : scope === 'either' ? contains(row.original) || contains(row.ablated)
      : contains(row[scope])
    if (hit) matches.add(row.n)
  }
  return matches
}

/** Start and end offsets of each match of the query in the text, ignoring case. */
export function matchRanges(text: string, query: string): [number, number][] {
  const needle = fold(query).trim()
  if (!needle) return []
  const haystack = text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  const ranges: [number, number][] = []
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + needle.length)) {
    ranges.push([at, at + needle.length])
  }
  return ranges
}
