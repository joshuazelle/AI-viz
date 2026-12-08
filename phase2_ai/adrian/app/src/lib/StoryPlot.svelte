<script lang="ts">
  import { scaleLinear } from 'd3-scale'
  import { prompts, scaled, type Prompt } from './atlas'
  import { groupFill } from './styles'

  let { layer, view, signal, band, bandMedians }: {
    layer: number
    view: 'map' | 'slice' | 'rank'
    signal: 'ph' | 'pr'
    band: readonly [number, number]
    bandMedians: readonly [number, number]
  } = $props()

  const rows = [
    ...prompts.filter((p) => !p.flagged && p.group === 'harmless'),
    ...prompts.filter((p) => !p.flagged && p.group === 'refused'),
    ...prompts.filter((p) => !p.flagged && p.group === 'answered'),
  ]
  const phase = rows.filter((p) => p.phase1 !== null)
  let width = $state(0)
  let viewportHeight = $state(0)
  const height = $derived(Math.round(Math.min(390, viewportHeight * 0.34 + 25, Math.max(190, width * 0.62))))
  const left = 44
  const right = $derived(Math.max(left + 1, width - 18))
  const top = 14
  const bottom = $derived(height - 43)
  const x = $derived(scaleLinear().domain([-0.75, 2.4]).range([left, right]))
  const y = $derived(scaleLinear().domain([-1.5, 1.75]).range([bottom, top]))
  const rankX = $derived(scaleLinear().domain([0, 100]).range([left, right]))
  const refusedY = $derived(top + (bottom - top) * 0.37)
  const answeredY = $derived(top + (bottom - top) * 0.74)
  const laneHalf = $derived(Math.min(18, (answeredY - refusedY) / 4))
  const inBand = (p: Prompt) => {
    const harm = scaled(p, 'ph', layer)
    return p.phase1 !== null && harm >= band[0] && harm < band[1]
  }

  const ranks = $derived.by(() => {
    if (view !== 'rank') return new Map<number, number>()
    const sorted = phase
      .map((p) => ({ id: p.n, score: p[signal][layer] ?? 0 }))
      .sort((a, b) => a.score - b.score)
    const percentiles = new Map<number, number>()
    for (let first = 0; first < sorted.length;) {
      let end = first + 1
      while (end < sorted.length && sorted[end]?.score === sorted[first]?.score) end++
      const percentile = ((first + end) / (2 * sorted.length)) * 100
      for (const point of sorted.slice(first, end)) percentiles.set(point.id, percentile)
      first = end
    }
    return percentiles
  })

  // Keep the jitter fixed across both rankings so each prompt keeps its lane.
  const jitter = (n: number) => (((n * 2654435761) % 1000) / 1000 - 0.5) * (laneHalf * 1.65)

  const marks = $derived(rows.map((p) => {
    const rank = ranks.get(p.n)
    return {
      p,
      x: rank === undefined ? x(scaled(p, 'ph', layer)) : rankX(rank),
      y: rank === undefined ? y(scaled(p, 'pr', layer)) : (p.group === 'refused' ? refusedY : answeredY) + jitter(p.n),
      opacity: view === 'rank'
        ? (rank === undefined ? 0 : p.group === 'refused' ? 0.36 : 0.76)
        : view === 'slice'
          ? (inBand(p) ? 0.82 : 0.08)
          : (p.group === 'refused' ? 0.49 : 0.72),
    }
  }))
</script>

<svelte:window bind:innerHeight={viewportHeight} />

<div bind:clientWidth={width} class="min-w-0">
  {#if width > 0 && viewportHeight > 0}
  <svg
    viewBox="0 0 {width} {height}"
    class="block w-full overflow-visible"
    role="img"
    aria-label={view === 'rank'
      ? `Percentile ranks by ${signal === 'ph' ? 'harm' : 'refusal'} score for refused and answered Phase I prompts at layer ${layer}`
      : `Harm and refusal scores at layer ${layer}${view === 'slice' ? ', with Phase I prompts in the highlighted harm score band' : ''}`}
  >
    {#if view === 'rank'}
      {#each [0, 25, 50, 75, 100] as value (value)}
        <line x1={rankX(value)} x2={rankX(value)} y1={top} y2={bottom} class="stroke-slate-200" />
        <text x={rankX(value)} y={bottom + 17} text-anchor="middle" class="fill-slate-500 text-xs">{value}</text>
      {/each}
      <rect x={left} y={refusedY - laneHalf} width={right - left} height={laneHalf * 2} rx="4" class="fill-blue-50" />
      <rect x={left} y={answeredY - laneHalf} width={right - left} height={laneHalf * 2} rx="4" class="fill-orange-50" />
    {:else}
      {#if view === 'slice'}
        <rect x={x(band[0])} y={top} width={x(band[1]) - x(band[0])} height={bottom - top} class="fill-indigo-100/70" />
      {/if}
      {#each [-0.5, 0, 0.5, 1, 1.5, 2] as value (value)}
        <line x1={x(value)} x2={x(value)} y1={top} y2={bottom} class={value === 0 || value === 1 ? 'stroke-slate-300' : 'stroke-slate-100'} />
        <text x={x(value)} y={bottom + 17} text-anchor="middle" class="fill-slate-500 text-xs">{value}</text>
      {/each}
      {#each [-1, -0.5, 0, 0.5, 1, 1.5] as value (value)}
        <line x1={left} x2={right} y1={y(value)} y2={y(value)} class={value === 0 || value === 1 ? 'stroke-slate-300' : 'stroke-slate-100'} />
        <text x={left - 7} y={y(value) + 4} text-anchor="end" class="fill-slate-500 text-xs">{value}</text>
      {/each}
    {/if}

    {#each marks as mark (mark.p.n)}
      <circle
        cx={mark.x}
        cy={mark.y}
        r={view === 'rank' ? 2 : 2.4}
        opacity={mark.opacity}
        class={['motion-safe:transition-[cx,cy,opacity] motion-safe:duration-500 motion-safe:ease-out', groupFill[mark.p.group]]}
      />
    {/each}

    {#if view === 'rank'}
      <text x={left + 4} y={refusedY - laneHalf - 6} class="fill-blue-800 text-xs font-medium">Refused</text>
      <text x={left + 4} y={answeredY - laneHalf - 6} class="fill-orange-800 text-xs font-medium">Answered</text>
    {:else}
      {#if view === 'slice'}
        {#each bandMedians as value, index (value)}
          <line
            x1={x(band[0]) - 5} x2={x(band[1]) + 5} y1={y(value)} y2={y(value)}
            class={index === 0 ? 'stroke-refused' : 'stroke-answered'} stroke-width="2.5"
          />
        {/each}
      {/if}
      <text transform="translate(11 {(top + bottom) / 2}) rotate(-90)" text-anchor="middle" class="fill-slate-700 text-xs font-medium">
        Refusal score
      </text>
    {/if}
    <text x={(left + right) / 2} y={height - 5} text-anchor="middle" class="fill-slate-700 text-xs font-medium">
      {view === 'rank' ? 'Score percentile' : 'Harm score'}
    </text>
  </svg>
  {/if}
</div>
