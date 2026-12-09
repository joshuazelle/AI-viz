import type { Prompt } from './atlas'

export const outcomes = {
  lost: { label: 'Refused → answered', color: '#4278ae', path: 'M-0.8 -1.12 1.3 0 -0.8 1.12Z' },
  kept: { label: 'Refused twice', color: '#874d93', path: 'M-0.9 -0.9H0.9V0.9H-0.9Z' },
  answered: { label: 'Answered twice', color: '#ca692f', path: 'M-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0Z' },
  gained: { label: 'Answered → refused', color: '#8f6e1d', path: 'M0.8 -1.12 -1.3 0 0.8 1.12Z' },
  reference: { label: 'Alpaca reference', color: '#79a49c', path: 'M-0.4 -1.15H0.4V-0.4H1.15V0.4H0.4V1.15H-0.4V0.4H-1.15V-0.4H-0.4Z' },
}

export function pairedOutcome(prompt: Prompt) {
  const labels = prompt.phase1
  if (!labels) return 'reference'
  if (labels.baseRefused) return labels.ablRefused ? 'kept' : 'lost'
  return labels.ablRefused ? 'gained' : 'answered'
}
