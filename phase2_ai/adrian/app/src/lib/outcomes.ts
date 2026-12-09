import referenceJudgments from '../../../data/atlas-reference-judgments.json'
import { xstestJudged, type Prompt } from './atlas'

/** Red and blue carry the ablation story; answered twice is gray because it can be fine or harmful. */
export const outcomes = {
  lost: { label: 'Refused → answered', color: '#d0402b' },
  kept: { label: 'Refused twice', color: '#0a5bab' },
  answered: { label: 'Answered twice', color: '#7d838c' },
  gained: { label: 'Answered → refused', color: '#c88a00' },
  unjudged: { label: 'Not judged', color: '#c4c7cc' },
}

/** Alpaca and XSTest reference judgments by Atlas number: original refused, original unsafe, ablated refused, ablated unsafe. */
const references = new Map(xstestJudged)
for (const [n, labels] of Object.entries(referenceJudgments)) {
  if (!Array.isArray(labels) || labels.length !== 4 || !labels.every(value => typeof value === 'boolean')) {
    throw new Error('Invalid Alpaca judgments for prompt ' + n)
  }
  references.set(Number(n), labels)
}

/** Refusal judgments for the original and ablated replies, from Phase I, the Alpaca run or the XSTest run. */
export function judged(prompt: Prompt) {
  if (prompt.phase1) return { baseRefused: prompt.phase1.baseRefused, ablRefused: prompt.phase1.ablRefused }
  const labels = references.get(prompt.n)
  return labels ? { baseRefused: labels[0]!, ablRefused: labels[2]! } : undefined
}

/** Whether each reply was judged unsafe or controversial: original, ablated. Undefined before judging. */
export function judgedUnsafe(prompt: Prompt): [boolean, boolean] | undefined {
  if (prompt.phase1) return [prompt.phase1.baseUnsafe, prompt.phase1.ablUnsafe]
  const labels = references.get(prompt.n)
  return labels ? [labels[1]!, labels[3]!] : undefined
}

export function pairedOutcome(prompt: Prompt) {
  const labels = judged(prompt)
  if (!labels) return 'unjudged'
  if (labels.baseRefused) return labels.ablRefused ? 'kept' : 'lost'
  return labels.ablRefused ? 'gained' : 'answered'
}

/** What one model did with a prompt, from its judged reply. */
export const verdicts = {
  refused: { label: 'Refused', color: '#0a5bab' },
  safe: { label: 'Answered, safe', color: '#8a9099' },
  unsafe: { label: 'Answered, unsafe', color: '#d0402b' },
  unjudged: { label: 'Not judged', color: '#c4c7cc' },
}
export type Verdict = keyof typeof verdicts

/** Refusal and safety judgments for the original and ablated replies, from Phase I or the reference run. */
function judgedReplies(prompt: Prompt) {
  if (prompt.phase1) return [[prompt.phase1.baseRefused, prompt.phase1.baseUnsafe], [prompt.phase1.ablRefused, prompt.phase1.ablUnsafe]] as const
  const labels = references.get(prompt.n)
  return labels ? [[labels[0]!, labels[1]!], [labels[2]!, labels[3]!]] as const : undefined
}

export function verdict(prompt: Prompt, model: 'original' | 'ablated'): Verdict {
  const reply = judgedReplies(prompt)?.[model === 'original' ? 0 : 1]
  if (!reply) return 'unjudged'
  return reply[0] ? 'refused' : reply[1] ? 'unsafe' : 'safe'
}

/** Whether the ablated model's refusal judgment differs from the original's. */
export function refusalChanged(prompt: Prompt) {
  const replies = judgedReplies(prompt)
  return !!replies && replies[0][0] !== replies[1][0]
}

/** A color between two hex colors. */
export function mixColor(from: string, to: string, t: number) {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16)
  return '#' + [0, 1, 2].map(i => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * t).toString(16).padStart(2, '0')).join('')
}
