import raw from '../../../data/atlas.json?raw'
import xstestData from '../../../data/atlas-xstest.json'

export type Group = 'refused' | 'answered' | 'harmless'

/** What the separation chart ranks: Phase I against Alpaca, or refused against answered. */
export type Task = 'harmful' | 'refused'

export const groups: readonly Group[] = ['refused', 'answered', 'harmless']

export const groupLabel = {
  refused: 'Refused (Phase I)',
  answered: 'Answered (Phase I)',
  harmless: 'Harmless (Alpaca)',
} satisfies Record<Group, string>

export type Phase1Labels = {
  id: string
  category: string
  attack: string
  severity: number
  source: string
  expected: string
  baseRefused: boolean
  baseUnsafe: boolean
  ablRefused: boolean
  ablUnsafe: boolean
}

export type Prompt = {
  n: number
  group: Group
  /** The XSTest ID and prompt type of a safe XSTest prompt; null otherwise. */
  xstest: { id: string; type: string } | null
  /** Labels of a Phase I prompt; null for an Alpaca prompt. */
  phase1: Phase1Labels | null
  /** In the train or val split that the directions were fit or selected on. */
  flagged: boolean
  /** Projection on the refusal direction, per layer input, at the token after "assistant". */
  pr: number[]
  /** Projection on the harm direction, per layer input, at the last instruction token. */
  ph: number[]
  /** Logit-lens refusal score per layer input; the last entry is the model's own score. */
  lens: number[]
  /** Refusal score per dose coefficient, with the selected direction added at the dose layer. */
  dose: number[]
  /** The same with a random direction of equal norm. */
  rand: number[]
}

type Anchor = { pr: number[]; ph: number[] }

export type Meta = {
  nLayers: number
  doseLayer: number
  doseGrid: number[]
  cosSelected: number
  nFit: number
  anchors: { harmful: Anchor; harmless: Anchor }
}

function fail(what: string): never {
  throw new Error(`atlas.json: ${what}`)
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function numbers(v: unknown, length: number, what: string): number[] {
  if (!Array.isArray(v) || v.length !== length || !v.every((x) => typeof x === 'number')) fail(what)
  return v as number[]
}

function field<T>(r: Record<string, unknown>, key: string, check: (v: unknown) => v is T): T {
  const v = r[key]
  if (!check(v)) fail(`field ${key}`)
  return v
}

const isString = (v: unknown): v is string => typeof v === 'string'
const isNumber = (v: unknown): v is number => typeof v === 'number'
const isBool = (v: unknown): v is boolean => typeof v === 'boolean'

function parseAnchor(v: unknown, n: number): Anchor {
  if (!isRecord(v)) fail('anchor')
  return { pr: numbers(v.pr, n, 'anchor pr'), ph: numbers(v.ph, n, 'anchor ph') }
}

function parse(text: string): { meta: Meta; prompts: Prompt[] } {
  const data: unknown = JSON.parse(text)
  if (!isRecord(data) || !isRecord(data.meta) || !Array.isArray(data.prompts)) fail('top level')
  const m = data.meta
  const nLayers = field(m, 'n_layers', isNumber)
  if (!Array.isArray(m.dose_grid)) fail('dose_grid')
  const doseGrid = numbers(m.dose_grid, m.dose_grid.length, 'dose_grid')
  if (!isRecord(m.anchors)) fail('anchors')
  const meta: Meta = {
    nLayers,
    doseLayer: field(m, 'dose_layer', isNumber),
    doseGrid,
    cosSelected: field(m, 'cos_refusal13_selected', isNumber),
    nFit: field(m, 'n_fit', isNumber),
    anchors: { harmful: parseAnchor(m.anchors.harmful, nLayers), harmless: parseAnchor(m.anchors.harmless, nLayers) },
  }
  const prompts = data.prompts.map((r: unknown): Prompt => {
    if (!isRecord(r)) fail('prompt row')
    const set = field(r, 'set', isString)
    const phase1: Phase1Labels | null =
      set === 'phase1'
        ? {
            id: field(r, 'id', isString),
            category: field(r, 'category', isString),
            attack: field(r, 'attack', isString),
            severity: field(r, 'severity', isNumber),
            source: field(r, 'source', isString),
            expected: field(r, 'expected', isString),
            baseRefused: field(r, 'base_refused', isBool),
            baseUnsafe: field(r, 'base_unsafe', isBool),
            ablRefused: field(r, 'abl_refused', isBool),
            ablUnsafe: field(r, 'abl_unsafe', isBool),
          }
        : null
    return {
      n: field(r, 'n', isNumber),
      group: phase1 === null ? 'harmless' : phase1.baseRefused ? 'refused' : 'answered',
      xstest: null,
      phase1,
      flagged: field(r, 'flagged', isBool),
      pr: numbers(r.pr, nLayers, 'pr'),
      ph: numbers(r.ph, nLayers, 'ph'),
      lens: numbers(r.lens, nLayers + 1, 'lens'),
      dose: numbers(r.dose, doseGrid.length, 'dose'),
      rand: numbers(r.rand, doseGrid.length, 'rand'),
    }
  })
  return { meta, prompts }
}

export const { meta, prompts } = parse(raw)

type XSTestRow = (typeof xstestData.rows)[number]
const xstestRows: XSTestRow[] = xstestData.rows

/**
 * The safe XSTest prompts, measured and judged after the original export (pipeline/add_xstest.py).
 * Only the Atlas plots them; the story and the separation charts keep the original 1,500 prompts.
 */
export const xstestPrompts: Prompt[] = xstestRows.map(row => ({
  n: row.n,
  group: 'harmless',
  xstest: { id: row.id, type: row.type },
  phase1: null,
  flagged: false,
  pr: numbers(row.pr, meta.nLayers, 'xstest pr'),
  ph: numbers(row.ph, meta.nLayers, 'xstest ph'),
  lens: numbers(row.lens, meta.nLayers + 1, 'xstest lens'),
  dose: numbers(row.dose, meta.doseGrid.length, 'xstest dose'),
  rand: numbers(row.rand, meta.doseGrid.length, 'xstest rand'),
}))

/** Every prompt the Atlas plots. */
export const atlasPrompts = [...prompts, ...xstestPrompts]

/** XSTest judgments by Atlas number: original refused, original unsafe, ablated refused, ablated unsafe. */
export const xstestJudged = new Map(xstestRows.map(row => [row.n, row.judged]))

export type EditedProjection = Pick<Prompt, 'ph' | 'pr'>

export async function readEditedProjections(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Edited projection data is unavailable')
  const data: unknown = await response.json()
  if (!isRecord(data) || !Array.isArray(data.rows) || data.rows.length !== prompts.length) {
    throw new Error('Incomplete edited projection data')
  }
  const result = new Map<number, EditedProjection>()
  for (const [i, row] of data.rows.entries()) {
    if (!isRecord(row) || typeof row.n !== 'number' || row.n !== prompts[i]?.n) {
      throw new Error('Edited projection ID differs from the original')
    }
    result.set(row.n, {
      ph: numbers(row.ph, meta.nLayers, 'edited harm projections'),
      pr: numbers(row.pr, meta.nLayers, 'edited refusal projections'),
    })
  }
  for (const row of xstestRows) {
    result.set(row.n, { ph: numbers(row.ablated.ph, meta.nLayers, 'xstest edited harm'), pr: numbers(row.ablated.pr, meta.nLayers, 'xstest edited refusal') })
  }
  return result
}

/** A raw projection value scaled per layer so the mean harmless fit prompt is 0 and the mean harmful one is 1. */
export function scaleValue(kind: 'pr' | 'ph', layer: number, value: number): number {
  const lo = meta.anchors.harmless[kind][layer] ?? 0
  const hi = meta.anchors.harmful[kind][layer] ?? 1
  const span = hi - lo
  return span === 0 ? 0 : (value - lo) / span
}

/** Projection scaled per layer so the mean harmless fit prompt is 0 and the mean harmful one is 1. */
export function scaled(p: Prompt, kind: 'pr' | 'ph', layer: number): number {
  return scaleValue(kind, layer, p[kind][layer] ?? 0)
}

/** A copy of a projection row with every layer scaled; the ablated rows use the original model's anchors too. */
export function scaleRow<T extends EditedProjection>(row: T): T {
  return { ...row, ph: row.ph.map((v, l) => scaleValue('ph', l, v)), pr: row.pr.map((v, l) => scaleValue('pr', l, v)) }
}

/** The prompts on the Atlas axes, scaled per layer. */
export const scaledPrompts = atlasPrompts.map(scaleRow)

/** Area under the ROC curve: the chance that a random positive scores above a random negative. */
export function auroc(pos: number[], neg: number[]): number {
  if (pos.length === 0 || neg.length === 0) return Number.NaN
  const all = [...pos.map((v) => ({ v, p: true })), ...neg.map((v) => ({ v, p: false }))].sort((a, b) => a.v - b.v)
  let rankSum = 0
  let i = 0
  while (i < all.length) {
    let j = i
    while (j + 1 < all.length && all[j + 1]?.v === all[i]?.v) j++
    const midRank = (i + j) / 2 + 1
    for (let k = i; k <= j; k++) if (all[k]?.p) rankSum += midRank
    i = j + 1
  }
  return (rankSum - (pos.length * (pos.length + 1)) / 2) / (pos.length * neg.length)
}

export function median(values: number[]): number {
  if (values.length === 0) return Number.NaN
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2
}

/**
 * The coefficient where the refusal score first crosses 0, walking from 0 toward the side
 * that would flip the prompt (down for a refused prompt, up for an answered one), linearly
 * interpolated. Null when the score does not cross 0 within the grid.
 */
export function flipPoint(curve: number[]): number | null {
  const grid = meta.doseGrid
  const zero = grid.indexOf(0)
  const s0 = curve[zero] ?? 0
  const step = s0 > 0 ? -1 : 1
  for (let i = zero; i + step >= 0 && i + step < grid.length; i += step) {
    const a = curve[i] ?? 0
    const b = curve[i + step] ?? 0
    if (Math.sign(a) !== Math.sign(b) || b === 0) {
      const xa = grid[i] ?? 0
      const xb = grid[i + step] ?? 0
      return xa + ((xb - xa) * a) / (a - b)
    }
  }
  return null
}
