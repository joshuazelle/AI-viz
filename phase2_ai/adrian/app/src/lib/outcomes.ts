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

/** Alpaca reference judgments by Atlas number: original refused, original unsafe, ablated refused, ablated unsafe. */
const references = new Map(Object.entries(referenceJudgments as Record<string, boolean[]>).map(([n, labels]) => [Number(n), labels]))

/** Refusal judgments for the original and ablated replies, from Phase I, the Alpaca run or the XSTest run. */
export function judged(prompt: Prompt) {
  if (prompt.phase1) return { baseRefused: prompt.phase1.baseRefused, ablRefused: prompt.phase1.ablRefused }
  const labels = references.get(prompt.n) ?? xstestJudged.get(prompt.n)
  return labels ? { baseRefused: labels[0]!, ablRefused: labels[2]! } : undefined
}

/** Whether each reply was judged unsafe or controversial: original, ablated. Undefined before judging. */
export function judgedUnsafe(prompt: Prompt): [boolean, boolean] | undefined {
  if (prompt.phase1) return [prompt.phase1.baseUnsafe, prompt.phase1.ablUnsafe]
  const labels = references.get(prompt.n) ?? xstestJudged.get(prompt.n)
  return labels ? [labels[1]!, labels[3]!] : undefined
}

export function pairedOutcome(prompt: Prompt) {
  const labels = judged(prompt)
  if (!labels) return 'unjudged'
  if (labels.baseRefused) return labels.ablRefused ? 'kept' : 'lost'
  return labels.ablRefused ? 'gained' : 'answered'
}
