<script lang="ts">
  import { tick } from 'svelte'
  import { groupLabel, groups, meta, prompts, type Group, type Task } from './atlas'
  import DoseChart from './DoseChart.svelte'
  import Detail from './Detail.svelte'
  import FlipStrip from './FlipStrip.svelte'
  import LayerChart from './LayerChart.svelte'
  import Scatter from './Scatter.svelte'
  import { groupBg, text } from './styles'

  let { onopen }: { onopen: ((n: number) => void) | null } = $props()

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
  let layer = $state(18)
  let task = $state<Task>('refused')
  let selected = $state<number | null>(null)
  let promptNumber = $state('')
  let promptError = $state('')
  let inspector: HTMLElement
  let promptInput: HTMLInputElement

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
  const sel = $derived(shown.find((p) => p.n === selected) ?? null)
  const fmt = (s: string) => s.replaceAll('_', ' ')
  const filtered = $derived(showFlagged || filters.some((f) => picked[f.key] !== ALL) || groups.some((g) => !visible[g]))

  function reset() {
    picked = { category: ALL, attack: ALL, severity: ALL, source: ALL }
    visible = { refused: true, answered: true, harmless: true }
    showFlagged = false
    promptError = ''
  }

  async function inspect(n: number) {
    selected = n
    promptError = ''
    await tick()
    inspector.focus()
  }

  function closeInspector() {
    selected = null
    promptInput.focus({ preventScroll: true })
  }

  function findPrompt(event: SubmitEvent) {
    event.preventDefault()
    const match = promptNumber.trim() && shown.find((p) => p.n === Number(promptNumber))
    if (!match) {
      promptError = 'That number is missing from the current results.'
      return
    }
    void inspect(match.n)
  }
</script>

<section class="mt-16 border-t border-slate-200 pt-8" aria-labelledby="atlas-explorer">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <h2 id="atlas-explorer" tabindex="-1" class="scroll-mt-20 font-serif text-4xl text-slate-950">Explore the Atlas</h2>
    <a href="#atlas-top" class="text-sm font-semibold text-indigo-800 underline decoration-indigo-300 underline-offset-4">Back to story</a>
  </div>
  <p class="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
    Change layers to compare the harm and refusal scores, or select a dot to inspect a prompt.
    Follow the dose-response charts below to see how an intervention changes the first-token score.
  </p>

  <div class="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      {#each groups as g (g)}
        <label class="inline-flex cursor-pointer items-center gap-1.5 text-sm text-slate-800">
          <input type="checkbox" bind:checked={visible[g]} class="size-3.5 accent-indigo-700" />
          <span class={['size-2 rounded-full', groupBg[g]]}></span>
          {groupLabel[g]}
        </label>
      {/each}
      <span class="text-xs tabular-nums text-slate-600 sm:ml-auto" role="status">{shown.length} prompts shown</span>
      {#if filtered}
        <button class="text-xs font-semibold text-indigo-800 underline underline-offset-2" onclick={reset}>Reset filters</button>
      {/if}
    </div>

    <details class="mt-3 border-t border-slate-200 pt-2">
      <summary class="w-fit cursor-pointer py-1 text-sm font-medium text-slate-800">More filters</summary>
      <div class="flex flex-wrap items-end gap-x-4 gap-y-2 pt-2">
        {#each filters as f (f.key)}
          <label class="flex flex-col text-xs text-slate-700">
            {f.label}
            <select bind:value={picked[f.key]} class="mt-1 max-w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900">
              <option value={ALL}>All</option>
              {#each f.values as v (v)}
                <option value={v}>{fmt(v)}</option>
              {/each}
            </select>
          </label>
        {/each}
        <label class="flex items-center gap-1.5 py-1 text-sm text-slate-700">
          <input type="checkbox" bind:checked={showFlagged} class="accent-indigo-700" />
          Show {nFlagged} prompts used to fit or select the directions
        </label>
      </div>
    </details>
  </div>

  <div class="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
    <section class="min-w-0 rounded-2xl border border-slate-200 p-3 sm:p-5">
      <h3 class={text.h2}>Harm and refusal per prompt</h3>
      <div class="mt-3 flex items-center gap-3">
        <label for="layer" class="text-sm text-slate-700">Layer</label>
        <input id="layer" type="range" min="1" max={meta.nLayers - 1} bind:value={layer} class="w-full max-w-64 accent-indigo-700" />
        <output for="layer" class="w-8 text-sm font-semibold tabular-nums text-indigo-800">{layer}</output>
      </div>
      {#if shown.length}
        <Scatter all={prompts} {shown} {layer} selected={sel?.n ?? null} onselect={(n) => { selected = n; promptError = '' }} />
      {:else}
        <p class="py-12 text-center text-sm text-slate-600">No prompts match these filters.</p>
      {/if}
      <form class="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3" onsubmit={findPrompt}>
        <label class="flex flex-col gap-1 text-xs text-slate-700">
          Prompt number
          <input bind:this={promptInput} type="search" inputmode="numeric" bind:value={promptNumber} class="w-36 rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
        </label>
        <button class="rounded-md bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-800 hover:bg-indigo-100">Inspect</button>
        <span class="text-xs text-slate-600" role="status">
          {#if promptError}{promptError}{:else if sel}Selected prompt #{sel.n}{/if}
        </span>
      </form>
    </section>

    <div class="grid min-w-0 gap-4">
      <aside bind:this={inspector} tabindex="-1" class="scroll-mt-20" hidden={!sel} aria-label="Prompt details">
        {#if sel}
          <Detail p={sel} {layer} onclose={closeInspector} {onopen} />
        {/if}
      </aside>
      <section class="min-w-0 rounded-2xl border border-slate-200 p-3 sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class={text.h2}>Signal separation by layer</h3>
          <div class="flex gap-1 text-sm">
            {#each tasks as [k, l] (k)}
              <button
                aria-pressed={task === k}
                class={['rounded-md px-2 py-1', task === k ? 'bg-indigo-100 font-medium text-indigo-900' : 'text-slate-600 hover:bg-slate-100']}
                onclick={() => (task = k)}>{l}</button
              >
            {/each}
          </div>
        </div>
        <p class={['mt-2', text.note]}>Area under the ROC curve. A score of 0.5 means chance. Select a layer to update the scatterplot.</p>
        <LayerChart {shown} {layer} {task} onlayer={(l) => (layer = l)} />
      </section>
    </div>
  </div>

  <section class="mt-5 rounded-2xl border border-slate-200 p-3 sm:p-5">
    <h3 class={text.h2}>How much intervention changes the first-token score?</h3>
    <p class={['mt-1 max-w-3xl', text.note]}>
      The intervention adds the refusal direction at layer {meta.doseLayer}. Solid lines show group medians and dashed lines show a
      random direction of the same length. Black follows the selected prompt. A flip is a change in the sign of the first-token
      score, which uses “I” and “As” as clues that an answer starts with a refusal.
    </p>
    {#if shown.some((p) => !p.flagged) || sel}
      <div class="mt-3 grid items-center gap-4 lg:grid-cols-2">
        <DoseChart {shown} selected={sel} />
        <FlipStrip {shown} selected={sel?.n ?? null} onselect={inspect} />
      </div>
    {:else}
      <p class="py-8 text-center text-sm text-slate-600">No prompts available for the group comparison.</p>
    {/if}
  </section>
</section>
