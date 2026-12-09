import { blur2 } from 'd3-array'
import { contours } from 'd3-contour'

type Point = [number, number]

/** The contour polygons as one SVG path in grid units; holes are separate rings, so draw it with fill-rule evenodd. */
function toPath(polygons: Point[][][], cell: number) {
  // The cell grid has one padding cell on each side.
  const unit = (v: number) => ((v - 1) * cell).toFixed(1)
  return polygons.flatMap(polygon => polygon.map(ring => 'M' + ring.map(([x, y]) => `${unit(x)},${unit(y)}`).join('L') + 'Z')).join('')
}

/**
 * The regions where each group is clearly more common than across the whole set.
 *
 * Each group's points are counted per cell and smoothed. A cell belongs to a group's area when the group's
 * local share reaches the smaller of 1.5 times its overall share and halfway from its overall share to all
 * of the cell. Cells with few points nearby count for no group, so lone points draw no islands.
 */
export function shareAreas<K>(groups: Map<K, Point[]>, size: Point, cell: number, radius: number) {
  const cols = Math.ceil(size[0] / cell) + 2
  const rows = Math.ceil(size[1] / cell) + 2
  const total = new Float64Array(cols * rows)
  const grids = new Map<K, Float64Array>()
  let count = 0
  for (const [key, points] of groups) {
    const grid = new Float64Array(cols * rows)
    for (const [x, y] of points) {
      const i = Math.floor(x / cell) + 1
      const j = Math.floor(y / cell) + 1
      if (i > 0 && i < cols - 1 && j > 0 && j < rows - 1) grid[j * cols + i]! += 1
    }
    blur2({ data: grid, width: cols, height: rows }, radius)
    grid.forEach((value, k) => { total[k]! += value })
    grids.set(key, grid)
    count += points.length
  }
  const floor = 0.06 * Math.max(...total)
  return [...grids].map(([key, grid]) => {
    const base = groups.get(key)!.length / count
    const needed = Math.min(1.5 * base, base + (1 - base) / 2)
    const values = Array.from(grid, (value, k) => total[k]! > 0 && total[k]! >= floor ? value / total[k]! / needed : 0)
    const [area] = contours().size([cols, rows]).thresholds([1])(values)
    return { key, path: toPath(area!.coordinates as Point[][][], cell) }
  })
}
