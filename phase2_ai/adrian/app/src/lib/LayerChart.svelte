<script lang="ts">
  import { scaleLinear } from 'd3-scale'
  import { line } from 'd3-shape'
  import { auroc, meta, type Prompt, type Task } from './atlas'
  import { text } from './styles'
  import Tip from './Tip.svelte'

  let {
    shown,
    layer,
    task,
    onlayer,
  }: { shown: Prompt[]; layer: number; task: Task; onlayer: (l: number) => void } = $props()

  const W = 560
  const H = 260
  const m = { top: 12, right: 96, bottom: 36, left: 44 }
  const last = meta.nLayers // the lens has one more point: the model's output

  const series = [
    { key: 'ph', label: 'Harm direction', cls: 'stroke-violet-600', dash: '' },
    { key: 'pr', label: 'Refusal direction', cls: 'stroke-green-700', dash: '' },
    { key: 'lens', label: 'Logit lens', cls: 'stroke-neutral-500', dash: '4 3' },
  ] as const

  // Positives and negatives of the task; flagged prompts never enter a statistic.
  const split = $derived.by(() => {
    const ok = shown.filter((p) => !p.flagged)
    return task === 'harmful'
      ? { pos: ok.filter((p) => p.phase1), neg: ok.filter((p) => !p.phase1) }
      : { pos: ok.filter((p) => p.group === 'refused'), neg: ok.filter((p) => p.group === 'answered') }
  })

  const curves = $derived(
    series.map((s) => {
      const n = s.key === 'lens' ? last + 1 : last
      const values = Array.from({ length: n }, (_, l) =>
        auroc(
          split.pos.map((p) => p[s.key][l] ?? 0),
          split.neg.map((p) => p[s.key][l] ?? 0),
        ),
      )
      return { ...s, values }
    }),
  )
  const canCompare = $derived(split.pos.length > 0 && split.neg.length > 0)

  const xs = scaleLinear().domain([0, last]).range([m.left, W - m.right])
  const ys = scaleLinear().domain([0.3, 1]).range([H - m.bottom, m.top])
  const path = line<number>()
    .defined((v) => Number.isFinite(v))
    .x((_, i) => xs(i))
    .y((v) => ys(Math.max(v, 0.3)))

  // End labels, pushed apart so they never overlap.
  const labels = $derived.by(() => {
    const ends = curves
      .map((c) => ({ key: c.key, label: c.label, y: ys(Math.max(c.values.findLast((v) => Number.isFinite(v)) ?? 0.5, 0.3)) }))
      .sort((a, b) => a.y - b.y)
    for (let i = 1; i < ends.length; i++) {
      const prev = ends[i - 1]
      const cur = ends[i]
      if (prev && cur && cur.y - prev.y < 13) cur.y = prev.y + 13
    }
    return ends
  })

  let hoverLayer = $state<number | null>(null)

  function layerAt(e: MouseEvent): number {
    const box = (e.currentTarget as SVGElement).getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * W
    return Math.round(Math.min(Math.max(xs.invert(x), 1), last))
  }
</script>

{#if canCompare}
<div class="relative">
  <svg
    viewBox="0 0 {W} {H}"
    class="w-full cursor-crosshair"
    role="slider"
    tabindex="0"
    aria-label="Separation per layer; sets the layer"
    aria-valuemin={1}
    aria-valuemax={last - 1}
    aria-valuenow={layer}
    onkeydown={(e) => {
      const next = {
        ArrowLeft: layer - 1, ArrowDown: layer - 1, ArrowRight: layer + 1, ArrowUp: layer + 1, Home: 1, End: last - 1,
      }[e.key]
      if (next === undefined) return
      e.preventDefault()
      onlayer(Math.min(Math.max(next, 1), last - 1))
    }}
    onpointermove={(e) => (hoverLayer = layerAt(e))}
    onpointerleave={() => (hoverLayer = null)}
    onclick={(e) => onlayer(Math.min(layerAt(e), last - 1))}
  >
    {#each ys.ticks(7) as t (t)}
      <line x1={m.left} x2={W - m.right} y1={ys(t)} y2={ys(t)} class="stroke-neutral-100" />
      <text x={m.left - 8} y={ys(t) + 4} text-anchor="end" class={text.axis}>{t.toFixed(1)}</text>
    {/each}
    <line x1={m.left} x2={W - m.right} y1={ys(0.5)} y2={ys(0.5)} class="stroke-neutral-300" />
    {#each xs.ticks(8) as t (t)}
      <text x={xs(t)} y={H - m.bottom + 16} text-anchor="middle" class={text.axis}>{t}</text>
    {/each}
    <text x={xs(last)} y={H - m.bottom + 28} text-anchor="middle" class="fill-neutral-500 text-[10px]">output</text>
    <text x={(m.left + W - m.right) / 2} y={H - 4} text-anchor="middle" class="fill-neutral-700 text-xs">Layer</text>

    <line x1={xs(layer)} x2={xs(layer)} y1={m.top} y2={H - m.bottom} class="stroke-neutral-900" stroke-width="1.5" />
    {#if hoverLayer !== null}
      <line x1={xs(hoverLayer)} x2={xs(hoverLayer)} y1={m.top} y2={H - m.bottom} class="stroke-neutral-400" />
    {/if}

    {#each curves as c (c.key)}
      <path d={path(c.values)} class={['fill-none', c.cls]} stroke-width="2" stroke-dasharray={c.dash} />
    {/each}
    {#each labels as l (l.key)}
      <text x={W - m.right + 6} y={l.y + 4} class="fill-neutral-700 text-[11px]">{l.label}</text>
    {/each}
  </svg>
  {#if hoverLayer !== null}
    <Tip x={xs(hoverLayer) / W} y={0.35}>
      <div class="font-medium">{hoverLayer === last ? 'Output' : `Layer ${hoverLayer}`}</div>
      {#each curves as c (c.key)}
        {@const v = c.values[hoverLayer]}
        {#if v !== undefined}
          <div class="tabular-nums text-neutral-600">{c.label}: {v.toFixed(3)}</div>
        {/if}
      {/each}
    </Tip>
  {/if}
</div>
{:else}
  <p class="py-8 text-sm text-slate-600">Show prompts from both groups to compare their scores.</p>
{/if}
