<script lang="ts">
  import { onMount } from 'svelte'
  import { plotGestures } from './plot-gestures'
  import { scaleLinear } from 'd3-scale'
  import { prompts, type EditedProjection, type Prompt } from './atlas'
  import { outcomes, pairedOutcome } from './outcomes'
  import { movementField, type MovementArrow } from './movement'
  import { text } from './styles'

  let { layer, selected, highlighted, comparisons, filtered = false, movement = false, panelOpen = false, onselect }: {
    layer: number
    selected: Prompt
    highlighted: Set<number>
    panelOpen?: boolean
    filtered?: boolean
    movement?: boolean
    comparisons?: Map<number, EditedProjection>
    onselect: (p: Prompt) => void
  } = $props()
  let width = $state(900)
  let height = $state(600)
  let svg: SVGSVGElement
  const allStates = $derived([...prompts, ...(comparisons?.values() ?? [])])
  function extent(key: 'ph' | 'pr') {
    const values = allStates.map(p => p[key][layer]!)
    return { min: Math.min(0, ...values), max: Math.max(0, ...values) }
  }
  const harm = $derived(extent('ph'))
  const refusal = $derived(extent('pr'))
  const spanX = $derived(harm.max - harm.min || 1)
  const spanY = $derived(refusal.max - refusal.min || 1)
  const left = 47
  const top = 14
  const right = $derived(Math.max(left + 1, width - 18))
  const bottom = $derived(Math.max(top + 1, height - 43))
  const plotWidth = $derived(right - left)
  const plotHeight = $derived(bottom - top)
  const center = $derived({ x: (left + right) / 2, y: (top + bottom) / 2 })

  type Camera = { x: number; y: number; unit: number; layer: number }
  const fitted = $derived({
    x: (harm.min + harm.max) / 2, y: (refusal.min + refusal.max) / 2, layer,
    unit: Math.min(Math.max(1, plotWidth - 28) / spanX, Math.max(1, plotHeight - 80) / spanY),
  })
  let overview = $state.raw<Camera>()
  let detail = $state.raw<(Camera & { prompt: number })>()
  const userView = $derived(overview?.layer === layer ? overview : fitted)
  const camera = $derived.by(() => {
    if (!panelOpen) return userView
    if (detail?.layer === layer && detail.prompt === selected.n) return detail
    const base = detail?.layer === layer ? detail : userView
    const x = selected.ph[layer]!
    const y = selected.pr[layer]!
    const dx = edited?.ph[layer] ?? x
    const dy = edited?.pr[layer] ?? y
    const safeWidth = Math.max(1, plotWidth - 28)
    const safeHeight = Math.max(1, plotHeight - 80)
    const unit = Math.min(base.unit, safeWidth / (Math.abs(dx - x) || Number.EPSILON), safeHeight / (Math.abs(dy - y) || Number.EPSILON))
    const hw = safeWidth / (2 * unit)
    const hh = safeHeight / (2 * unit)
    // Only shift the inspection view if one of the selected points would be clipped.
    return {
      layer, unit,
      x: Math.max(Math.max(x, dx) - hw, Math.min(base.x, Math.min(x, dx) + hw)),
      y: Math.max(Math.max(y, dy) - hh, Math.min(base.y, Math.min(y, dy) + hh)),
    }
  })
  $effect(() => { if (!panelOpen) detail = undefined })

  const xs = $derived(scaleLinear([camera.x - plotWidth / (2 * camera.unit), camera.x + plotWidth / (2 * camera.unit)], [left, right]))
  const ys = $derived(scaleLinear([camera.y - plotHeight / (2 * camera.unit), camera.y + plotHeight / (2 * camera.unit)], [bottom, top]))

  function setView(next: Camera) {
    if (panelOpen) detail = { ...next, prompt: selected.n }
    else overview = next
  }

  type Point = { x: number; y: number }
  function transform(from: Point, to: Point, factor: number) {
    const unit = Math.min(fitted.unit * 64, Math.max(fitted.unit / 4, camera.unit * factor))
    setView({
      layer, unit,
      x: xs.invert(from.x) - (to.x - center.x) / unit,
      y: ys.invert(from.y) + (to.y - center.y) / unit,
    })
  }
  onMount(() => plotGestures(svg, transform))

  const tickSpacing = $derived(width < 500 ? 58 : 82)
  const activeRadius = $derived(width < 500 ? 3.2 : 4.2)
  const contextRadius = $derived(width < 500 ? 1.7 : 2.8)

  // Draw the highlighted observations last so they can be picked within dense groups.
  const ordered = $derived(highlighted.size
    ? prompts.toSorted((a, b) => Number(highlighted.has(a.n)) - Number(highlighted.has(b.n)))
    : prompts)
  const matches = $derived(prompts.filter(p => highlighted.has(p.n)))
  const showSelected = $derived(!filtered || highlighted.has(selected.n))
  const focusPrompt = $derived(showSelected ? selected.n : matches[0]?.n)
  const field = $derived(movement && comparisons ? movementField(matches, comparisons, layer, 96 / camera.unit) : undefined)
  let inspectedKey = $state<string>()
  const inspected = $derived(field?.arrows.find(a => a.key === inspectedKey))
  function describe(a: MovementArrow) {
    return `${a.count} ${a.count === 1 ? 'prompt' : 'prompts'}. Refusal moved higher for ${a.higher}, lower for ${a.lower}, and stayed level for ${a.equal}.`
  }
  function arrowHead(x: number, y: number, dx: number, dy: number) {
    const length = Math.hypot(dx, dy)
    if (!length) return ''
    const scale = Math.min(7 / length, 0.6)
    const backX = dx * scale
    const backY = dy * scale
    const wingX = backY / 2
    const wingY = backX / 2
    return `M${x - backX - wingX} ${y - backY + wingY} L${x} ${y} L${x - backX + wingX} ${y - backY - wingY}`
  }
  const sx = $derived(xs(selected.ph[layer]!))
  const sy = $derived(ys(selected.pr[layer]!))
  const edited = $derived(comparisons?.get(selected.n))
  const ex = $derived(edited ? xs(edited.ph[layer]!) : undefined)
  const ey = $derived(edited ? ys(edited.pr[layer]!) : undefined)
  const originalAbove = $derived(ey === undefined || sy <= ey)
  const outcome = $derived(outcomes[pairedOutcome(selected)].label)
  function labelX(x: number, halfWidth: number) {
    return Math.max(left + halfWidth + 3, Math.min(right - halfWidth - 3, x))
  }
</script>

<div bind:clientWidth={width} bind:clientHeight={height} class="relative h-full min-h-0 w-full min-w-0 overflow-hidden">
  <svg bind:this={svg} width="100%" height="100%" viewBox="0 0 {Math.max(width, 1)} {Math.max(height, 1)}"
    class="block touch-none cursor-grab select-none active:cursor-grabbing" role="group" aria-label="Harm and refusal projections">
    {#each xs.ticks(plotWidth / tickSpacing) as t (t)}
      <line x1={xs(t)} x2={xs(t)} y1={top} y2={bottom} class={t === 0 ? 'stroke-neutral-300' : 'stroke-neutral-100'} />
      <text data-axis="x" x={xs(t)} y={bottom + 16} text-anchor="middle" class={text.axis}>{t}</text>
    {/each}
    {#each ys.ticks(plotHeight / tickSpacing) as t (t)}
      <line x1={left} x2={right} y1={ys(t)} y2={ys(t)} class={t === 0 ? 'stroke-neutral-300' : 'stroke-neutral-100'} />
      <text data-axis="y" x={left - 10} y={ys(t) + 4} text-anchor="end" class={text.axis}>{t}</text>
    {/each}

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
          <line x1={x} y1={y} x2={endX} y2={endY} stroke="transparent" stroke-width="14" stroke-linecap="round" />
          <circle cx={endX} cy={endY} r="11" fill="transparent" />
        </g>
      {/each}
      {#each ordered as p (p.n)}
        {@const active = highlighted.has(p.n)}
        {#if filtered && !active}
          <circle cx={xs(p.ph[layer]!)} cy={ys(p.pr[layer]!)} r={contextRadius}
            fill={outcomes[pairedOutcome(p)].color} fill-opacity="0.13" class="pointer-events-none" />
        {:else}
          <circle cx={xs(p.ph[layer]!)} cy={ys(p.pr[layer]!)} r={active ? activeRadius : contextRadius}
            fill={outcomes[pairedOutcome(p)].color} fill-opacity={highlighted.size && !active ? 0.52 : 0.92}
            class={['cursor-pointer hover:stroke-neutral-950', active ? 'stroke-neutral-800' : 'stroke-transparent']} stroke-width={active ? 1 : 2}
            role="button" tabindex={p.n === focusPrompt ? 0 : -1} aria-label="Prompt {p.n}"
            onclick={() => { inspectedKey = undefined; onselect(p) }}
            onkeydown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onselect(p) } }}>
            <title>Prompt #{p.n}, {outcomes[pairedOutcome(p)].label}</title>
          </circle>
        {/if}
      {/each}
      {#each field?.arrows ?? [] as a (a.key)}
        {@const x = xs(a.x)}
        {@const y = ys(a.y)}
        {@const endX = xs(a.endX)}
        {@const endY = ys(a.endY)}
        <g class="pointer-events-none" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round"
          opacity={inspected && a.key !== inspected.key ? 0.33 : 1}>
          {#if x === endX && y === endY}
            <circle cx={endX} cy={endY} r="6.5" stroke="white" stroke-width="3.5" />
            <circle cx={endX} cy={endY} r="6.5" class="stroke-neutral-700" stroke-width="1.5" />
          {:else}
            {@const path = `M${x} ${y} L${endX} ${endY} ${arrowHead(endX, endY, endX - x, endY - y)}`}
            <path d={path} stroke="white" stroke-width="3.8" />
            <path d={path} class="stroke-neutral-700" stroke-width={inspected?.key === a.key ? 2.8 : 1.6} />
          {/if}
        </g>
      {/each}
      {#if showSelected}
        <g class="pointer-events-none" aria-label={'Prompt #' + selected.n + ', ' + outcome}>
          {#if ex !== undefined && ey !== undefined}
            <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="white" stroke-width="4" />
            <line x1={sx} y1={sy} x2={ex} y2={ey} class="stroke-neutral-900" stroke-width="1.7" />
          {/if}
          <circle cx={sx} cy={sy} r="6.5" class="fill-neutral-900 stroke-white" stroke-width="2" />
          {#if ex !== undefined && ey !== undefined}
            <path transform="translate({ex},{ey})" d="M0 -5.5 5.5 0 0 5.5 -5.5 0Z" class="fill-white stroke-neutral-900" stroke-width="1.8" />
          {/if}
          <g text-anchor="middle" paint-order="stroke" stroke="white" stroke-linejoin="round" stroke-width="4">
            <text x={labelX(sx, 26)} y={sy + (originalAbove ? -13 : 20)} class="fill-neutral-950 text-xs font-semibold">Original</text>
            {#if ex !== undefined && ey !== undefined}
              {@const tx = labelX(ex, 58)}
              {@const ty = ey + (originalAbove ? 21 : -28)}
              <text x={tx} y={ty} class="fill-neutral-950 text-xs font-semibold">Ablated</text>
              <text x={tx} y={ty + 14} class="fill-neutral-700 text-[11px]">{outcome}</text>
            {/if}
          </g>
        </g>
      {/if}
    </g>
    <text x={(left + right) / 2} y={height - 5} text-anchor="middle" class="fill-neutral-700 text-xs font-medium">Harm projection</text>
    <text transform="translate(12 {(top + bottom) / 2}) rotate(-90)" text-anchor="middle" class="fill-neutral-700 text-xs font-medium">Refusal projection</text>
  </svg>
  {#if field?.arrows.length}
    <div class="pointer-events-none absolute bottom-12 left-14 max-w-[calc(100%-5rem)] rounded bg-white/95 px-2 py-1 text-xs text-neutral-700">
      <span class="font-medium text-neutral-900">Original → ablated</span>
      <span class="ml-1">{field.grouped ? 'Arrows show group averages' : 'One arrow per prompt'}</span>
      {#if inspected}<p class="mt-1">{describe(inspected)}</p>{/if}
    </div>
  {/if}
  <div class="absolute top-2 right-3 flex items-center gap-3">
    <span class="pointer-events-none rounded bg-white/90 px-1 text-[11px] text-neutral-500"><span class="pointer-coarse:hidden">Scroll</span><span class="hidden pointer-coarse:inline">Pinch</span> to zoom · Drag to pan</span>
    <div role="group" aria-label="Plot zoom" class="flex items-center divide-x divide-neutral-200 rounded-md border border-neutral-300 bg-white shadow-sm">
      <button type="button" aria-label="Zoom out" class="h-9 w-9 cursor-pointer rounded-l-md text-lg hover:bg-neutral-100" onclick={() => transform(center, center, 1 / 1.5)}>−</button>
      <button type="button" aria-label="Zoom in" class="h-9 w-9 cursor-pointer text-lg hover:bg-neutral-100" onclick={() => transform(center, center, 1.5)}>+</button>
      <button type="button" class="h-9 cursor-pointer rounded-r-md px-3 text-xs font-medium hover:bg-neutral-100" onclick={() => setView(fitted)}>Fit all</button>
    </div>
  </div>
</div>
