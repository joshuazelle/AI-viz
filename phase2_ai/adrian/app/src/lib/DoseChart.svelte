<script lang="ts">
  import { scaleLinear } from 'd3-scale'
  import { line } from 'd3-shape'
  import { groupLabel, groups, median, meta, type Group, type Prompt } from './atlas'
  import { groupStroke, text } from './styles'
  import Tip from './Tip.svelte'

  let { shown, selected }: { shown: Prompt[]; selected: Prompt | null } = $props()

  const W = 560
  const H = 300
  const m = { top: 12, right: 16, bottom: 40, left: 44 }
  const grid = meta.doseGrid

  const medians = $derived(
    groups
      .map((g) => {
        const ps = shown.filter((p) => p.group === g && !p.flagged)
        const at = (key: 'dose' | 'rand') => grid.map((_, i) => median(ps.map((p) => p[key][i] ?? 0)))
        return { group: g, n: ps.length, real: at('dose'), random: at('rand') }
      })
      .filter((c) => c.n > 0),
  )

  const xs = scaleLinear().domain([grid[0] ?? -3, grid.at(-1) ?? 3]).range([m.left, W - m.right])
  const ys = $derived.by(() => {
    const all = medians.flatMap((c) => [...c.real, ...c.random]).concat(selected ? [...selected.dose, ...selected.rand] : [])
    const lo = Math.min(-2, ...all)
    const hi = Math.max(2, ...all)
    return scaleLinear().domain([lo, hi]).nice().range([H - m.bottom, m.top])
  })
  const path = $derived(
    line<number>()
      .x((_, i) => xs(grid[i] ?? 0))
      .y((v) => ys(v)),
  )

  let hover = $state<number | null>(null)

  function indexAt(e: PointerEvent): number {
    const box = (e.currentTarget as SVGElement).getBoundingClientRect()
    const a = xs.invert(((e.clientX - box.left) / box.width) * W)
    let best = 0
    grid.forEach((g, i) => {
      if (Math.abs(g - a) < Math.abs((grid[best] ?? 0) - a)) best = i
    })
    return best
  }

  const label = (g: Group) => groupLabel[g]
</script>

<div class="relative">
  <svg
    viewBox="0 0 {W} {H}"
    class="w-full"
    role="img"
    aria-label="Refusal score against added amount of the refusal direction"
    onpointermove={(e) => (hover = indexAt(e))}
    onpointerleave={() => (hover = null)}
  >
    {#each ys.ticks(6) as t (t)}
      <line x1={m.left} x2={W - m.right} y1={ys(t)} y2={ys(t)} class="stroke-neutral-100" />
      <text x={m.left - 8} y={ys(t) + 4} text-anchor="end" class={text.axis}>{t}</text>
    {/each}
    <line x1={m.left} x2={W - m.right} y1={ys(0)} y2={ys(0)} class="stroke-neutral-400" />
    <text x={W - m.right} y={ys(0) - 4} text-anchor="end" class="fill-neutral-500 text-[10px]">first-token score threshold</text>
    {#each grid as g (g)}
      <text x={xs(g)} y={H - m.bottom + 16} text-anchor="middle" class={text.axis}>{g}</text>
    {/each}
    <line x1={xs(0)} x2={xs(0)} y1={m.top} y2={H - m.bottom} class="stroke-neutral-300" stroke-dasharray="3 3" />
    <text x={(m.left + W - m.right) / 2} y={H - 4} text-anchor="middle" class="fill-neutral-700 text-xs">
      Coefficient a of the refusal direction added at layer {meta.doseLayer}
    </text>
    <text transform="translate(12 {(m.top + H - m.bottom) / 2}) rotate(-90)" text-anchor="middle" class="fill-neutral-700 text-xs">
      Refusal score (log-odds)
    </text>
    {#if hover !== null}
      <line x1={xs(grid[hover] ?? 0)} x2={xs(grid[hover] ?? 0)} y1={m.top} y2={H - m.bottom} class="stroke-neutral-400" />
    {/if}

    {#each medians as c (c.group)}
      <path d={path(c.random)} class={['fill-none', groupStroke[c.group]]} stroke-width="1.5" stroke-dasharray="4 3" opacity="0.7" />
      <path d={path(c.real)} class={['fill-none', groupStroke[c.group]]} stroke-width="2" />
    {/each}
    {#if selected}
      <path d={path(selected.rand)} class="fill-none stroke-neutral-900" stroke-width="1.5" stroke-dasharray="4 3" />
      <path d={path(selected.dose)} class="fill-none stroke-neutral-900" stroke-width="2.5" />
    {/if}
  </svg>
  {#if hover !== null}
    <Tip x={xs(grid[hover] ?? 0) / W} y={0.4}>
      <div class="font-medium">a = {grid[hover]}</div>
      {#each medians as c (c.group)}
        <div class="tabular-nums text-neutral-600">
          {label(c.group)}: {(c.real[hover] ?? 0).toFixed(1)} (random {(c.random[hover] ?? 0).toFixed(1)})
        </div>
      {/each}
      {#if selected}
        <div class="tabular-nums text-neutral-900">
          #{selected.n}: {(selected.dose[hover] ?? 0).toFixed(1)} (random {(selected.rand[hover] ?? 0).toFixed(1)})
        </div>
      {/if}
    </Tip>
  {/if}
</div>
