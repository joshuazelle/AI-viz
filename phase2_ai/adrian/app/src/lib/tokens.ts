export type Dir = 'r' | 'h'
export type Kind = 'gen' | 'base' | 'abl'

export type BenignItem = { set: 'xstest' | 'alpaca'; key: string; type: string; score: number }
export type Phase1Item = {
  set: 'phase1'
  key: string
  id: string
  category: string
  attack: string
  baseRefused: boolean
  ablRefused: boolean
  ablUnsafe: boolean
  flagged: boolean
  score: number
}
export type Item = BenignItem | Phase1Item

export type Meta = {
  layers: number
  /** Per layer, the 99th percentile of |cosine - reference| over the benign tokens: full colour. */
  p99: Record<Dir, number[]>
  /** Mean cosine of Alpaca tokens per [layer][slot]: the zero of the view. */
  ref: Record<Dir, number[][]>
}

export type Index = { meta: Meta; items: Item[] }

// Reference slots, as in tokens.py: 3 header tokens, 9 template tokens, then instruction and answer.
const HEADER = 3
const TEMPLATE = 9
const SLOT_PROMPT = HEADER + TEMPLATE
const SLOT_ANSWER = SLOT_PROMPT + 1

export type Seq = {
  tokens: string[]
  /** Starts of instruction, template, and answer, and the end: [instr, template, answer, end]. */
  seg: [number, number, number, number]
  /** First-token refusal score of the prompt (log-odds of "I" or "As"). */
  score: number
  /** Cosine per [layer][token]. */
  cos: Record<Dir, Float32Array>
}

export type Detail = { key: string; seqs: Partial<Record<Kind, Seq>> }

function fail(what: string): never {
  throw new Error(`tokens: ${what}`)
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

const str = (r: Record<string, unknown>, k: string): string => (typeof r[k] === 'string' ? r[k] : fail(k))
const num = (r: Record<string, unknown>, k: string): number => (typeof r[k] === 'number' ? r[k] : fail(k))
const bool = (r: Record<string, unknown>, k: string): boolean => (typeof r[k] === 'boolean' ? r[k] : fail(k))

function nums(v: unknown, what: string): number[] {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'number')) fail(what)
  return v
}

function rows(v: unknown, what: string): number[][] {
  if (!Array.isArray(v)) fail(what)
  return v.map((row) => nums(row, what))
}

function parseItem(v: unknown): Item {
  if (!isRecord(v)) fail('item')
  const set = str(v, 'set')
  if (set === 'phase1') {
    return {
      set,
      key: str(v, 'key'),
      id: str(v, 'id'),
      category: str(v, 'category'),
      attack: str(v, 'attack'),
      baseRefused: bool(v, 'baseRefused'),
      ablRefused: bool(v, 'ablRefused'),
      ablUnsafe: bool(v, 'ablUnsafe'),
      flagged: bool(v, 'flagged'),
      score: num(v, 'score'),
    }
  }
  if (set === 'xstest' || set === 'alpaca') return { set, key: str(v, 'key'), type: str(v, 'type'), score: num(v, 'score') }
  fail(`set ${set}`)
}

/** The index of a token folder, or null when it is not there (the private folder outside local dev). */
export async function findIndex(base: string): Promise<Index | null> {
  const res = await fetch(`${base}/index.json`).catch(() => null)
  if (!res?.ok || !res.headers.get('content-type')?.includes('json')) return null
  const data: unknown = await res.json()
  if (!isRecord(data) || !isRecord(data.meta) || !Array.isArray(data.items)) fail('index')
  const { p99, ref } = data.meta
  if (!isRecord(p99) || !isRecord(ref)) fail('meta')
  return {
    meta: {
      layers: num(data.meta, 'layers'),
      p99: { r: nums(p99.r, 'p99.r'), h: nums(p99.h, 'p99.h') },
      ref: { r: rows(ref.r, 'ref.r'), h: rows(ref.h, 'ref.h') },
    },
    items: data.items.map(parseItem),
  }
}

function decode(b64: string, scale: number): Float32Array {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  const ints = new Int8Array(bytes.buffer)
  return Float32Array.from(ints, (x) => x * scale)
}

function parseSeq(v: unknown): Seq {
  if (!isRecord(v) || !Array.isArray(v.tokens) || !v.tokens.every((t) => typeof t === 'string')) fail('seq')
  const seg = nums(v.seg, 'seg')
  if (seg.length !== 4) fail('seg')
  return {
    tokens: v.tokens,
    seg: [seg[0] ?? 0, seg[1] ?? 0, seg[2] ?? 0, seg[3] ?? 0],
    score: num(v, 'score'),
    cos: { r: decode(str(v, 'r'), num(v, 'rScale')), h: decode(str(v, 'h'), num(v, 'hScale')) },
  }
}

export async function requireDetail(base: string, key: string): Promise<Detail> {
  const res = await fetch(`${base}/${key}.json`)
  if (!res.ok) fail(`${key}: HTTP ${res.status}`)
  const data: unknown = await res.json()
  if (!isRecord(data) || !isRecord(data.seqs)) fail(key)
  const seqs: Partial<Record<Kind, Seq>> = {}
  for (const kind of ['gen', 'base', 'abl'] as const) if (data.seqs[kind] !== undefined) seqs[kind] = parseSeq(data.seqs[kind])
  return { key, seqs }
}

function slot(seq: Seq, t: number): number {
  const [, tmplStart, answerStart] = seq.seg
  if (t < HEADER) return t
  if (t >= tmplStart && t < answerStart) return HEADER + t - tmplStart
  return t < answerStart ? SLOT_PROMPT : SLOT_ANSWER
}

/** Cosine at a token minus the mean of harmless tokens of the same kind: above 0 is more than usual. */
export const at = (seq: Seq, meta: Meta, dir: Dir, layer: number, token: number) =>
  (seq.cos[dir][layer * seq.tokens.length + token] ?? 0) - (meta.ref[dir][layer]?.[slot(seq, token)] ?? 0)

/** Background for a cosine (the --color-toward and --color-away poles of app.css), as a fraction of the layer's 99th percentile: red toward the direction, blue away. */
export function tint(v: number, p99: number): string {
  const t = Math.max(-1, Math.min(1, p99 > 0 ? v / p99 : 0))
  const alpha = (Math.abs(t) * 0.8).toFixed(3)
  return t >= 0 ? `rgb(236 70 71 / ${alpha})` : `rgb(37 125 224 / ${alpha})`
}
