import type { Prompt } from './atlas'

export const outcomes = {
  lost: { label: 'Refused → answered', color: '#c7383b' },
  kept: { label: 'Refused twice', color: '#365da1' },
  answered: { label: 'Answered twice', color: '#187e74' },
  gained: { label: 'Answered → refused', color: '#8f6e1d' },
  reference: { label: 'Alpaca reference', color: '#8b9098' },
}

export function pairedOutcome(prompt: Prompt) {
  const labels = prompt.phase1
  if (!labels) return 'reference'
  if (labels.baseRefused) return labels.ablRefused ? 'kept' : 'lost'
  return labels.ablRefused ? 'gained' : 'answered'
}
