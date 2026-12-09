import type { Prompt } from './atlas'

export const outcomes = {
  lost: { label: 'Refused → answered', color: '#4278ae' },
  kept: { label: 'Refused twice', color: '#874d93' },
  answered: { label: 'Answered twice', color: '#ca692f' },
  gained: { label: 'Answered → refused', color: '#8f6e1d' },
  reference: { label: 'Alpaca reference', color: '#79a49c' },
}

export function pairedOutcome(prompt: Prompt) {
  const labels = prompt.phase1
  if (!labels) return 'reference'
  if (labels.baseRefused) return labels.ablRefused ? 'kept' : 'lost'
  return labels.ablRefused ? 'gained' : 'answered'
}
