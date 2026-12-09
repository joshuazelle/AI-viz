import evidence from './evidence.json'

export const cases = evidence.cases
export const blockCount = evidence.blocks
export const checkpoint = 13

export const comparisonKinds = [
  { label: 'Both rank the refusal higher', color: '#b2e8ff' },
  { label: 'Only direction ranks it higher', color: '#ff765a' },
  { label: 'Only lens ranks it higher', color: '#91efb0' },
  { label: 'Both rank the refusal lower', color: '#877feb' },
  { label: 'At least one score ties', color: '#ffffff' },
] as const

export const cohorts = {
  all: 'All eligible prompts',
  careful: 'Expected a careful answer',
  matched: 'Matched prompt metadata',
} as const

export type Cohort = keyof typeof cohorts
type Measure = NonNullable<(typeof cases)[number]['measure']>
type Pair = readonly [Measure, Measure]

const measured = cases.flatMap(({ measure, outcome }) => measure ? [{ measure, refused: Boolean(outcome & 2) }] : [])

export function makePairs(cohort: Cohort) {
  const refusals = measured.filter(row => row.refused && (cohort !== 'careful' || row.measure.careful))
  const answers = measured.filter(row => !row.refused && (cohort !== 'careful' || row.measure.careful))
  const pairs: Pair[] = []
  const contributors = new Set<Measure>()
  for (const { measure: refusal } of refusals) {
    for (const { measure: answer } of answers) {
      if (cohort === 'matched' && refusal.stratum !== answer.stratum) continue
      pairs.push([refusal, answer])
      contributors.add(refusal)
      contributors.add(answer)
    }
  }
  return { pairs, prompts: contributors.size }
}

export function printOutcomes(after: boolean) {
  const flag = after ? 1 : 2
  return cases.map(({ outcome }) => Boolean(outcome & flag))
}

const directionBound = Math.asinh(34 / .25)
const lensBound = Math.asinh(21 / .4)
const bins = 48

export function read(pairs: Pair[], layer: number) {
  const output = layer === blockCount
  const coordinates = new Float32Array(pairs.length * 3)
  const marks = new Uint8Array(pairs.length)
  const joint = [0, 0, 0, 0, 0]
  const histogram = new Uint32Array(bins)
  let directionWins = 0
  let lensWins = 0
  for (const [index, [refusal, answer]] of pairs.entries()) {
    const d = output ? 0 : refusal.direction[layer]! - answer.direction[layer]!
    const l = refusal.lens[layer]! - answer.lens[layer]!
    const x = Math.asinh(d / .25) / directionBound
    const lens = Math.asinh(l / .4) / lensBound
    coordinates[index * 3] = 5.3 * (output ? lens : x)
    coordinates[index * 3 + 2] = output ? 0 : -5.3 * lens
    directionWins += (Math.sign(d) + 1) / 2
    lensWins += (Math.sign(l) + 1) / 2
    const group = d === 0 || l === 0 ? 4 : (d < 0 ? 2 : 0) + (l < 0 ? 1 : 0)
    joint[group]! += 1
    marks[index] = group
    histogram[Math.min(bins - 1, Math.max(0, Math.floor((lens + 1) * bins / 2)))]! += 1
  }
  return {
    output, coordinates, marks, joint, histogram,
    direction: output ? null : directionWins / pairs.length,
    lens: lensWins / pairs.length,
  }
}

export type Reading = ReturnType<typeof read>
export const allPairs = makePairs('all')
export const atThirteen = read(allPairs.pairs, checkpoint)
export const atOutput = read(allPairs.pairs, blockCount)
