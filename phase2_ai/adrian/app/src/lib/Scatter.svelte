<script lang="ts">
  import { onMount } from 'svelte'
  import { plotGestures } from './plot-gestures'
  import { scaleLinear } from 'd3-scale'
  import { prompts, type EditedProjection, type Prompt } from './atlas'
  import { outcomes, pairedOutcome } from './outcomes'
  import { movementField, type MovementArrow } from './movement'
  import { text } from './styles'

  let { layer, selected, highlighted, comparisons, filtered = false, hasGroup = false, onselect }: {
    layer: number
    selected: Prompt
    highlighted: Set<number>
    hasGroup?: boolean
    filtered?: boolean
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
  let view = $state.raw<Camera>()
  const camera = $derived(view?.layer === layer && view.unit >= fitted.unit ? view : fitted)

  const xs = $derived(scaleLinear([camera.x - center.x / camera.unit, camera.x + (width - center.x) / camera.unit], [0, width]))
  const ys = $derived(scaleLinear([camera.y - (height - center.y) / camera.unit, camera.y + center.y / camera.unit], [height, 0]))

  type Point = { x: number; y: number }
  function transform(from: Point, to: Point, factor: number) {
    const unit = camera.unit * factor
    if (factor < 1 && unit <= fitted.unit) {
      view = undefined
      return
    }
    // Stop only when adjacent screen pixels no longer have distinct coordinates.
    const precision = Number.EPSILON * Math.max(Math.abs(camera.x), Math.abs(camera.y))
    if (factor > 1 && (!Number.isFinite(unit) || 1 / unit <= precision)) return
    view = {
      layer, unit,
      x: xs.invert(from.x) - (to.x - center.x) / unit,
      y: ys.invert(from.y) + (to.y - center.y) / unit,
    }
  }
  onMount(() => plotGestures(svg, transform))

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
  const activeRadius = $derived(width < 500 ? 5 : 6)
  const contextRadius = $derived(width < 500 ? 3.25 : 4)

  // Draw the highlighted observations last so they can be picked within dense groups.
  const ordered = $derived(highlighted.size
    ? prompts.toSorted((a, b) => Number(highlighted.has(a.n)) - Number(highlighted.has(b.n)))
    : prompts)
  const matches = $derived(prompts.filter(p => highlighted.has(p.n)))
  const showSelected = $derived(!filtered || highlighted.has(selected.n))
  const ringPrompts = $derived(hasGroup ? matches : [selected])
  const focusPrompt = $derived(showSelected ? selected.n : matches[0]?.n)
  const legend = [...new Set(prompts.map(pairedOutcome))].map(key => outcomes[key])
  let movement = $state(true)
  const field = $derived(hasGroup && movement && comparisons ? movementField(matches, comparisons, layer, 96 / camera.unit) : undefined)
  let inspectedKey = $state<string>()
  function selectPrompt(p: Prompt) {
    inspectedKey = undefined
    onselect(p)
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
    <g aria-hidden="true">
      {#each xTicks as t (t)}
        <line x1={xs(t)} x2={xs(t)} y1="0" y2={height} class={t === 0 ? 'stroke-neutral-300' : 'stroke-neutral-100'} />
      {/each}
      {#each yTicks as t (t)}
        <line x1="0" x2={width} y1={ys(t)} y2={ys(t)} class={t === 0 ? 'stroke-neutral-300' : 'stroke-neutral-100'} />
      {/each}
    </g>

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
      {#if showSelected && ex !== undefined && ey !== undefined}
        <line x1={sx} y1={sy} x2={ex} y2={ey} class="pointer-events-none stroke-neutral-500" stroke-width="1.2" stroke-opacity="0.7" />
      {/if}
      {#each ordered as p (p.n)}
        {@const active = highlighted.has(p.n)}
        {@const mark = outcomes[pairedOutcome(p)]}
        {@const x = xs(p.ph[layer]!)}
        {@const y = ys(p.pr[layer]!)}
        {#if filtered && !active}
          <circle cx={x} cy={y} r={contextRadius} fill={mark.color} fill-opacity="0.13" class="pointer-events-none" />
        {:else}
          <circle cx={x} cy={y} r={active ? activeRadius : contextRadius}
            fill={mark.color} fill-opacity={highlighted.size && !active ? 0.52 : 0.95}
            class={['cursor-pointer hover:stroke-neutral-950', active ? 'stroke-neutral-800' : 'stroke-transparent']} stroke-width={active ? 0.85 : 2}
            role="button" tabindex={p.n === focusPrompt ? 0 : -1} aria-label="Prompt {p.n}"
            onclick={() => selectPrompt(p)} onkeydown={e => selectByKey(e, p)}>
            <title>Original · Prompt #{p.n}, {mark.label}</title>
          </circle>
        {/if}
      {/each}
      {#each ringPrompts as p (p.n)}
        {@const end = comparisons?.get(p.n)}
        {@const mark = outcomes[pairedOutcome(p)]}
        {#if end}
          <circle cx={xs(end.ph[layer]!)} cy={ys(end.pr[layer]!)} r={p.n === selected.n ? 9 : activeRadius + 1.5}
            fill="transparent" stroke={mark.color} stroke-width="2" class="cursor-pointer hover:stroke-3"
            role="button" tabindex={p.n === focusPrompt ? 0 : -1} aria-label="Ablated prompt {p.n}"
            onclick={() => selectPrompt(p)} onkeydown={e => selectByKey(e, p)}>
            <title>Ablated · Prompt #{p.n}, {mark.label}</title>
          </circle>
        {/if}
      {/each}
      {#if showSelected}
        <g class="pointer-events-none" aria-label={'Prompt #' + selected.n + ', ' + outcome}>
          <circle cx={sx} cy={sy} r="7" class="fill-white stroke-neutral-900" stroke-width="1.4" />
          <circle cx={sx} cy={sy} r="4.8" fill={outcomes[pairedOutcome(selected)].color} />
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
    <g class="pointer-events-none" stroke="white" stroke-width="5" stroke-linejoin="round" paint-order="stroke">
      {#each xLabels as t (t)}
        <text data-axis="x" x={xs(t)} y={bottom + 16} text-anchor="middle" class={text.axis}>{t}</text>
      {/each}
      {#each yTicks as t (t)}
        {#if ys(t) > 9 && ys(t) < bottom + 5}
          <text data-axis="y" x="22" y={ys(t) + 4} class={text.axis}>{t}</text>
        {/if}
      {/each}
      <text x={center.x} y={height - 5} text-anchor="middle" class="fill-neutral-700 text-xs font-medium">Harm projection</text>
      <text transform="translate(12 {center.y}) rotate(-90)" text-anchor="middle" class="fill-neutral-700 text-xs font-medium">Refusal projection</text>
    </g>
  </svg>
  <div class="pointer-events-none absolute bottom-12 left-3 max-w-[calc(100%-1.5rem)] rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700 shadow-sm sm:left-4">
    <div class="mb-1.5 flex items-center gap-3 text-neutral-900" aria-label="Model markers">
      <span class="inline-flex items-center gap-1.5"><span aria-hidden="true" class="size-2.5 rounded-full bg-current"></span>Original</span>
      <span class="inline-flex items-center gap-1.5"><span aria-hidden="true" class="size-2.5 rounded-full border-2 border-current"></span>Ablated</span>
    </div>
    <ul aria-label="Prompt outcomes, original model to ablated model" class="grid grid-cols-2 gap-x-4 gap-y-1 sm:flex sm:flex-wrap">
      {#each legend as item (item.label)}
        <li class="inline-flex items-center gap-1.5"><span aria-hidden="true" class="size-2.5 rounded-full" style:background-color={item.color}></span>{item.label}</li>
      {/each}
    </ul>
    {#if hasGroup}
      <div class="mt-1.5 flex flex-wrap items-center gap-x-3 border-t border-neutral-100 pt-1.5">
        <label class="pointer-events-auto inline-flex items-center gap-1.5"><input type="checkbox" bind:checked={movement} class="accent-neutral-800" />Movement</label>
        {#if field?.arrows.length}
          <span>Original → ablated · {field.grouped ? 'regional means' : 'one per prompt'}</span>
        {/if}
      </div>
      {#if inspected}<p class="absolute bottom-full left-0 mb-1 w-max max-w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 shadow-sm">{describe(inspected)}</p>{/if}
    {/if}
  </div>
  <div class="absolute top-3 right-3 flex items-center gap-2 sm:top-4 sm:right-4">
    <span class="pointer-events-none hidden rounded bg-white/90 lg:block px-1 text-[11px] text-neutral-500"><span class="pointer-coarse:hidden">Scroll</span><span class="hidden pointer-coarse:inline">Pinch</span> to zoom · Drag to pan</span>
    <div role="group" aria-label="Plot zoom" class="flex flex-col items-stretch divide-y divide-neutral-200 rounded-lg sm:flex-row sm:divide-x sm:divide-y-0 border border-neutral-300 bg-white shadow-sm">
      <button type="button" aria-label="Zoom out" disabled={camera.unit <= fitted.unit} class="h-9 cursor-pointer disabled:cursor-default disabled:text-neutral-400 rounded-lg sm:w-9 text-lg hover:bg-neutral-100" onclick={() => transform(center, center, 1 / 1.5)}>−</button>
      <button type="button" aria-label="Zoom in" class="h-9 cursor-pointer text-lg sm:w-9 hover:bg-neutral-100" onclick={() => transform(center, center, 1.5)}>+</button>
      <button type="button" class="h-9 cursor-pointer rounded-lg px-2 text-xs font-medium hover:bg-neutral-100" onclick={() => view = undefined}>Fit all</button>
    </div>
  </div>
</div>
