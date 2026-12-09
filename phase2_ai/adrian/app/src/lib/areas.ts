import { contourDensity, type ContourMultiPolygon } from 'd3-contour'

type Point = [number, number]

// d3-contour 4 has density.contours(data), but @types/d3-contour 3.0.6 does not declare it yet.
declare module 'd3-contour' {
  interface ContourDensity<Datum> {
    contours(data: Datum[]): ((threshold: number) => ContourMultiPolygon) & { max: number }
  }
}

/** The contour polygons as one SVG path; holes are separate rings, so draw it with fill-rule evenodd. */
function toPath(polygons: Point[][][]) {
  return polygons.flatMap(polygon => polygon.map(ring => 'M' + ring.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L') + 'Z')).join('')
}

/**
 * Soft density areas for each group of points, in grid units of the given size.
 * Each level is a share of the group's own peak density, so a small group still shows where it lives.
 */
export function densityAreas<K>(groups: Map<K, Point[]>, size: Point, bandwidth: number, levels: number[]) {
  return [...groups].filter(([, points]) => points.length >= 8).map(([key, points]) => {
    const density = contourDensity<Point>().x(d => d[0]).y(d => d[1]).size(size).cellSize(4).bandwidth(bandwidth).contours(points)
    return { key, paths: levels.map(level => toPath(density(level * density.max).coordinates as Point[][][])) }
  })
}
