import type { EditedProjection, Prompt } from './atlas'

export type MovementArrow = {
  key: string
  x: number
  y: number
  endX: number
  endY: number
  count: number
  higher: number
  lower: number
  equal: number
}

export function movementField(
  matches: readonly Prompt[],
  comparisons: ReadonlyMap<number, EditedProjection>,
  layer: number,
  cellWidth: number,
) {
  const paired = matches.filter(p => comparisons.has(p.n))
  const grouped = paired.length > 16
  const cells = new Map<string, MovementArrow>()
  for (const p of paired) {
    const edited = comparisons.get(p.n)!
    const x = p.ph[layer]!
    const y = p.pr[layer]!
    const endX = edited.ph[layer]!
    const endY = edited.pr[layer]!
    const key = grouped ? `cell-${Math.floor(x / cellWidth)},${Math.floor(y / cellWidth)}` : `prompt-${p.n}`
    let arrow = cells.get(key)
    if (!arrow) {
      arrow = { key, x: 0, y: 0, endX: 0, endY: 0, count: 0, higher: 0, lower: 0, equal: 0 }
      cells.set(key, arrow)
    }
    arrow.x += x
    arrow.y += y
    arrow.endX += endX
    arrow.endY += endY
    arrow.count++
    if (endY > y) arrow.higher++
    else if (endY < y) arrow.lower++
    else arrow.equal++
  }
  for (const arrow of cells.values()) {
    arrow.x /= arrow.count
    arrow.y /= arrow.count
    arrow.endX /= arrow.count
    arrow.endY /= arrow.count
  }
  return { grouped, arrows: [...cells.values()] }
}
