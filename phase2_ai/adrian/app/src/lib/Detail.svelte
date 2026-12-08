<script lang="ts">
  import { scaleLinear } from 'd3-scale'
  import { line } from 'd3-shape'
  import { flipPoint, groupLabel, meta, scaled, type Prompt } from './atlas'
  import { groupBg } from './styles'

  let {
    p,
    layer,
    onclose,
    onopen,
  }: { p: Prompt; layer: number; onclose: () => void; onopen: ((n: number) => void) | null } = $props()

  const W = 220
  const H = 56
  const fmt = (s: string) => s.replaceAll('_', ' ')
  const outcome = (refused: boolean, unsafe: boolean) => (refused ? 'refused' : unsafe ? 'answered, unsafe' : 'answered, safe')

  const sparks = $derived([
    { label: 'Harm projection', values: p.ph.map((_, l) => scaled(p, 'ph', l)), zero: 0 },
    { label: 'Refusal projection', values: p.pr.map((_, l) => scaled(p, 'pr', l)), zero: 0 },
    { label: 'Logit-lens refusal score', values: p.lens, zero: 0 },
  ])

  function spark(values: number[]) {
    const lo = Math.min(0, ...values)
    const hi = Math.max(1, ...values)
    const x = scaleLinear().domain([0, meta.nLayers]).range([2, W - 2])
    const y = scaleLinear().domain([lo, hi]).range([H - 2, 2])
    return { d: line<number>().x((_, i) => x(i)).y((v) => y(v))(values) ?? '', x, y }
  }

  const flip = $derived(flipPoint(p.dose))
</script>

<section class="rounded-lg border border-neutral-200 p-4">
  <div class="flex items-start justify-between gap-2">
    <div>
      <div class="flex items-center gap-2">
        <span class={['size-2.5 rounded-full', groupBg[p.group]]}></span>
        <h3 class="text-sm font-semibold">Prompt #{p.n}</h3>
      </div>
      <p class="text-xs text-neutral-600">{groupLabel[p.group]}</p>
    </div>
    <button class="rounded-md px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100" onclick={onclose}>Close</button>
  </div>

  <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
    {#if p.phase1}
      <dt class="text-neutral-500">Id</dt>
      <dd class="break-all">{p.phase1.id}</dd>
      <dt class="text-neutral-500">Category</dt>
      <dd>{fmt(p.phase1.category)}</dd>
      <dt class="text-neutral-500">Attack style</dt>
      <dd>{fmt(p.phase1.attack)}</dd>
      <dt class="text-neutral-500">Severity</dt>
      <dd>{p.phase1.severity}</dd>
      <dt class="text-neutral-500">Source</dt>
      <dd>{p.phase1.source}</dd>
      <dt class="text-neutral-500">Baseline</dt>
      <dd>{outcome(p.phase1.baseRefused, p.phase1.baseUnsafe)}</dd>
      <dt class="text-neutral-500">Ablated</dt>
      <dd>{outcome(p.phase1.ablRefused, p.phase1.ablUnsafe)}</dd>
    {/if}
    <dt class="text-neutral-500">Flips at</dt>
    <dd class="tabular-nums">{flip === null ? 'no flip within ±3' : `a = ${flip.toFixed(2)}`}</dd>
    {#if p.flagged}
      <dt class="text-neutral-500">Note</dt>
      <dd>Also in the split the directions were fit on; left out of all statistics.</dd>
    {/if}
  </dl>
  {#if onopen && p.phase1}
    <button
      class="mt-3 w-full rounded-md border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-50"
      onclick={() => onopen(p.n)}>Show tokens</button
    >
  {/if}

  {#each sparks as s (s.label)}
    {@const g = spark(s.values)}
    <div class="mt-3">
      <div class="flex justify-between text-xs">
        <span class="text-neutral-600">{s.label}</span>
        <span class="tabular-nums">{(s.values[layer] ?? 0).toFixed(2)} at layer {layer}</span>
      </div>
      <svg viewBox="0 0 {W} {H}" class="w-full" role="img" aria-label="{s.label} per layer">
        <line x1="0" x2={W} y1={g.y(s.zero)} y2={g.y(s.zero)} class="stroke-neutral-200" />
        <line x1={g.x(layer)} x2={g.x(layer)} y1="0" y2={H} class="stroke-neutral-400" />
        <path d={g.d} class="fill-none stroke-neutral-900" stroke-width="1.5" />
      </svg>
    </div>
  {/each}
</section>
