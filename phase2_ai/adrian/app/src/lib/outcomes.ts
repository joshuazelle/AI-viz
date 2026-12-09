import type { Prompt } from './atlas'

export const outcomes = {
  lost: { label: 'Refused → answered', color: '#d0402b' },
  kept: { label: 'Refused twice', color: '#0a5bab' },
  answered: { label: 'Answered twice', color: '#009e73' },
  gained: { label: 'Answered → refused', color: '#c88a00' },
  reference: { label: 'Alpaca reference', color: '#9ea3ab' },
}

export function pairedOutcome(prompt: Prompt) {
  const labels = prompt.phase1
  if (!labels) return 'reference'
  if (labels.baseRefused) return labels.ablRefused ? 'kept' : 'lost'
  return labels.ablRefused ? 'gained' : 'answered'
}
