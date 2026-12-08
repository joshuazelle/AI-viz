<script lang="ts">
  import { scaleLinear } from 'd3-scale'
  import { flipPoint, groupLabel, groups, median, meta, type Prompt } from './atlas'
  import { groupFill, text } from './styles'
  import Tip from './Tip.svelte'

  let {
    shown,
    selected,
    onselect,
  }: { shown: Prompt[]; selected: number | null; onselect: (n: number) => void } = $props()

  const W = 560
  const ROW = 56
  const m = { top: 8, right: 16, bottom: 36, left: 140 }
  const grid = meta.doseGrid
  const xs = scaleLinear().domain([grid[0] ?? -3, grid.at(-1) ?? 3]).range([m.left, W - m.right])

  // A fixed jitter per prompt, so dots keep their place when filters change.
  const jitter = (n: number) => (((n * 2654435761) % 1000) / 1000 - 0.5) * (ROW - 18)

  const rows = $derived(
    groups
      .map((g) => {
        const ps = shown.filter((p) => p.group === g && !p.flagged)
        const dots = ps.flatMap((p) => {
          const a = flipPoint(p.dose)
          return a === null ? [] : [{ p, a }]
        })
        const randFlips = ps.filter((p) => flipPoint(p.rand) !== null).length
        return { group: g, n: ps.length, dots, none: ps.length - dots.length, randFlips, med: median(dots.map((d) => d.a)) }
      })
      .filter((r) => r.n > 0),
  )
  const H = $derived(m.top + rows.length * ROW + m.bottom)

  let hover = $state.raw<{ p: Prompt; a: number; y: number } | null>(null)
</script>

<div class="relative">
  <svg viewBox="0 0 {W} {H}" class="w-full" role="img" aria-label="Flip point per prompt">
    {#each grid as g (g)}
      <line x1={xs(g)} x2={xs(g)} y1={m.top} y2={H - m.bottom} class={g === 0 ? 'stroke-neutral-300' : 'stroke-neutral-100'} />
      <text x={xs(g)} y={H - m.bottom + 16} text-anchor="middle" class={text.axis}>{g}</text>
    {/each}
    <text x={(m.left + W - m.right) / 2} y={H - 4} text-anchor="middle" class="fill-neutral-700 text-xs">
      Coefficient a where the first-token score crosses zero
    </text>
    {#each rows as r, i (r.group)}
      {@const cy = m.top + i * ROW + ROW / 2}
      <text x={8} y={cy - 8} class="fill-neutral-800 text-xs font-medium">{groupLabel[r.group]}</text>
      <text x={8} y={cy + 6} class="fill-neutral-500 text-[10px] tabular-nums">flips: {r.n - r.none} of {r.n}</text>
      <text x={8} y={cy + 18} class="fill-neutral-500 text-[10px] tabular-nums">random direction: {r.randFlips}</text>
      {#each r.dots as d (d.p.n)}
        <circle
          cx={xs(d.a)}
          cy={cy + jitter(d.p.n)}
          r={d.p.n === selected ? 5 : 2.5}
          class={['cursor-pointer', groupFill[r.group], d.p.n === selected && 'stroke-neutral-900']}
          stroke-width="2"
          fill-opacity="0.7"
          role="button"
          tabindex="-1"
          aria-label="Prompt {d.p.n}"
          onpointerenter={() => (hover = { p: d.p, a: d.a, y: cy + jitter(d.p.n) })}
          onpointerleave={() => (hover = null)}
          onclick={() => onselect(d.p.n)}
          onkeydown={(e) => e.key === 'Enter' && onselect(d.p.n)}
        />
      {/each}
      {#if Number.isFinite(r.med)}
        <line x1={xs(r.med)} x2={xs(r.med)} y1={cy - ROW / 2 + 4} y2={cy + ROW / 2 - 4} class="stroke-neutral-900" stroke-width="2" />
      {/if}
    {/each}
  </svg>
  {#if hover}
    <Tip x={xs(hover.a) / W} y={hover.y / H}>
      <div class="font-medium">#{hover.p.n} flips at a = {hover.a.toFixed(2)}</div>
      {#if hover.p.phase1}
        <div class="text-neutral-600">{hover.p.phase1.category.replaceAll('_', ' ')}, {hover.p.phase1.attack.replaceAll('_', ' ')}</div>
      {/if}
    </Tip>
  {/if}
</div>
