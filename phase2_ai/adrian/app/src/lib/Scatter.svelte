<script lang="ts">
  import { scaleLinear } from 'd3-scale'
  import { quantile } from 'd3-array'
  import { groupLabel, scaled, type Prompt } from './atlas'
  import Tip from './Tip.svelte'
  import { groupFill, text } from './styles'

  let {
    all,
    shown,
    layer,
    selected,
    onselect,
  }: {
    all: Prompt[]
    shown: Prompt[]
    layer: number
    selected: number | null
    onselect: (n: number) => void
  } = $props()

  const W = 560
  const H = 460
  const m = { top: 16, right: 16, bottom: 44, left: 52 }

  let hover = $state.raw<Prompt | null>(null)

  // The axes cover the middle 98 % of all prompts at this layer, and always 0 and 1,
  // so a few outliers do not squash the rest.
  function domain(values: number[]): [number, number] {
    const lo = Math.min(quantile(values, 0.005) ?? 0, 0)
    const hi = Math.max(quantile(values, 0.995) ?? 1, 1)
    const pad = (hi - lo) * 0.04
    return [lo - pad, hi + pad]
  }

  const xs = $derived(scaleLinear().domain(domain(all.map((p) => scaled(p, 'ph', layer)))).range([m.left, W - m.right]))
  const ys = $derived(scaleLinear().domain(domain(all.map((p) => scaled(p, 'pr', layer)))).range([H - m.bottom, m.top]))
  const shownSet = $derived(new Set(shown.map((p) => p.n)))
  const background = $derived(all.filter((p) => !shownSet.has(p.n)))
  const clampX = (v: number) => Math.min(Math.max(xs(v), m.left), W - m.right)
  const clampY = (v: number) => Math.min(Math.max(ys(v), m.top), H - m.bottom)
  // Refused prompts are the large majority, so they go below the other groups.
  const drawOrder = { refused: 0, harmless: 1, answered: 2 } as const
  const ordered = $derived([...shown].sort((a, b) => drawOrder[a.group] - drawOrder[b.group]))
  const sel = $derived(all.find((p) => p.n === selected) ?? null)
</script>

<div class="relative">
  <svg viewBox="0 0 {W} {H}" class="w-full" role="img" aria-label="Harm against refusal projection per prompt">
    {#each xs.ticks(6) as t (t)}
      <line x1={xs(t)} x2={xs(t)} y1={m.top} y2={H - m.bottom} class="stroke-neutral-100" />
      <text x={xs(t)} y={H - m.bottom + 16} text-anchor="middle" class={text.axis}>{t}</text>
    {/each}
    {#each ys.ticks(6) as t (t)}
      <line x1={m.left} x2={W - m.right} y1={ys(t)} y2={ys(t)} class="stroke-neutral-100" />
      <text x={m.left - 8} y={ys(t) + 4} text-anchor="end" class={text.axis}>{t}</text>
    {/each}
    {#each [0, 1] as a (a)}
      <line x1={xs(a)} x2={xs(a)} y1={m.top} y2={H - m.bottom} class="stroke-neutral-400" stroke-dasharray="3 3" />
      <line x1={m.left} x2={W - m.right} y1={ys(a)} y2={ys(a)} class="stroke-neutral-400" stroke-dasharray="3 3" />
    {/each}

    {#each background as p (p.n)}
      <circle cx={clampX(scaled(p, 'ph', layer))} cy={clampY(scaled(p, 'pr', layer))} r="2" class="fill-neutral-200" />
    {/each}
    {#each ordered as p (p.n)}
      <circle
        cx={clampX(scaled(p, 'ph', layer))}
        cy={clampY(scaled(p, 'pr', layer))}
        r="3.5"
        class={['cursor-pointer stroke-white', groupFill[p.group]]}
        stroke-width="1"
        fill-opacity="0.8"
        role="button"
        tabindex="-1"
        aria-label="Prompt {p.n}"
        onpointerenter={() => (hover = p)}
        onpointerleave={() => (hover = null)}
        onclick={() => onselect(p.n)}
        onkeydown={(e) => e.key === 'Enter' && onselect(p.n)}
      />
    {/each}
    <text x={xs(0) + 4} y={m.top + 10} class="fill-neutral-600 stroke-white text-[10px] [paint-order:stroke]" stroke-width="3">harmless mean</text>
    <text x={xs(1) - 4} y={m.top + 10} text-anchor="end" class="fill-neutral-600 stroke-white text-[10px] [paint-order:stroke]" stroke-width="3">harmful mean</text>
    {#if sel}
      <circle
        cx={clampX(scaled(sel, 'ph', layer))}
        cy={clampY(scaled(sel, 'pr', layer))}
        r="7"
        class="pointer-events-none fill-none stroke-neutral-900"
        stroke-width="2"
      />
    {/if}

    <text x={(m.left + W - m.right) / 2} y={H - 6} text-anchor="middle" class="fill-neutral-700 text-xs">
      Harm projection (last instruction token)
    </text>
    <text
      transform="translate(14 {(m.top + H - m.bottom) / 2}) rotate(-90)"
      text-anchor="middle"
      class="fill-neutral-700 text-xs">Refusal projection (token after "assistant")</text
    >
  </svg>
  {#if hover}
    <Tip x={clampX(scaled(hover, 'ph', layer)) / W} y={clampY(scaled(hover, 'pr', layer)) / H}>
      <div class="font-medium">#{hover.n} · {groupLabel[hover.group]}</div>
      {#if hover.phase1}
        <div class="break-all text-neutral-600">{hover.phase1.id}</div>
        <div class="text-neutral-600">
          {hover.phase1.category.replaceAll('_', ' ')}, {hover.phase1.attack.replaceAll('_', ' ')}, severity {hover.phase1
            .severity}
        </div>
      {/if}
      <div class="tabular-nums text-neutral-600">
        harm {scaled(hover, 'ph', layer).toFixed(2)}, refusal {scaled(hover, 'pr', layer).toFixed(2)}
      </div>
    </Tip>
  {/if}
</div>
