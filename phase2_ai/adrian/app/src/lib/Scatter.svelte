<script lang="ts">
  import { scaleLinear } from 'd3-scale'
  import { prompts, type EditedProjection, type Prompt } from './atlas'
  import { outcomes, pairedOutcome } from './outcomes'
  import { text } from './styles'

  let { layer, selected, highlighted, comparisons, onselect }: {
    layer: number
    selected: Prompt
    highlighted: Set<number>
    comparisons?: Map<number, EditedProjection>
    onselect: (p: Prompt) => void
  } = $props()
  let width = $state(900)
  const allStates = $derived([...prompts, ...(comparisons?.values() ?? [])])
  function extent(key: 'ph' | 'pr') {
    const values = allStates.map(p => p[key][layer]!)
    return { min: Math.min(0, ...values), max: Math.max(0, ...values) }
  }
  const harm = $derived(extent('ph'))
  const refusal = $derived(extent('pr'))
  const spanX = $derived(harm.max - harm.min || 1)
  const spanY = $derived(refusal.max - refusal.min || 1)
  const margin = { top: 8, right: 18, bottom: 47, left: 46 }
  // Both axes use the largest common unit that fits every measured state at this layer.
  const unit = $derived(Math.min(Math.max(1, width - margin.left - margin.right - 12) / spanX, 575 / spanY))
  const plotWidth = $derived(spanX * unit + 12)
  const plotHeight = $derived(Math.max(120, spanY * unit) + 72)
  const frameWidth = $derived(plotWidth + margin.left + margin.right)
  const frameHeight = $derived(plotHeight + margin.top + margin.bottom)
  const left = margin.left
  const right = $derived(left + plotWidth)
  const top = margin.top
  const bottom = $derived(top + plotHeight)
  const middleY = $derived((refusal.min + refusal.max) / 2)
  const xs = $derived(scaleLinear([harm.min - 6 / unit, harm.min + spanX + 6 / unit], [left, right]))
  const ys = $derived(scaleLinear([middleY - plotHeight / (2 * unit), middleY + plotHeight / (2 * unit)], [bottom, top]))
  const tickSpacing = $derived(width < 500 ? 58 : 82)
  const activeRadius = $derived(width < 500 ? 3.2 : 4.2)
  const contextRadius = $derived(width < 500 ? 1.7 : 2.8)

  // Draw the highlighted observations last so they can be picked within dense groups.
  const ordered = $derived(highlighted.size
    ? prompts.toSorted((a, b) => Number(highlighted.has(a.n)) - Number(highlighted.has(b.n)))
    : prompts)
  const sx = $derived(xs(selected.ph[layer]!))
  const sy = $derived(ys(selected.pr[layer]!))
  const edited = $derived(comparisons?.get(selected.n))
  const ex = $derived(edited ? xs(edited.ph[layer]!) : undefined)
  const ey = $derived(edited ? ys(edited.pr[layer]!) : undefined)
  const originalAbove = $derived(ey === undefined || sy <= ey)
  const outcome = $derived(outcomes[pairedOutcome(selected)].label)
  function labelX(x: number, halfWidth: number) {
    return Math.max(halfWidth + 3, Math.min(frameWidth - halfWidth - 3, x))
  }
</script>

<div bind:clientWidth={width} class="min-w-0">
  <svg width={frameWidth} height={frameHeight} viewBox="0 0 {frameWidth} {frameHeight}"
    class="mx-auto block max-w-full overflow-visible" role="group" aria-label="Harm and refusal projections">
    {#each xs.ticks(plotWidth / tickSpacing) as t (t)}
      <line x1={xs(t)} x2={xs(t)} y1={top} y2={bottom} class={t === 0 ? 'stroke-neutral-300' : 'stroke-neutral-100'} />
      <text data-axis="x" x={xs(t)} y={bottom + 16} text-anchor="middle" class={text.axis}>{t}</text>
    {/each}
    {#each ys.ticks(plotHeight / tickSpacing) as t (t)}
      <line x1={left} x2={right} y1={ys(t)} y2={ys(t)} class={t === 0 ? 'stroke-neutral-300' : 'stroke-neutral-100'} />
      <text data-axis="y" x={left - 10} y={ys(t) + 4} text-anchor="end" class={text.axis}>{t}</text>
    {/each}

    {#each ordered as p (p.n)}
      {@const active = highlighted.has(p.n)}
      <circle cx={xs(p.ph[layer]!)} cy={ys(p.pr[layer]!)} r={active ? activeRadius : contextRadius}
        fill={outcomes[pairedOutcome(p)].color} fill-opacity={highlighted.size && !active ? 0.52 : 0.92}
        class={['cursor-pointer hover:stroke-neutral-950', active ? 'stroke-neutral-800' : 'stroke-transparent']} stroke-width={active ? 1 : 2}
        role="button" tabindex={p.n === selected.n ? 0 : -1} aria-label="Prompt {p.n}"
        onclick={() => onselect(p)}
        onkeydown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onselect(p) } }}>
        <title>Prompt #{p.n}, {outcomes[pairedOutcome(p)].label}</title>
      </circle>
    {/each}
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
    <text x={(left + right) / 2} y={frameHeight - 4} text-anchor="middle" class="fill-neutral-700 text-xs font-medium">Harm projection</text>
    <text transform="translate(12 {(top + bottom) / 2}) rotate(-90)" text-anchor="middle" class="fill-neutral-700 text-xs font-medium">Refusal projection</text>
  </svg>
</div>
