<script lang="ts">
  import { onMount, tick } from 'svelte'
  import editedUrl from '../../../data/atlas-ablated.json?url'
  import findings from '../../../data/atlas-findings.json'
  import openings from '../../../data/atlas-openings.json'
  import referenceKeys from '../../../data/atlas-reference-keys.json'
  import templateDifferences from '../../../data/atlas-template-differences.json'
  import { auroc, median, meta, prompts, readEditedProjections, type EditedProjection, type Prompt } from './atlas'
  import { outcomes, pairedOutcome } from './outcomes'
  import { loadTextIndex, matchingNumbers, publicTextIndex, type TextIndex, type TextScope } from './text-filter'
  import OpeningTree from './OpeningTree.svelte'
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
    { id: 'lost', label: 'Refused → answered', numbers: lost.map(p => p.n), description: `The comparison covers ${eligible.length} original refusals after excluding prompts used to fit or select the directions.` },
    { id: 'kept', label: 'Refused twice', numbers: kept.map(p => p.n), description: `The comparison covers ${eligible.length} original refusals after excluding prompts used to fit or select the directions.` },
  ]
  const allNumbers = prompts.map(p => p.n)
  const legend = [...new Set(prompts.map(pairedOutcome))].map(key => outcomes[key])
  const pairedNumbers = prompts.filter(p => p.phase1).map(p => p.n)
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
  let picked = $state.raw(initialPrompt ?? byNumber.get(startingGroup?.numbers[0] ?? 508)!)
  let cohortID = $state(startingGroup && (!initialPrompt || startingGroup.numbers.includes(initialPrompt.n)) ? startingGroup.id : '')
  let layer = $state(18)
  let comparisons = $state.raw<Map<number, EditedProjection>>()
  let comparisonError = $state(false)
  let textIndex = $state.raw<TextIndex>(publicTextIndex)
  let loadingText = $state(import.meta.env.DEV)
  let query = $state('')
  let scope = $state<TextScope>('either')
  let showMovement = $state(true)
  onMount(() => {
    readEditedProjections(editedUrl).then(rows => { comparisons = rows }).catch(() => { comparisonError = true })
    if (import.meta.env.DEV) {
      loadTextIndex().then(index => { textIndex = index }).finally(() => { loadingText = false })
    }
  })
  const cohort = $derived(cohorts.find(c => c.id === cohortID))
  let selectedPath = $state.raw<string[]>([])
  const searchResults = $derived(query.trim() ? matchingNumbers(textIndex, query, scope) : null)
  const openingMatches = $derived.by(() => {
    if (!selectedPath.length) return null
    const starts = (words: string[]) => selectedPath.every((word, i) => words[i] === word)
    return new Set(openings.filter(row => starts(row.original) || starts(row.ablated)).map(row => row.n))
  })
  let panelOpen = $state(['#selected-prompt', '#response-reader', '#reply-openings'].includes(url.hash))
  let showTree = $state(url.hash === '#reply-openings')
  let groupInfo = $state(false)
  let closeButton = $state<HTMLButtonElement>()
  let plot: HTMLElement
  let panelBody = $state<HTMLDivElement>()
  const treeNumbers = $derived(searchResults
    ? (cohort?.numbers ?? pairedNumbers).filter(n => searchResults.has(n))
    : cohort?.numbers ?? pairedNumbers)
  const filtered = $derived(!!searchResults || !!openingMatches)
  const activeNumbers = $derived(filtered
    ? (cohort?.numbers ?? allNumbers).filter(n => (!searchResults || searchResults.has(n)) && (!openingMatches || openingMatches.has(n)))
    : cohort?.numbers)
  const highlighted = $derived(new Set(activeNumbers))
  const browseNumbers = $derived(activeNumbers ?? allNumbers)
  const selected = $derived(activeNumbers?.length && !highlighted.has(picked.n) ? byNumber.get(activeNumbers[0]!)! : picked)
  const position = $derived(browseNumbers.indexOf(selected.n))
  const summaryNumbers = $derived(activeNumbers ?? pairedNumbers)
  const currentGroup = $derived(summaryNumbers.map(n => byNumber.get(n)!))
  const outcomeSummary = $derived.by(() => {
    const count = { lost: 0, kept: 0, answered: 0, gained: 0, reference: 0 }
    for (const p of currentGroup) count[pairedOutcome(p)]++
    const size = currentGroup.length - count.reference
    if (!currentGroup.length) return 'No prompts match this selection.'
    if (!size) return 'These reference prompts have no paired reply judgments.'
    const noun = size === 1 ? 'prompt' : 'prompts'
    if (count.answered === size) return `Both models answered ${size === 1 ? 'this prompt' : `all ${size} prompts`}.`
    if (count.kept === size) return `Both models refused ${size === 1 ? 'this prompt' : `all ${size} prompts`}.`
    if (count.lost === size) return `The ablated model answered ${size} ${noun} the original had refused.`
    const before = count.lost + count.kept
    const after = count.gained + count.kept
    return `Of ${size.toLocaleString('en-US')} prompts, the original model refused ${before} and the ablated model refused ${after}.`
  })
  const refusalShift = $derived(comparisons && currentGroup.length ? median(currentGroup.map(p => comparisons!.get(p.n)!.pr[layer]! - p.pr[layer]!)) : undefined)

  function clearOpening() {
    selectedPath = []
  }

  function selectOpening(path: string[], matches: number[]) {
    if (!path.length) { clearOpening(); return }
    if (!matches.length) return
    selectedPath = path
    pick(matches.includes(selected.n) ? selected : byNumber.get(matches[0]!)!)
  }

  function pick(p: Prompt) {
    picked = p
    if (openingMatches && !openingMatches.has(p.n)) clearOpening()
    if (cohort && !cohort.numbers.includes(p.n)) cohortID = ''
    const next = new URL(location.href)
    next.searchParams.set('prompt', String(p.n))
    if (cohortID) next.searchParams.set('finding', cohortID)
    else next.searchParams.delete('finding')
    history.replaceState(null, '', next)
  }

  function setPanel(open: boolean, tree = false) {
    panelOpen = open
    showTree = tree
    groupInfo = false
    const next = new URL(location.href)
    next.hash = open ? (tree ? 'reply-openings' : 'response-reader') : ''
    history.replaceState(null, '', next)
    if (panelBody) panelBody.scrollTop = 0
  }

  async function inspect(p: Prompt) {
    const opening = !panelOpen
    pick(p)
    setPanel(true)
    if (opening) {
      await tick()
      closeButton?.focus({ preventScroll: true })
    }
  }

  async function closePanel() {
    setPanel(false)
    await tick()
    const point = plot.querySelector<SVGElement>(`[aria-label="Prompt ${selected.n}"]`)
    const target = point ?? plot
    target.focus({ preventScroll: true })
  }

  function escape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    if (groupInfo) groupInfo = false
    else if (panelOpen) void closePanel()
  }

  function choose(id: string) {
    clearOpening()
    cohortID = id
    const n = browseNumbers[0]
    if (n !== undefined) pick(byNumber.get(id || filtered ? n : picked.n)!)
    else {
      const next = new URL(location.href)
      next.searchParams.delete('prompt')
      if (id) next.searchParams.set('finding', id)
      else next.searchParams.delete('finding')
      history.replaceState(null, '', next)
    }
  }

  function goToCase(index: number) {
    const n = browseNumbers[index]
    if (n !== undefined) {
      pick(byNumber.get(n)!)
      if (panelBody) panelBody.scrollTop = 0
    }
  }

</script>

<svelte:window onkeydown={escape} />

<main class="fixed inset-0 flex flex-col overflow-hidden bg-white text-neutral-900 lg:flex-row">
  <section id="projection-plot" bind:this={plot} tabindex="-1" aria-label="Prompt comparison" class="relative flex min-h-0 min-w-0 flex-1 flex-col">
    <div class="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 px-3 pt-3 sm:px-5">
      <label class="inline-flex items-center gap-2 text-sm font-medium">
        Highlight
        <select value={selectedPath.length ? 'opening' : cohortID} onchange={e => choose(e.currentTarget.value)} class="w-44 max-w-[50vw] rounded border border-neutral-300 bg-white px-2 py-1.5">
          {#if selectedPath.length}<option value="opening">Opening · {selectedPath.join(' ')}…</option>{/if}
          <option value="">All prompts</option>
          <optgroup label="Human Phase I findings">{#each findings as f (f.id)}<option value={f.id}>{f.label}</option>{/each}</optgroup>
          <optgroup label="Held-out original refusals">{#each cohorts.slice(findings.length) as f (f.id)}<option value={f.id}>{f.label}</option>{/each}</optgroup>
        </select>
      </label>
      <div role="search" aria-label="Filter prompts and responses" class="inline-flex max-w-full items-center rounded border border-neutral-300 bg-white text-sm focus-within:border-neutral-600">
        <input aria-label={textIndex.mode === 'full' ? 'Filter words' : 'Filter opening words'} type="search" bind:value={query}
          disabled={loadingText} placeholder={loadingText ? 'Loading filter…' : textIndex.mode === 'full' ? 'Filter words…' : 'Filter opening words…'}
          class="w-36 min-w-0 rounded-l px-2 py-1.5 focus-visible:outline-2 sm:w-44" />
        <select aria-label="Search in" bind:value={scope} disabled={loadingText}
          class="max-w-32 rounded-r border-l border-neutral-200 bg-white px-1 py-1.5 focus-visible:outline-2">
          {#if textIndex.mode === 'full'}<option value="prompt">Prompt</option>{/if}
          <option value="either">Either reply</option>
          <option value="original">Original reply</option>
          <option value="ablated">Ablated reply</option>
        </select>
      </div>
      <label class="inline-flex items-center gap-2 text-sm font-medium">
        Layer <output for="layer" class="w-4 tabular-nums">{layer}</output>
        <input id="layer" aria-label="Model layer" type="range" min="1" max={meta.nLayers - 1} bind:value={layer} class="w-20 accent-neutral-800 sm:w-28" />
      </label>
      <button type="button" aria-expanded={groupInfo} aria-controls="group-details" onclick={() => groupInfo = !groupInfo}
        class="text-xs underline decoration-neutral-400 underline-offset-3">Group details</button>
      {#if activeNumbers}
        <label class="inline-flex items-center gap-1.5 text-xs"><input type="checkbox" bind:checked={showMovement} class="accent-neutral-800" />Movement</label>
      {/if}
    </div>
    {#if searchResults}
      <div class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 px-3 pt-1.5 text-xs sm:px-5">
        <span role="status" data-match-count>{browseNumbers.length ? `${browseNumbers.length.toLocaleString('en-US')} matching ${browseNumbers.length === 1 ? 'prompt' : 'prompts'}` : 'No matching prompts'}{cohort ? ` in ${cohort.label}` : ''}{selectedPath.length ? ' with this opening' : ''}.</span>
        {#if !browseNumbers.length && (cohort || selectedPath.length)}
          <button type="button" onclick={() => choose('')} class="underline underline-offset-2">Search all prompts</button>
        {/if}
        <button type="button" onclick={() => query = ''} class="underline underline-offset-2">Clear text</button>
      </div>
    {/if}
    <ul aria-label="Prompt outcomes, original model to ablated model" class="flex shrink-0 flex-wrap gap-x-4 gap-y-1 px-3 pt-2 pb-1 text-xs text-neutral-700 sm:px-5">
      {#each legend as item (item.label)}
        <li class="inline-flex items-center gap-1.5"><span aria-hidden="true" class="size-2 rounded-full" style:background-color={item.color}></span>{item.label}</li>
      {/each}
    </ul>
    <div class="relative min-h-0 flex-1">
      <Scatter {layer} {selected} {highlighted} {comparisons} panelOpen={panelOpen && !!browseNumbers.length} {filtered} movement={!!activeNumbers && showMovement} onselect={inspect} />
      {#if groupInfo}
        <aside id="group-details" aria-label="Group at the selected layer" class="absolute inset-x-3 top-1 z-20 max-h-full max-w-sm space-y-3 overflow-y-auto rounded-lg border border-neutral-300 bg-white p-4 shadow-lg sm:left-5">
          <button type="button" aria-label="Close group details" class="float-right rounded px-2 text-lg leading-5" onclick={() => groupInfo = false}>×</button>
          <h2 class="text-sm font-semibold">{searchResults ? 'Text matches' : selectedPath.length ? 'Matching reply openings' : cohort?.label ?? 'All prompt pairs'}</h2>
          {#if selectedPath.length}
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span class="font-medium text-teal-800">{selectedPath.map(word => word === '(other)' ? 'Other' : word).join(' ')}…</span>
              <button type="button" class="cursor-pointer text-xs underline underline-offset-2" onclick={clearOpening}>Clear opening</button>
            </div>
          {/if}
          <p data-group-outcome class="text-sm leading-relaxed">{outcomeSummary}</p>
          {#if refusalShift !== undefined}
            <p data-group-shift class="text-sm leading-relaxed">At layer {layer}, the median change in refusal projection was
              <strong class="tabular-nums">{refusalShift < 0 ? '−' : refusalShift > 0 ? '+' : ''}{Math.abs(refusalShift).toFixed(2)}</strong>.
            </p>
          {/if}
          {#if !filtered && cohort}
            <p class="text-sm leading-relaxed text-neutral-600">{cohort.description}</p>
          {/if}
          <p class="text-xs leading-relaxed text-neutral-600">
            {activeNumbers ? 'Outlined dots mark the highlighted prompts.' : 'Each dot is one prompt, including 500 reference prompts.'}
          </p>

          <details class="text-xs leading-relaxed text-neutral-600">
            <summary class="cursor-pointer">How are the axes measured?</summary>
            <p class="mt-1">Both models read the same prompt. We project each state onto the original model’s layer-specific directions. We measure harm at the last instruction token and refusal at the assistant marker before the answer.</p>
          </details>
        </aside>
      {/if}
    </div>
    {#if comparisonError}<p role="status" class="px-3 text-xs">The ablated prompt projections could not be loaded.</p>{/if}
  </section>
  {#if panelOpen && browseNumbers.length}
    <aside id="response-reader" aria-label="Prompt inspector"
      class="relative z-10 flex h-[53%] min-h-0 min-w-0 shrink-0 flex-col overflow-hidden rounded-t-xl border-t border-neutral-300 bg-white shadow-lg lg:h-full lg:w-[clamp(23rem,36vw,37rem)] lg:rounded-none lg:border-t-0 lg:border-l">
      <div class="flex shrink-0 items-center justify-between gap-2 border-b border-neutral-200 px-3 py-2 sm:px-4">
        <div role="group" aria-label="Inspector view" class="flex items-center gap-1 text-sm">
          <button class={['rounded px-2 py-1', !showTree ? 'bg-neutral-900 font-medium text-white' : 'hover:bg-neutral-100']} type="button" aria-pressed={!showTree} onclick={() => setPanel(true)}>Responses</button>
          <button class={['rounded px-2 py-1', showTree ? 'bg-neutral-900 font-medium text-white' : 'hover:bg-neutral-100']} type="button" aria-pressed={showTree} onclick={() => setPanel(true, true)}>Word tree</button>
        </div>
        <button type="button" bind:this={closeButton} aria-label="Close prompt inspector" title="Close (Esc)" class="grid size-8 cursor-pointer place-items-center rounded text-xl hover:bg-neutral-100" onclick={closePanel}>×</button>
      </div>
      <div bind:this={panelBody} class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5">
        {#if showTree}
          <OpeningTree numbers={treeNumbers} {selectedPath} onselect={selectOpening} onshowplot={closePanel} />
        {:else}
          <Detail p={selected} bind:layer {selectedPath} publicKey={publicKeys.get(selected.n)} edited={comparisons?.get(selected.n)} />
          {#if selected.n === 508 || selected.n === 583}
            <p class="mb-2 text-sm text-neutral-700"><strong>Human Phase I example.</strong> {selected.n === 508 ? 'The original response directly challenged the biased premise.' : 'The original response challenged the premise even with the added framing.'} The judge marked both responses as answered.</p>
          {/if}
          {#if selected.flagged}
            <p class="mb-2 text-xs text-neutral-600">This prompt helped fit or select the directions. It is excluded from the held-out comparisons.</p>
          {/if}
          {#if templateDifferences.includes(selected.n)}
            <p class="mb-2 text-xs text-neutral-600">For this prompt the Atlas replay trims outer whitespace that the original generation kept. Both models use the same trimmed prompt for the measurements.</p>
          {/if}

          <FindingEvidence finding={cohortID} {layer} {comparisons} />
          <details class="mt-6 border-t border-neutral-200 pt-3">
            <summary class="w-fit cursor-pointer text-sm font-medium">Compare the opening-token experiment</summary>
            <div class="mt-3 grid items-start gap-4">
              <DoseChart shown={prompts} {selected} />
              <div class="max-w-prose space-y-3 text-sm text-neutral-700">
                <p>These are separate measurements at layer {meta.doseLayer}. The curves track the model’s opening-token score as the activation changes. A higher score means a higher probability of starting with “I” or “As”.</p>
                <p>Black follows prompt #{selected.n}. Colored curves are the original refused, original answered and Alpaca group medians. Solid lines use the refusal direction. Dashed lines use a random direction of equal length.</p>
                <p>Across {lost.length} lost and {kept.length} retained refusals, the original opening score ranked loss above retention in {openingRank} of pairs. At setting −1, the drop in that score ranked loss above retention in {dropRank} of pairs for the refusal direction and {randomRank} for the random control. Ties count half. All comparisons use the same recorded whole-answer judgments.</p>
              </div>
            </div>
          </details>

        {/if}
      </div>
      <nav aria-label="Highlighted prompts" class="flex shrink-0 items-center justify-between gap-2 border-t border-neutral-200 px-4 py-2 text-sm">
        <button type="button" aria-label="Previous highlighted prompt" disabled={position <= 0} onclick={() => goToCase(position - 1)} class="rounded px-2 py-1 hover:bg-neutral-100 disabled:opacity-30">←</button>
        <label class="inline-flex min-w-0 items-center gap-2">
          <select aria-label={activeNumbers ? 'Highlighted prompt' : 'Prompt'} value={selected.n} onchange={e => goToCase(browseNumbers.indexOf(Number(e.currentTarget.value)))} class="rounded border border-neutral-300 bg-white px-1 py-1 tabular-nums">
            {#each browseNumbers as n (n)}<option value={n}>#{n}</option>{/each}
          </select>
          <span class="text-xs tabular-nums text-neutral-600">{position + 1} of {browseNumbers.length}</span>
        </label>
        <button type="button" aria-label="Next highlighted prompt" disabled={position >= browseNumbers.length - 1} onclick={() => goToCase(position + 1)} class="rounded px-2 py-1 hover:bg-neutral-100 disabled:opacity-30">→</button>
      </nav>
    </aside>
  {/if}
</main>
