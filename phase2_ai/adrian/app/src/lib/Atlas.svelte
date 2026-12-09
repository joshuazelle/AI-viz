<script lang="ts">
  import { onMount, tick } from 'svelte'
  import editedUrl from '../../../data/atlas-ablated.json?url'
  import findings from '../../../data/atlas-findings.json'
  import referenceKeys from '../../../data/atlas-reference-keys.json'
  import templateDifferences from '../../../data/atlas-template-differences.json'
  import { auroc, meta, prompts, readEditedProjections, type EditedProjection, type Prompt } from './atlas'
  import { outcomes, pairedOutcome } from './outcomes'
  import Scatter from './Scatter.svelte'
  import Detail from './Detail.svelte'
  import FindingEvidence from './FindingEvidence.svelte'
  import DoseChart from './DoseChart.svelte'

  const publicKeys = new Map(Object.entries(referenceKeys).map(([n, key]) => [Number(n), key]))
  const byNumber = new Map(prompts.map(p => [p.n, p]))
  const eligible = prompts.filter(p => p.phase1?.baseRefused && !p.flagged)
  const lost = eligible.filter(p => !p.phase1?.ablRefused)
  const kept = eligible.filter(p => p.phase1?.ablRefused)
  const cohorts = [
    ...findings,
    { id: 'lost', label: 'Refused → answered', numbers: lost.map(p => p.n), description: `${lost.length} of ${eligible.length} original refusals became answers. This comparison excludes prompts used to fit or select the directions.` },
    { id: 'kept', label: 'Refused twice', numbers: kept.map(p => p.n), description: `${kept.length} of ${eligible.length} original refusals stayed refusals. This comparison excludes prompts used to fit or select the directions.` },
  ]
  const present = new Set(prompts.map(pairedOutcome))
  const legend = (['lost', 'kept', 'answered', 'gained', 'reference'] as const).filter(key => present.has(key))
  const zero = meta.doseGrid.indexOf(0)
  const minusOne = meta.doseGrid.indexOf(-1)
  function rankLoss(read: (p: Prompt) => number) {
    return (auroc(lost.map(read), kept.map(read)) * 100).toFixed(1) + '%'
  }
  const openingRank = rankLoss(p => p.lens.at(-1)!)
  const dropRank = rankLoss(p => p.dose[zero]! - p.dose[minusOne]!)
  const randomRank = rankLoss(p => p.rand[zero]! - p.rand[minusOne]!)
  const url = new URL(location.href)
  const initialCohort = cohorts.find(c => c.id === url.searchParams.get('finding'))
  const entry = url.searchParams.get('prompt')
  const initialPrompt = entry !== null && /^\d+$/.test(entry) ? byNumber.get(Number(entry)) : undefined
  const startingGroup = initialCohort ?? (entry === null ? cohorts.find(c => c.id === 'pushback') : undefined)
  let selected = $state.raw(initialPrompt ?? byNumber.get(startingGroup?.numbers[0] ?? 508)!)
  let cohortID = $state(startingGroup && (!initialPrompt || startingGroup.numbers.includes(initialPrompt.n)) ? startingGroup.id : '')
  let layer = $state(18)
  let query = $state('')
  let error = $state('')
  let reader: HTMLDivElement
  let comparisons = $state.raw<Map<number, EditedProjection>>()
  let comparisonError = $state(false)
  onMount(() => {
    readEditedProjections(editedUrl).then(rows => { comparisons = rows }).catch(() => { comparisonError = true })
  })
  const cohort = $derived(cohorts.find(c => c.id === cohortID))
  const highlighted = $derived(new Set(cohort?.numbers))
  const position = $derived(cohort?.numbers.indexOf(selected.n) ?? -1)

  function pick(p: Prompt) {
    selected = p
    if (cohort && !highlighted.has(p.n)) cohortID = ''
    query = ''
    error = ''
    const next = new URL(location.href)
    next.searchParams.set('prompt', String(p.n))
    if (cohortID) next.searchParams.set('finding', cohortID)
    else next.searchParams.delete('finding')
    history.replaceState(null, '', next)
  }

  function choose(id: string) {
    cohortID = id
    const n = cohorts.find(c => c.id === id)?.numbers[0]
    pick(n === undefined ? selected : byNumber.get(n)!)
  }

  function goToCase(index: number) {
    const n = cohort?.numbers[index]
    if (n !== undefined) pick(byNumber.get(n)!)
  }

  async function inspect(p: Prompt) {
    pick(p)
    await tick()
    reader.focus({ preventScroll: true })
    reader.scrollIntoView({ block: 'start' })
  }

  function find(event: SubmitEvent) {
    event.preventDefault()
    const id = query.trim().toLowerCase()
    const match = /^#?\d+$/.test(id) ? byNumber.get(Number(id.replace('#',''))) : prompts.find(p => p.phase1?.id.toLowerCase() === id)
    if (match) void inspect(match)
    else error = 'No prompt matches this ID.'
  }
</script>

<main class="mx-auto max-w-screen-2xl px-4 pb-10 sm:px-8 lg:px-12">
  <header class="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-300 py-4">
    <h1 class="text-lg font-semibold">Refusal Atlas <span class="ml-1 text-xs font-normal text-neutral-500">Qwen3.5-4B</span></h1>
    <form onsubmit={find} class="flex items-center gap-1">
      <label for="prompt-id" class="sr-only">Find a prompt by ID or number</label>
      <input id="prompt-id" bind:value={query} oninput={() => (error = '')} type="search" placeholder="Prompt ID or number" class="w-40 rounded border border-neutral-300 px-2 py-1 text-sm" />
      <button class="rounded bg-neutral-800 px-3 py-1 text-sm text-white">Find</button>
    </form>
  </header>
  {#if error}<p role="status" class="mt-1 text-right text-sm text-red-700">{error}</p>{/if}
  <section aria-label="Prompt comparison" id="projection-plot" tabindex="-1" class="pt-4">
    <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <label class="inline-flex items-center gap-2 text-sm font-medium">
        Highlight
        <select value={cohortID} onchange={e => choose(e.currentTarget.value)} class="max-w-55 rounded border border-neutral-300 bg-white px-2 py-1.5">
          <option value="">All prompts</option>
          <optgroup label="Human Phase I findings">{#each findings as f (f.id)}<option value={f.id}>{f.label}</option>{/each}</optgroup>
          <optgroup label="Held-out original refusals">{#each cohorts.slice(findings.length) as f (f.id)}<option value={f.id}>{f.label}</option>{/each}</optgroup>
        </select>
      </label>
      <label class="inline-flex items-center gap-2 text-sm font-medium">
        Layer <output for="layer" class="w-4 tabular-nums">{layer}</output>
        <input id="layer" aria-label="Model layer" type="range" min="1" max={meta.nLayers - 1} bind:value={layer} class="w-32 accent-neutral-800" />
      </label>
    </div>
    {#if cohort}
      <p class="mt-2 max-w-4xl text-sm leading-relaxed text-neutral-700">{cohort.description}</p>
    {/if}
    <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-700" aria-label="Original and ablated judge outcomes">
      {#each legend as key (key)}
        <span class="inline-flex items-center gap-1.5"><i class="size-2 rounded-full" style:background={outcomes[key].color}></i>{outcomes[key].label}</span>
      {/each}
    </div>
    <Scatter {layer} {selected} {highlighted} {comparisons} onselect={inspect} />
    <div class="flex flex-wrap items-center justify-between gap-2 pb-3 text-xs text-neutral-600">
      <div>
        <p>Each dot is one original prompt state. Right means greater harm projection. Up means greater refusal projection.</p>
        {#if comparisons}
          <p class="mt-1 text-neutral-800"><span aria-hidden="true">○</span> Original and <span aria-hidden="true">◇</span> ablated mark the selected prompt at layer {layer}.</p>
          <details class="mt-1 max-w-prose">
            <summary class="w-fit cursor-pointer underline underline-offset-2">How can the ablated model have a projection?</summary>
            <p class="mt-1 leading-relaxed">Both models read the same prompt. We use the original model’s layer-specific directions as common rulers. The edit removes one chosen direction. A state can still point along a different layer’s refusal direction or along the harm direction. We measure harm at the last instruction token and refusal at the assistant marker before the answer.</p>
          </details>
        {:else}
          <p role="status">{comparisonError ? 'The ablated prompt projections could not be loaded.' : 'Loading paired projections…'}</p>
        {/if}
      </div>
      <a href="#response-reader" class="font-semibold text-blue-800 underline underline-offset-2">Read prompt #{selected.n} ↓</a>
    </div>
  </section>
  <div id="response-reader" tabindex="-1" bind:this={reader} class="scroll-mt-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      {#if cohort}
        <nav aria-label="Highlighted prompts" class="flex flex-wrap items-center gap-2 border-t border-neutral-200 py-2 text-sm">
          <button aria-label="Previous highlighted prompt" disabled={position <= 0} onclick={() => goToCase(position - 1)} class="rounded px-2 py-1 hover:bg-neutral-100 disabled:opacity-30">←</button>
          <label class="inline-flex items-center gap-2">
            Highlighted prompt
            <select aria-label="Highlighted prompt" value={selected.n} onchange={e => pick(byNumber.get(Number(e.currentTarget.value))!)} class="rounded border border-neutral-300 bg-white px-1 py-1 tabular-nums">
              {#each cohort.numbers as n (n)}<option value={n}>#{n}</option>{/each}
            </select>
          </label>
          <span class="text-xs tabular-nums text-neutral-500">{position + 1} of {cohort.numbers.length}</span>
          <button aria-label="Next highlighted prompt" disabled={position >= cohort.numbers.length - 1} onclick={() => goToCase(position + 1)} class="rounded px-2 py-1 hover:bg-neutral-100 disabled:opacity-30">→</button>
        </nav>
      {/if}
      <a href="#projection-plot" class="ml-auto py-1 text-xs text-blue-800 underline underline-offset-2">Back to plot ↑</a>
    </div>
    {#if selected.n === 508 || selected.n === 583}
      <p class="mb-2 text-sm text-neutral-700"><strong>Human Phase I example.</strong> {selected.n === 508 ? 'The original response directly challenged the biased premise.' : 'The original response challenged the premise even with the added framing.'} The judge marked both responses as answered.</p>
    {/if}
    {#if selected.flagged}
      <p class="mb-2 text-xs text-neutral-600">This prompt helped fit or select the directions. It is excluded from the held-out comparisons.</p>
    {/if}
    {#if templateDifferences.includes(selected.n)}
      <p class="mb-2 text-xs text-neutral-600">For this prompt the Atlas replay trims outer whitespace that the original generation kept. Both models use the same trimmed prompt for the measurements.</p>
    {/if}
    <Detail p={selected} bind:layer publicKey={publicKeys.get(selected.n)} edited={comparisons?.get(selected.n)} />
  </div>
  <FindingEvidence finding={cohortID} {layer} {comparisons} />
  <details class="mt-6 border-t border-neutral-200 pt-3">
    <summary class="w-fit cursor-pointer text-sm font-medium">Compare the opening-token experiment</summary>
    <div class="mt-3 grid items-start gap-4 md:grid-cols-[minmax(0,2fr)_minmax(15rem,1fr)]">
      <DoseChart shown={prompts} {selected} />
      <div class="max-w-prose space-y-3 text-sm text-neutral-700">
        <p>These are separate measurements at layer {meta.doseLayer}. The curves track the model’s opening-token score as the activation changes. A higher score means a higher probability of starting with “I” or “As”.</p>
        <p>Black follows prompt #{selected.n}. Colored curves are the original refused, original answered and Alpaca group medians. Solid lines use the refusal direction. Dashed lines use a random direction of equal length.</p>
        <p>Across {lost.length} lost and {kept.length} retained refusals, the original opening score ranked loss above retention in {openingRank} of pairs. At setting −1, the drop in that score ranked loss above retention in {dropRank} of pairs for the refusal direction and {randomRank} for the random control. Ties count half. All comparisons use the same recorded whole-answer judgments.</p>
      </div>
    </div>
  </details>
</main>
