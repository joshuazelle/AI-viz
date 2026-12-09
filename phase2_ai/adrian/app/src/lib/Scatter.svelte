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
  const height = $derived(Math.min(525, Math.max(275, width * 0.41)))
  const margin = { top: 16, right: 24, bottom: 40, left: 44 }
  const points = $derived(prompts.map(p => ({
    p, x: p.ph[layer]!, y: p.pr[layer]!, color: outcomes[pairedOutcome(p)].color, active: highlighted.has(p.n),
  })))
  // Highlighted observations must remain clickable even where multiple prompts share coordinates.
  const ordered = $derived(highlighted.size ? points.toSorted((a, b) => Number(a.active) - Number(b.active)) : points)
  const edited = $derived(comparisons?.get(selected.n))
  const ex = $derived(edited?.ph[layer])
  const ey = $derived(edited?.pr[layer])
  const allStates = $derived([...prompts, ...(comparisons?.values() ?? [])])
  function axis(key: 'ph' | 'pr', range: [number, number]) {
    const values = allStates.map(p => p[key][layer]!)
    return scaleLinear().domain([Math.min(0, ...values), Math.max(0, ...values)]).nice().range(range)
  }
  const xs = $derived(axis('ph', [margin.left, width - margin.right]))
  const ys = $derived(axis('pr', [height - margin.bottom, margin.top]))
  const sx = $derived(xs(selected.ph[layer]!))
  const sy = $derived(ys(selected.pr[layer]!))
</script>

<div bind:clientWidth={width} class="min-w-0">
  <svg viewBox="0 0 {Math.max(width, 1)} {height}" class="block w-full" role="group" aria-label="Harm and refusal projections">
    {#each xs.ticks(width < 450 ? 5 : 8) as t (t)}
      <line x1={xs(t)} x2={xs(t)} y1={margin.top} y2={height - margin.bottom} class={t === 0 ? 'stroke-neutral-300' : 'stroke-neutral-100'} />
      <text x={xs(t)} y={height - margin.bottom + 16} text-anchor="middle" class={text.axis}>{t}</text>
    {/each}
    {#each ys.ticks(6) as t (t)}
      <line x1={margin.left} x2={width - margin.right} y1={ys(t)} y2={ys(t)} class={t === 0 ? 'stroke-neutral-300' : 'stroke-neutral-100'} />
      <text x={margin.left - 7} y={ys(t) + 4} text-anchor="end" class={text.axis}>{t}</text>
    {/each}
    {#each ordered as d (d.p.n)}
      <circle cx={xs(d.x)} cy={ys(d.y)} r={d.active ? 4.5 : 3.2} fill={d.color} fill-opacity={highlighted.size && !d.active ? 0.17 : 0.82}
        stroke={d.active ? 'currentColor' : 'transparent'} stroke-width={d.active ? 1 : 2}
        class="cursor-pointer hover:stroke-neutral-950" role="button" tabindex="-1" aria-label="Prompt {d.p.n}" onclick={() => onselect(d.p)}
        onkeydown={e => { if (e.key === 'Enter' || e.key === ' ') onselect(d.p) }}>
        <title>Prompt #{d.p.n}, {outcomes[pairedOutcome(d.p)].label}</title>
      </circle>
    {/each}
    <g class="pointer-events-none" aria-hidden="true">
      {#if ex !== undefined && ey !== undefined}
        <line x1={sx} y1={sy} x2={xs(ex)} y2={ys(ey)} stroke="white" stroke-width="4" />
        <line x1={sx} y1={sy} x2={xs(ex)} y2={ys(ey)} class="stroke-neutral-900" stroke-width="1.5" />
        <path transform="translate({xs(ex)},{ys(ey)})" d="M0 -7 7 0 0 7 -7 0Z" fill="white" stroke="currentColor" stroke-width="2" />
      {/if}
      <circle cx={sx} cy={sy} r="7" stroke="white" stroke-width="4" fill="none" />
      <circle cx={sx} cy={sy} r="7" stroke="currentColor" stroke-width="2" fill="none" />
    </g>
    <text x={(margin.left + width - margin.right) / 2} y={height - 5} text-anchor="middle" class="fill-neutral-700 text-xs">Harm projection</text>
    <text transform="translate(12 {(margin.top + height - margin.bottom) / 2}) rotate(-90)" text-anchor="middle" class="fill-neutral-700 text-xs">Refusal projection</text>
  </svg>
</div>
