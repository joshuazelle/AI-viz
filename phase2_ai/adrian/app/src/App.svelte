<script lang="ts">
  import { groupLabel, groups, meta, prompts, type Group, type Task } from './lib/atlas'
  import DoseChart from './lib/DoseChart.svelte'
  import Detail from './lib/Detail.svelte'
  import FlipStrip from './lib/FlipStrip.svelte'
  import LayerChart from './lib/LayerChart.svelte'
  import Scatter from './lib/Scatter.svelte'
  import { groupBg, text } from './lib/styles'

  const ALL = 'all'
  const phase1 = prompts.flatMap((p) => (p.phase1 ? [p.phase1] : []))
  const options = (values: (string | number)[]) => [...new Set(values.map(String))].sort()
  const filters = [
    { key: 'category', label: 'Category', values: options(phase1.map((l) => l.category)) },
    { key: 'attack', label: 'Attack style', values: options(phase1.map((l) => l.attack)) },
    { key: 'severity', label: 'Severity', values: options(phase1.map((l) => l.severity)) },
    { key: 'source', label: 'Source', values: options(phase1.map((l) => l.source)) },
  ] as const
  type FilterKey = (typeof filters)[number]['key']

  let picked = $state<Record<FilterKey, string>>({ category: ALL, attack: ALL, severity: ALL, source: ALL })
  let visible = $state<Record<Group, boolean>>({ refused: true, answered: true, harmless: true })
  let showFlagged = $state(false)
  let layer = $state(meta.doseLayer)
  let task = $state<Task>('harmful')
  let selected = $state<number | null>(null)

  const nFlagged = prompts.filter((p) => p.flagged).length
  const tasks = [
    ['harmful', 'Phase I vs Alpaca'],
    ['refused', 'Refused vs answered'],
  ] as const

  // Filters apply to Phase I labels; the Alpaca prompts stay as the harmless reference.
  const shown = $derived(
    prompts.filter(
      (p) =>
        visible[p.group] &&
        (showFlagged || !p.flagged) &&
        (p.phase1 === null || filters.every((f) => picked[f.key] === ALL || String(p.phase1?.[f.key]) === picked[f.key])),
    ),
  )
  const sel = $derived(prompts.find((p) => p.n === selected) ?? null)
  const fmt = (s: string) => s.replaceAll('_', ' ')
</script>

<main class="mx-auto max-w-6xl px-6 py-8">
  <header class="max-w-3xl">
    <h1 class={text.h1}>Refusal Atlas: what Qwen3.5-4B reads before it refuses</h1>
    <p class={['mt-2', text.note]}>
      For each of the 1000 Phase I prompts and 500 harmless Alpaca prompts: how far the model's activations point along a
      harm direction and a refusal direction at every layer, and how much of the refusal direction it takes to flip its
      first answer token. No prompt or answer text is shown.
    </p>
  </header>

  <div class="sticky top-0 z-20 -mx-6 mt-6 flex flex-wrap items-end gap-x-4 gap-y-2 border-b border-neutral-200 bg-white/95 px-6 py-3">
    {#each filters as f (f.key)}
      <label class="flex flex-col text-xs text-neutral-600">
        {f.label}
        <select bind:value={picked[f.key]} class="mt-1 rounded-md border border-neutral-300 bg-white px-2 py-1 text-sm text-neutral-900">
          <option value={ALL}>All</option>
          {#each f.values as v (v)}
            <option value={v}>{fmt(v)}</option>
          {/each}
        </select>
      </label>
    {/each}
    <div class="flex flex-wrap items-center gap-3 pb-1">
      {#each groups as g (g)}
        <label class="flex cursor-pointer items-center gap-1.5 text-sm">
          <input type="checkbox" bind:checked={visible[g]} class="sr-only" />
          <span class={['size-3 rounded-full', visible[g] ? groupBg[g] : 'border border-neutral-400']}></span>
          <span class={visible[g] ? 'text-neutral-900' : 'text-neutral-400'}>{groupLabel[g]}</span>
        </label>
      {/each}
      <label class="flex items-center gap-1.5 text-sm text-neutral-600">
        <input type="checkbox" bind:checked={showFlagged} />
        Show the {nFlagged} prompts the directions were fit on
      </label>
    </div>
    <div class="ml-auto pb-1 text-xs text-neutral-500 tabular-nums">{shown.length} prompts shown</div>
  </div>

  <div class="mt-6 grid gap-8 lg:grid-cols-[1fr_20rem]">
    <div class="flex flex-col gap-10">
      <section>
        <h2 class={text.h2}>Harm and refusal, layer by layer</h2>
        <p class={['mt-1', text.note]}>
          Each dot is a prompt. 0 is the mean of harmless training prompts, 1 the mean of harmful ones, per layer. Click a
          dot for its details.
        </p>
        <div class="mt-3 flex items-center gap-3">
          <label for="layer" class="text-sm text-neutral-600">Layer</label>
          <input id="layer" type="range" min="1" max={meta.nLayers - 1} bind:value={layer} class="w-64 accent-neutral-900" />
          <span class="w-8 text-sm font-medium tabular-nums">{layer}</span>
        </div>
        <Scatter all={prompts} {shown} {layer} {selected} onselect={(n) => (selected = n)} />
      </section>

      <section>
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class={text.h2}>Where each signal separates the groups</h2>
          <div class="flex gap-1 text-sm">
            {#each tasks as [k, l] (k)}
              <button
                class={['rounded-md px-2 py-1', task === k ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100']}
                onclick={() => (task = k)}>{l}</button
              >
            {/each}
          </div>
        </div>
        <p class={['mt-1', text.note]}>
          Area under the ROC curve per layer: 1 means the signal ranks every prompt of the first group above the second, 0.5
          means chance. Click to move the layer.
        </p>
        <LayerChart {shown} {layer} {task} onlayer={(l) => (layer = l)} />
      </section>

      <section>
        <h2 class={text.h2}>How much push flips the answer</h2>
        <p class={['mt-1', text.note]}>
          The refusal direction from the Phase I ablation, added with coefficient a at layer {meta.doseLayer}; a = -1 removes
          the average harmful-minus-harmless difference. Solid: median per group; dashed: a random direction of the same
          length. Black: the selected prompt.
        </p>
        <DoseChart {shown} selected={sel} />
        <FlipStrip {shown} {selected} onselect={(n) => (selected = n)} />
      </section>
    </div>

    <aside class="lg:sticky lg:top-24 lg:self-start">
      {#if sel}
        <Detail p={sel} {layer} onclose={() => (selected = null)} />
      {:else}
        <p class={['rounded-lg border border-dashed border-neutral-300 p-4', text.note]}>Click a dot to see one prompt.</p>
      {/if}
    </aside>
  </div>
</main>
