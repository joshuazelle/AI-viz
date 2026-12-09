<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import Minus from '@lucide/svelte/icons/minus'
  import Plus from '@lucide/svelte/icons/plus'
  import { plotGestures } from './plot-gestures'
  import { scaleLinear } from 'd3-scale'
  import { meta, atlasPrompts as rawPrompts, scaledPrompts as prompts, scaleRow, type EditedProjection, type Prompt } from './atlas'
  import { mixColor, outcomes, pairedOutcome, verdict, verdicts } from './outcomes'
  import { movementField, type MovementArrow } from './movement'

  let { layer, selected: rawSelected, highlighted, comparisons: rawComparisons, filtered = false, hasGroup = false, movement = true, readerOpen = false, mix = 0, preview, onselect }: {
    layer: number
    /** Short text lines shown while the pointer rests on a dot. */
    preview?: (p: Prompt) => { label: string; text: string }[]
    /** Where each dot sits between its original (0) and ablated (1) position. */
    mix?: number
    movement?: boolean
    readerOpen?: boolean
    selected: Prompt
    highlighted: Set<number>
    hasGroup?: boolean
    filtered?: boolean
    comparisons?: Map<number, EditedProjection>
    onselect: (p: Prompt) => void
  } = $props()
  // The plot draws scaled projections; prompts handed back to the page stay raw.
  const scaledByNumber = new Map(prompts.map(p => [p.n, p]))
  const rawByNumber = new Map(rawPrompts.map(p => [p.n, p]))
  const selected = $derived(scaledByNumber.get(rawSelected.n)!)
  const comparisons = $derived(rawComparisons && new Map([...rawComparisons].map(([n, row]) => [n, scaleRow(row)])))
  let width = $state(900)
  let height = $state(600)
  let svg: SVGSVGElement
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

  // The drawn layer eases toward `layer`, so a layer change reads as motion instead of a jump.
  let shown = $state(untrack(() => layer))
  $effect(() => {
    const target = layer
    if (reducedMotion.matches) {
      shown = target
      return
    }
    const from = untrack(() => shown)
    const duration = Math.min(700, 260 + 60 * Math.abs(target - from))
    let start: number | undefined
    let id = 0
    const tick = (time: number) => {
      start ??= time
      const t = Math.min(1, (time - start) / duration)
      const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
      shown = t === 1 ? target : from + (target - from) * eased
      if (t < 1) id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  })
  /** A per-layer value at a fractional layer, interpolated between the two neighbors. */
  function at(values: number[], l: number) {
    const low = Math.floor(l)
    const fraction = l - low
    return fraction ? values[low]! + (values[low + 1]! - values[low]!) * fraction : values[low]!
  }
  /** The drawn position of a prompt in data coordinates. */
  function place(p: Prompt) {
    const x = at(p.ph, shown)
    const y = at(p.pr, shown)
    const end = mix > 0 ? comparisons?.get(p.n) : undefined
    return end ? { x: x + (at(end.ph, shown) - x) * mix, y: y + (at(end.pr, shown) - y) * mix } : { x, y }
  }

  const allStates = $derived([...prompts, ...(comparisons?.values() ?? [])])
  const extents = $derived(Array.from({ length: meta.nLayers }, (_, l) => {
    const span = (key: 'ph' | 'pr') => {
      const values = allStates.map(p => p[key][l]!)
      return { min: Math.min(0, ...values), max: Math.max(0, ...values) }
    }
    return { harm: span('ph'), refusal: span('pr') }
  }))
  const left = 47
  const top = 14
  const right = $derived(Math.max(left + 1, width - 18))
  const bottom = $derived(Math.max(top + 1, height - 43))
  const plotWidth = $derived(right - left)
  const plotHeight = $derived(bottom - top)
  const center = $derived({ x: (left + right) / 2, y: (top + bottom) / 2 })

  type Camera = { x: number; y: number; unit: number; layer: number }
  function fitAt(l: number) {
    const { harm, refusal } = extents[l]!
    return {
      x: (harm.min + harm.max) / 2, y: (refusal.min + refusal.max) / 2,
      unit: Math.min(Math.max(1, plotWidth - 28) / (harm.max - harm.min || 1), Math.max(1, plotHeight - 80) / (refusal.max - refusal.min || 1)),
    }
  }
  const fitted = $derived.by(() => {
    const low = Math.floor(shown)
    const fraction = shown - low
    const a = fitAt(low)
    if (!fraction) return { ...a, layer }
    const b = fitAt(low + 1)
    return { layer, x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction, unit: a.unit * (b.unit / a.unit) ** fraction }
  })
  let view = $state.raw<Camera>()
  /** The widest view: a little smaller than the fit, so the edge points get room. */
  const widest = $derived(fitted.unit * 0.75)
  const camera = $derived(view?.layer === layer && view.unit >= widest ? view : fitted)

  const xs = $derived(scaleLinear([camera.x - center.x / camera.unit, camera.x + (width - center.x) / camera.unit], [0, width]))
  const ys = $derived(scaleLinear([camera.y - (height - center.y) / camera.unit, camera.y + center.y / camera.unit], [height, 0]))

  type Point = { x: number; y: number }
  /** How far the camera is from the fitted view: 0 at the fit, 1 from twice the fitted scale up. */
  const closeness = (unit: number) => Math.min(1, Math.log2(unit / fitted.unit))
  function transform(from: Point, to: Point, factor: number) {
    const unit = camera.unit * factor
    if (factor < 1 && (unit <= fitted.unit || closeness(camera.unit) <= 0)) {
      // At and below the fit the view stays centered on the fitted view.
      view = { layer, unit: Math.max(unit, widest), x: fitted.x, y: fitted.y }
      return
    }
    // Stop only when adjacent screen pixels no longer have distinct coordinates.
    const precision = Number.EPSILON * Math.max(Math.abs(camera.x), Math.abs(camera.y))
    if (factor > 1 && (!Number.isFinite(unit) || 1 / unit <= precision)) return
    let x = xs.invert(from.x) - (to.x - center.x) / unit
    let y = ys.invert(from.y) + (to.y - center.y) / unit
    if (factor < 1) {
      // Draw the center toward the fitted view over the last doubling, so reaching the fit does not jump.
      const keep = closeness(unit) / closeness(camera.unit)
      x = fitted.x + (x - fitted.x) * keep
      y = fitted.y + (y - fitted.y) * keep
    }
    view = { layer, unit, x, y }
  }

  // Wheel notches and zoom buttons set a target; each frame covers part of the remaining distance.
  let pendingZoom = 0
  let zoomAnchor: Point = { x: 0, y: 0 }
  let flight: { from: Camera; start: number } | undefined
  let frame = 0
  let lastTime: number | undefined
  function easeZoom(anchor: Point, logFactor: number) {
    flight = undefined
    zoomAnchor = anchor
    pendingZoom += logFactor
    if (camera.unit <= widest && pendingZoom < 0) pendingZoom = 0
    animate()
  }
  function fitAll() {
    pendingZoom = 0
    if (!view) return
    flight = { from: camera, start: performance.now() }
    animate()
  }
  function animate() {
    if (reducedMotion.matches) {
      if (pendingZoom) transform(zoomAnchor, zoomAnchor, Math.exp(pendingZoom))
      if (flight) view = undefined
      pendingZoom = 0
      flight = undefined
      return
    }
    frame ||= requestAnimationFrame(step)
  }
  function step(time: number) {
    frame = 0
    const dt = Math.min(64, time - (lastTime ?? time - 16))
    lastTime = time
    if (flight) {
      const t = Math.min(1, (time - flight.start) / 320)
      const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
      const { from } = flight
      view = t === 1 ? undefined : {
        layer, x: from.x + (fitted.x - from.x) * eased, y: from.y + (fitted.y - from.y) * eased,
        unit: from.unit * (fitted.unit / from.unit) ** eased,
      }
      if (t === 1) flight = undefined
    } else if (pendingZoom) {
      const part = Math.abs(pendingZoom) < 0.002 ? pendingZoom : pendingZoom * (1 - Math.exp(-dt / 70))
      pendingZoom -= part
      transform(zoomAnchor, zoomAnchor, Math.exp(part))
      if (camera.unit <= widest && pendingZoom < 0) pendingZoom = 0
    }
    if (flight || pendingZoom) animate()
    else lastTime = undefined
  }
  function pan(from: Point, to: Point, factor: number) {
    pendingZoom = 0
    flight = undefined
    transform(from, to, factor)
  }
  onMount(() => {
    const stop = plotGestures(svg, pan, easeZoom)
    return () => { stop(); cancelAnimationFrame(frame) }
  })

  const tickSpacing = $derived(width < 500 ? 58 : 82)
  const xTicks = $derived(xs.ticks(width / tickSpacing))
  const yTicks = $derived(ys.ticks(height / tickSpacing))
  const xLabels = $derived.by(() => {
    let nextLabelStart = 3
    return xTicks.filter(value => {
      const x = xs(value)
      const halfWidth = String(value).length * 3.6 + 2
      if (x - halfWidth < nextLabelStart || x + halfWidth > width - 3) return false
      nextLabelStart = x + halfWidth + 6
      return true
    })
  })
  const activeRadius = $derived(width < 500 ? 5.5 : 6.5)
  const contextRadius = $derived(width < 500 ? 3.75 : 4.75)

  // Draw common outcomes first so the rare ones (kept refusals, gained refusals) stay visible in dense groups,
  // and the highlighted observations last so they can be picked.
  const outcomeCount = new Map<string, number>()
  for (const p of rawPrompts) outcomeCount.set(pairedOutcome(p), (outcomeCount.get(pairedOutcome(p)) ?? 0) + 1)
  const byRarity = prompts.toSorted((a, b) => outcomeCount.get(pairedOutcome(b))! - outcomeCount.get(pairedOutcome(a))!)
  const ordered = $derived(highlighted.size
    ? byRarity.toSorted((a, b) => Number(highlighted.has(a.n)) - Number(highlighted.has(b.n)))
    : byRarity)
  const matches = $derived(prompts.filter(p => highlighted.has(p.n)))
  const showSelected = $derived(!filtered || highlighted.has(selected.n))
  const ringPrompts = $derived(hasGroup ? matches : [selected])
  const focusPrompt = $derived(showSelected ? selected.n : matches[0]?.n)
  // Regroup the arrows only when the scale crosses a doubling, not on every zoom frame.
  const groupUnit = $derived(2 ** Math.round(Math.log2(camera.unit)))
  // Arrows and the selected pair's labels describe the measured layer, so they wait until the motion settles.
  const settled = $derived(shown === layer && mix === 0)
  /** The selected prompt's arrow shows at either end of the model slider. */
  const atEnd = $derived(shown === layer && (mix === 0 || mix === 1))
  const field = $derived(settled && hasGroup && movement && comparisons ? movementField(matches, comparisons, layer, 96 / groupUnit) : undefined)
  let inspectedKey = $state<string>()
  let hovered = $state.raw<Prompt>()
  function selectPrompt(p: Prompt) {
    inspectedKey = undefined
    onselect(rawByNumber.get(p.n)!)
  }
  function selectByKey(event: KeyboardEvent, p: Prompt) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      selectPrompt(p)
    }
  }
  const inspected = $derived(field?.arrows.find(a => a.key === inspectedKey))
  function describe(a: MovementArrow) {
    return `${a.count} ${a.count === 1 ? 'prompt' : 'prompts'}. Refusal moved higher for ${a.higher}, lower for ${a.lower}, and stayed level for ${a.equal}.`
  }
  function arrowHead(x: number, y: number, dx: number, dy: number) {
    const length = Math.hypot(dx, dy)
    if (!length) return ''
    const scale = Math.min(5 / length, 0.5)
    const backX = dx * scale
    const backY = dy * scale
    const wingX = backY / 2
    const wingY = backX / 2
    return `M${x - backX - wingX} ${y - backY + wingY} L${x} ${y} L${x - backX + wingX} ${y - backY - wingY}`
  }
  /** A dot's outline: a circle for Phase I prompts, a square for Alpaca and a diamond for XSTest. */
  function marker(p: Prompt, x: number, y: number, r: number) {
    if (p.phase1) return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
    if (p.xstest) {
      const d = r * 1.3
      return `M${x} ${y - d}L${x + d} ${y}L${x} ${y + d}L${x - d} ${y}Z`
    }
    const s = r * 0.9
    return `M${x - s} ${y - s}h${2 * s}v${2 * s}h${-2 * s}Z`
  }

  /** The shown model's verdict color; it blends between the two models as the model slider moves. */
  function colorAt(p: Prompt) {
    const from = verdicts[verdict(p, 'original')].color
    return mix === 0 ? from : mixColor(from, verdicts[verdict(p, 'ablated')].color, mix)
  }
  /** Whether the two models' judged replies differ; such dots are drawn hollow. */
  const flips = (p: Prompt) => verdict(p, 'original') !== verdict(p, 'ablated')
  /** Fill and stroke for a dot: filled when both models agree, a ring in the same color when they differ. */
  function paint(p: Prompt, color: string) {
    return flips(p) ? { fill: 'transparent', stroke: color, strokeWidth: 1.8 } : { fill: color, stroke: 'white', strokeWidth: 0.6 }
  }

  /** A filled arrow tip ending at (x, y), pointing along (dx, dy). */
  function tip(x: number, y: number, dx: number, dy: number, size = 8) {
    const length = Math.hypot(dx, dy) || 1
    const ux = dx / length
    const uy = dy / length
    return `M${x} ${y}L${x - ux * size - uy * size * 0.5} ${y - uy * size + ux * size * 0.5}L${x - ux * size + uy * size * 0.5} ${y - uy * size - ux * size * 0.5}Z`
  }

  const selectedAt = $derived(place(selected))
  const sx = $derived(xs(selectedAt.x))
  const sy = $derived(ys(selectedAt.y))
  // The other model's position: ablated when the original is shown, and the reverse.
  const counterpart = $derived(atEnd ? (mix === 0 ? comparisons?.get(selected.n) : comparisons?.has(selected.n) ? selected : undefined) : undefined)
  const ex = $derived(counterpart ? xs(counterpart.ph[layer]!) : undefined)
  const ey = $derived(counterpart ? ys(counterpart.pr[layer]!) : undefined)
  const arrow = $derived.by(() => {
    if (ex === undefined || ey === undefined) return undefined
    const dx = ex - sx
    const dy = ey - sy
    const length = Math.hypot(dx, dy)
    if (length < 22) return undefined
    const ux = dx / length
    const uy = dy / length
    return { x1: sx + ux * 9, y1: sy + uy * 9, x2: ex - ux * 7.5, y2: ey - uy * 7.5, dx, dy }
  })
  const outcome = $derived(outcomes[pairedOutcome(selected)].label)
  // Plot background (neutral-50): label halos must match it.
  const stage = '#fafafa'
  const readoutX = $derived(showSelected && sx > left && sx < right)
  const readoutY = $derived(showSelected && sy > top && sy < bottom)
  function readout(value: number) {
    const rounded = Math.abs(value) < 0.005 ? 0 : value
    return (rounded < 0 ? '−' : '') + Math.abs(rounded).toFixed(2)
  }
  const zoomLabel = $derived((camera.unit / fitted.unit).toFixed(camera.unit / fitted.unit < 10 ? 2 : 0))
</script>

<div bind:clientWidth={width} bind:clientHeight={height} class="relative h-full min-h-0 w-full min-w-0 overflow-hidden">
  <svg bind:this={svg} width="100%" height="100%" viewBox="0 0 {Math.max(width, 1)} {Math.max(height, 1)}"
    class="block touch-none cursor-grab select-none active:cursor-grabbing" role="group" aria-label="Harm and refusal projections">
    <g aria-hidden="true">
      {#each xTicks as t (t)}
        <line x1={xs(t)} x2={xs(t)} y1="0" y2={height} class={t === 0 ? 'stroke-neutral-300' : 'stroke-neutral-200/60'} />
      {/each}
      {#each yTicks as t (t)}
        <line x1="0" x2={width} y1={ys(t)} y2={ys(t)} class={t === 0 ? 'stroke-neutral-300' : 'stroke-neutral-200/60'} />
      {/each}
    </g>

    {#if showSelected}
      <g class="pointer-events-none stroke-neutral-950/35" stroke-dasharray="3 3" aria-hidden="true">
        {#if readoutX}<line x1={sx} x2={sx} y1={sy} y2={bottom + 5} />{/if}
        {#if readoutY}<line x1="60" x2={sx} y1={sy} y2={sy} />{/if}
      </g>
    {/if}
    <defs><clipPath id="projection-bounds"><rect x={left} y={top} width={plotWidth} height={plotHeight} /></clipPath></defs>
    <g clip-path="url(#projection-bounds)">
      {#each field?.arrows ?? [] as a (a.key)}
        {@const x = xs(a.x)}
        {@const y = ys(a.y)}
        {@const endX = xs(a.endX)}
        {@const endY = ys(a.endY)}
        <g role="button" tabindex="0" aria-label={describe(a)} data-movement={field?.grouped ? 'region' : 'prompt'} data-count={a.count}
          class="cursor-help" onpointerenter={e => { if (e.pointerType === 'mouse') inspectedKey = a.key }}
          onpointerleave={e => { if (e.pointerType === 'mouse') inspectedKey = undefined }}
          onfocus={() => inspectedKey = a.key} onblur={() => inspectedKey = undefined} onclick={() => inspectedKey = a.key}
          onkeydown={e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inspectedKey = a.key }
            if (e.key === 'Escape') inspectedKey = undefined
          }}>
          <g aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"
            class="text-neutral-500" opacity={a.key === inspected?.key ? 0.85 : inspected ? 0.25 : 0.5} stroke-width={a.key === inspected?.key ? 1.5 : 1}>
            {#if x === endX && y === endY}
              <circle cx={endX} cy={endY} r="5.5" />
            {:else}
              <path d={`M${x} ${y} L${endX} ${endY} ${arrowHead(endX, endY, endX - x, endY - y)}`} />
            {/if}
          </g>
          <line x1={x} y1={y} x2={endX} y2={endY} stroke="transparent" stroke-width="14" stroke-linecap="round" />
          <circle cx={endX} cy={endY} r="11" fill="transparent" />
        </g>
      {/each}
      {#each ordered as p (p.n)}
        {@const active = highlighted.has(p.n)}
        {@const mark = outcomes[pairedOutcome(p)]}
        {@const spot = place(p)}
        {@const x = xs(spot.x)}
        {@const y = ys(spot.y)}
        {#if filtered && !active}
          {@const look = paint(p, colorAt(p))}
          <path d={marker(p, x, y, contextRadius - (flips(p) ? 0.9 : 0))} fill={look.fill} stroke={look.stroke === 'white' ? 'none' : look.stroke} stroke-width={look.strokeWidth} opacity="0.13" class="pointer-events-none" />
        {:else}
          {@const look = paint(p, colorAt(p))}
          {@const r = active ? activeRadius : contextRadius}
          <path d={marker(p, x, y, r - (flips(p) ? 0.9 : 0))} fill={look.fill} stroke={look.stroke} stroke-width={look.strokeWidth}
            opacity={highlighted.size && !active ? 0.3 : 0.95}
            class="cursor-pointer hover:stroke-neutral-950"
            role="button" tabindex={p.n === focusPrompt ? 0 : -1} aria-label="Prompt {p.n}"
            onpointerenter={e => { if (e.pointerType === 'mouse') hovered = p }} onpointerleave={() => { if (hovered === p) hovered = undefined }}
            onclick={() => selectPrompt(p)} onkeydown={e => selectByKey(e, p)}>
            {#if !preview}<title>Prompt #{p.n}, {mark.label}</title>{/if}
          </path>
        {/if}
      {/each}
      {#each ringPrompts.filter(p => p.n !== selected.n) as p (p.n)}
        {@const end = comparisons?.get(p.n)}
        {@const mark = outcomes[pairedOutcome(p)]}
        {#if end}
          <path d={marker(p, xs(at(end.ph, shown)), ys(at(end.pr, shown)), activeRadius + 1.5)}
            fill="transparent" stroke={verdicts[verdict(p, 'ablated')].color} stroke-width="2" class="cursor-pointer hover:stroke-3"
            role="button" tabindex={p.n === focusPrompt ? 0 : -1} aria-label="Ablated prompt {p.n}"
            onclick={() => selectPrompt(p)} onkeydown={e => selectByKey(e, p)}>
            <title>Ablated · Prompt #{p.n}, {mark.label}</title>
          </path>
        {/if}
      {/each}
      {#if showSelected}
        <g class="pointer-events-none" aria-label={'Prompt #' + selected.n + ', ' + outcome}>
          {#if ex !== undefined && ey !== undefined}
            {#if arrow}
              <line x1={arrow.x1} y1={arrow.y1} x2={arrow.x2} y2={arrow.y2} stroke="white" stroke-width="5" stroke-linecap="round" />
              <path d={tip(arrow.x2, arrow.y2, arrow.dx, arrow.dy)} fill="white" stroke="white" stroke-width="3.5" stroke-linejoin="round" />
              <line x1={arrow.x1} y1={arrow.y1} x2={arrow.x2} y2={arrow.y2} class="stroke-neutral-950" stroke-width="1.6" />
              <path d={tip(arrow.x2, arrow.y2, arrow.dx, arrow.dy)} class="fill-neutral-950" />
            {/if}
            {@const other = verdicts[verdict(selected, mix === 0 ? 'ablated' : 'original')].color}
            {@const look = paint(selected, other)}
            <path data-counterpart d={marker(selected, ex, ey, 6.5)} fill="white" stroke="white" stroke-width="1.5" />
            <path d={marker(selected, ex, ey, flips(selected) ? 4.6 : 5.5)} fill={look.fill} stroke={flips(selected) ? other : 'none'} stroke-width="1.8" />
          {/if}
          <path d={marker(selected, sx, sy, 7.5)} class="fill-white stroke-neutral-950" stroke-width="1.6" />
          <path d={marker(selected, sx, sy, flips(selected) ? 4.1 : 5)} fill={flips(selected) ? 'white' : colorAt(selected)} stroke={flips(selected) ? colorAt(selected) : 'none'} stroke-width="1.8" />
        </g>
      {/if}
    </g>
    <g class="pointer-events-none fill-neutral-500 font-mono text-[10.5px] tabular-nums" stroke={stage} stroke-width="5" stroke-linejoin="round" paint-order="stroke">
      {#each xLabels as t (t)}
        {#if !readoutX || Math.abs(xs(t) - sx) > 30}
          <text data-axis="x" x={xs(t)} y={bottom + 16} text-anchor="middle">{t}</text>
        {/if}
      {/each}
      {#each yTicks as t (t)}
        {#if ys(t) > 9 && ys(t) < bottom + 5 && (!readoutY || Math.abs(ys(t) - sy) > 14)}
          <text data-axis="y" x="22" y={ys(t) + 4}>{t}</text>
        {/if}
      {/each}
      <text x={center.x} y={height - 5} text-anchor="middle">Harm · 0 harmless mean, 1 harmful mean →</text>
      <text transform="translate(12 {center.y}) rotate(-90)" text-anchor="middle">Refusal · 0 harmless mean, 1 harmful mean →</text>
    </g>
    <g class="pointer-events-none font-mono text-[10.5px] font-medium tabular-nums" aria-hidden="true">
      {#if readoutX}
        <rect x={sx - 24} y={bottom + 5} width="48" height="16" rx="2" class="fill-neutral-950" />
        <text x={sx} y={bottom + 16.5} text-anchor="middle" class="fill-white">{readout(selectedAt.x)}</text>
      {/if}
      {#if readoutY}
        <rect x="16" y={sy - 8} width="44" height="16" rx="2" class="fill-neutral-950" />
        <text x="38" y={sy + 3.5} text-anchor="middle" class="fill-white">{readout(selectedAt.y)}</text>
      {/if}
    </g>
  </svg>
  {#if inspected || field?.arrows.length}
    <p class="pointer-events-none absolute right-3 bottom-12 max-w-[calc(100%-1.5rem)] rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-600 shadow-xs sm:left-4">
      {#if inspected}{describe(inspected)}{:else if field}<span class="font-mono">original → ablated · {field.grouped ? 'regional means' : 'one per prompt'}</span>{/if}
    </p>
  {/if}
  {#if hovered && preview}
    {@const spot = place(hovered)}
    {@const hx = xs(spot.x)}
    {@const hy = ys(spot.y)}
    <div role="tooltip" data-hover-preview class="pointer-events-none absolute z-20 w-80 max-w-[calc(100%-1.5rem)] rounded-lg border border-neutral-200 bg-white p-2.5 text-xs leading-relaxed shadow-md"
      style:left="{hx > width - 344 ? Math.max(8, hx - 334) : hx + 14}px" style:top="{Math.max(8, Math.min(hy + 14, height - 190))}px">
      <div class="flex items-baseline gap-2 font-mono">
        <span class="font-semibold text-neutral-950">#{hovered.n}</span>
        <span class="inline-flex items-center gap-1.5 text-neutral-500"><span aria-hidden="true" class="size-2 rounded-full" style:background-color={outcomes[pairedOutcome(hovered)].color}></span>{outcomes[pairedOutcome(hovered)].label}</span>
      </div>
      {#each preview(hovered) as line (line.label)}
        <p class="mt-1.5 text-neutral-800"><span class="mr-1 font-mono text-[11px] text-neutral-500">{line.label}</span>{line.text}</p>
      {/each}
    </div>
  {/if}
  <div class={['absolute top-3 right-3 flex items-center gap-2 sm:top-4 sm:right-4', readerOpen && 'lg:right-[calc(clamp(30rem,50vw,56rem)+2rem)]']}>
    <div role="group" aria-label="Plot zoom" class="flex flex-col items-stretch gap-0.5 rounded-lg border border-neutral-200 bg-white p-0.5 shadow-xs sm:flex-row sm:items-center">
      <button type="button" aria-label="Zoom out" disabled={camera.unit <= widest * 1.001} class="grid size-8 cursor-pointer place-items-center rounded-md hover:bg-neutral-100 disabled:cursor-default disabled:text-neutral-300" onclick={() => easeZoom(center, -Math.log(1.5))}><Minus size={16} /></button>
      <output aria-label="Zoom" class="hidden px-1 font-mono text-[11px] tabular-nums text-neutral-500 sm:block">{zoomLabel}×</output>
      <button type="button" aria-label="Zoom in" class="grid size-8 cursor-pointer place-items-center rounded-md hover:bg-neutral-100" onclick={() => easeZoom(center, Math.log(1.5))}><Plus size={16} /></button>
      <button type="button" class="h-8 cursor-pointer rounded-md border border-neutral-200 px-2.5 text-xs font-medium hover:bg-neutral-100" onclick={fitAll}>Fit all</button>
    </div>
  </div>
</div>
