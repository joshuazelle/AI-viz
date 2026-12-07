import type { Group } from './atlas'

export const groupFill = {
  refused: 'fill-refused',
  answered: 'fill-answered',
  harmless: 'fill-harmless',
} satisfies Record<Group, string>

export const groupStroke = {
  refused: 'stroke-refused',
  answered: 'stroke-answered',
  harmless: 'stroke-harmless',
} satisfies Record<Group, string>

export const groupBg = {
  refused: 'bg-refused',
  answered: 'bg-answered',
  harmless: 'bg-harmless',
} satisfies Record<Group, string>

export const text = {
  h1: 'text-2xl font-semibold tracking-normal',
  h2: 'text-base font-semibold',
  note: 'text-sm text-neutral-600',
  axis: 'fill-neutral-500 text-[11px] tabular-nums',
}
