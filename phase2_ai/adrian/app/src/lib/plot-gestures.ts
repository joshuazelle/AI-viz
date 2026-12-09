type Point = { x: number; y: number }

export function plotGestures(
  svg: SVGSVGElement,
  change: (from: Point, to: Point, factor: number) => void,
  wheel: (at: Point, logFactor: number) => void,
) {
  const events = new AbortController()
  const pointers = new Map<number, Point>()
  let start: Point | undefined
  let moved = false

  function local(event: MouseEvent) {
    const rect = svg.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function spread() {
    const [a, b] = pointers.values()
    if (!a) return undefined
    if (!b) return { center: a, distance: 0 }
    return {
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance: Math.hypot(a.x - b.x, a.y - b.y),
    }
  }

  svg.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.size >= 2) return
    const point = local(event)
    if (!pointers.size) {
      start = point
      moved = false
    } else {
      moved = true
    }
    pointers.set(event.pointerId, point)
    // Capture on the hit element so an ordinary tap still clicks the dot.
    if (event.target instanceof Element) event.target.setPointerCapture(event.pointerId)
  }, { signal: events.signal })

  svg.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return
    const point = local(event)
    if (!moved && start && Math.hypot(point.x - start.x, point.y - start.y) < 4) return
    moved = true
    const before = spread()!
    pointers.set(event.pointerId, point)
    const after = spread()!
    const factor = before.distance > 0 && after.distance > 0 ? after.distance / before.distance : 1
    change(before.center, after.center, factor)
  }, { signal: events.signal })

  function release(event: PointerEvent) {
    if (pointers.delete(event.pointerId) && event.type === 'pointercancel') moved = true
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    svg.addEventListener(type, release, { signal: events.signal })
  }
  svg.addEventListener('click', event => {
    if (moved && event.detail > 0) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }, { capture: true, signal: events.signal })

  svg.addEventListener('wheel', event => {
    event.preventDefault()
    const point = local(event)
    const step = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? svg.clientHeight : 1
    wheel(point, -event.deltaY * step * 0.0025)
  }, { passive: false, signal: events.signal })

  return () => events.abort()
}
