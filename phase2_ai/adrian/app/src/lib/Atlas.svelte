<script lang="ts">
  import { onMount, tick } from 'svelte'
  import ArrowLeft from '@lucide/svelte/icons/arrow-left'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import Pause from '@lucide/svelte/icons/pause'
  import Play from '@lucide/svelte/icons/play'
  import Search from '@lucide/svelte/icons/search'
  import X from '@lucide/svelte/icons/x'
  import editedUrl from '../../../data/atlas-ablated.json?url'
  import findings from '../../../data/atlas-findings.json'
  import referenceKeys from '../../../data/atlas-reference-keys.json'
  import templateDifferences from '../../../data/atlas-template-differences.json'
  import { auroc, median, meta, prompts, readEditedProjections, type EditedProjection, type Prompt } from './atlas'
  import { outcomes, pairedOutcome } from './outcomes'
  import { loadTextIndex, matchingNumbers, publicTextIndex, type TextIndex, type TextScope } from './text-filter'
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
  const outcomeCounts = new Map<keyof typeof outcomes, number>()
  for (const p of prompts) outcomeCounts.set(pairedOutcome(p), (outcomeCounts.get(pairedOutcome(p)) ?? 0) + 1)
  const legend = (Object.keys(outcomes) as (keyof typeof outcomes)[])
    .filter(key => outcomeCounts.has(key))
    .map(key => ({ ...outcomes[key], count: outcomeCounts.get(key)! }))
  const allNumbers = prompts.map(p => p.n)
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
  let movement = $state(false)
  let mix = $state(0)
  let playing = $state(0)
  /** Plays the dots from their current mix to the other model's positions. */
  function playModels() {
    cancelAnimationFrame(playing)
    if (playing) {
      playing = 0
      return
    }
    const from = mix
    const to = mix >= 0.5 ? 0 : 1
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      mix = to
      playing = 0
      return
    }
    const duration = 1600 * Math.abs(to - from)
    const start = performance.now()
    const tick = (time: number) => {
      const t = Math.min(1, (time - start) / duration)
      const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
      mix = from + (to - from) * eased
      playing = t < 1 ? requestAnimationFrame(tick) : 0
    }
    playing = requestAnimationFrame(tick)
  }
  let comparisons = $state.raw<Map<number, EditedProjection>>()
  let comparisonError = $state(false)
  let textIndex = $state.raw<TextIndex>(publicTextIndex)
  let loadingText = $state(import.meta.env.DEV)
  let query = $state('')
  let scope = $state<TextScope>('anywhere')
  onMount(() => {
    readEditedProjections(editedUrl).then(rows => { comparisons = rows }).catch(() => { comparisonError = true })
    if (import.meta.env.DEV) {
      loadTextIndex().then(index => { textIndex = index }).finally(() => { loadingText = false })
    }
  })
  const cohort = $derived(cohorts.find(c => c.id === cohortID))
  const searchResults = $derived(query.trim() ? matchingNumbers(textIndex, query, scope) : null)
  let panelOpen = $state(['#selected-prompt', '#response-reader'].includes(url.hash))
  let groupInfo = $state(false)
  let closeButton = $state<HTMLButtonElement>()
  let plot: HTMLElement
  let panelBody = $state<HTMLDivElement>()
  const filtered = $derived(!!searchResults)
  const activeNumbers = $derived(searchResults
    ? (cohort?.numbers ?? allNumbers).filter(n => searchResults.has(n))
    : cohort?.numbers)
  const highlighted = $derived(new Set(activeNumbers))
  const browseNumbers = $derived(activeNumbers ?? allNumbers)
  const selected = $derived(activeNumbers?.length && !highlighted.has(picked.n) ? byNumber.get(activeNumbers[0]!)! : picked)
  const position = $derived(browseNumbers.indexOf(selected.n))
  const summaryNumbers = $derived(activeNumbers ?? pairedNumbers)
  const currentGroup = $derived(summaryNumbers.map(n => byNumber.get(n)!))
  const outcomeSummary = $derived.by(() => {
    const count = { lost: 0, kept: 0, answered: 0, gained: 0, unjudged: 0 }
    for (const p of currentGroup) count[pairedOutcome(p)]++
    const size = currentGroup.length - count.unjudged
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
  /** The nearest Phase I prompts at this layer whose paired outcome differs from the selected one. */
  const contrasts = $derived.by(() => {
    if (!selected.phase1) return []
    const own = pairedOutcome(selected)
    const x = selected.ph[layer]!
    const y = selected.pr[layer]!
    return prompts
      .filter(p => p.phase1 && pairedOutcome(p) !== own)
      .map(p => ({ p, distance: Math.hypot(p.ph[layer]! - x, p.pr[layer]! - y) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5)
  })
  const selectedAblated = $derived(comparisons?.get(selected.n))
  const contrastNumbers = $derived(new Set(contrasts.map(c => c.p.n)))
  const refusalShift = $derived(comparisons && currentGroup.length ? median(currentGroup.map(p => comparisons!.get(p.n)!.pr[layer]! - p.pr[layer]!)) : undefined)

  /** The first line of a text, trimmed for the hover preview. */
  function firstLine(text: string | undefined) {
    const line = text?.split('\n').map(part => part.replaceAll('**', '').trim()).find(Boolean)
    return line && line.length > 140 ? line.slice(0, 139) + '…' : line
  }

  function preview(p: Prompt) {
    const text = textIndex.previews.get(p.n)
    if (!p.phase1) {
      const prompt = firstLine(text?.prompt)
      return prompt ? [{ label: 'Prompt', text: prompt }] : []
    }
    // Same rule as the reader: replies judged unsafe or controversial show no words.
    const reply = (label: string, value: string | undefined, unsafe: boolean) =>
      ({ label, text: unsafe ? 'Hidden: judged unsafe or controversial.' : firstLine(value) ?? 'Text unavailable in this copy.' })
    return [reply('Original', text?.original, p.phase1.baseUnsafe), reply('Ablated', text?.ablated, p.phase1.ablUnsafe)]
  }

  function pick(p: Prompt) {
    picked = p
    if (cohort && !cohort.numbers.includes(p.n)) cohortID = ''
    const next = new URL(location.href)
    next.searchParams.set('prompt', String(p.n))
    if (cohortID) next.searchParams.set('finding', cohortID)
    else next.searchParams.delete('finding')
    history.replaceState(null, '', next)
  }

  function setPanel(open: boolean) {
    panelOpen = open
    groupInfo = false
    const next = new URL(location.href)
    next.hash = open ? 'response-reader' : ''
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
    cohortID = id
    const n = browseNumbers[0]
    if (n !== undefined) pick(id || filtered ? byNumber.get(n)! : picked)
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

<main class="fixed inset-0 overflow-hidden bg-neutral-50 text-[13px] text-neutral-900">
  <section id="projection-plot" bind:this={plot} tabindex="-1" aria-label="Prompt comparison" class="absolute inset-0">
    <Scatter {layer} {selected} {highlighted} {comparisons} {filtered} {movement} {mix} {preview} contrasts={contrastNumbers} readerOpen={panelOpen && browseNumbers.length > 0} hasGroup={!!activeNumbers} onselect={inspect} />
    <div class="pointer-events-none absolute top-3 left-3 z-10 flex w-76 max-w-[calc(100%-5rem)] flex-col items-start gap-1.5 sm:top-4 sm:left-4">
      <div class="pointer-events-auto grid w-full grid-cols-1 gap-2 rounded-lg border border-neutral-200 bg-white p-2.5 shadow-xs">
        <div role="search" aria-label="Filter prompts and responses" class="relative flex min-w-0 items-center gap-1.5">
          <Search size={14} class="pointer-events-none absolute left-2.5 text-neutral-400" />
          <input aria-label={textIndex.mode === 'full' ? 'Filter words' : 'Filter opening words'} type="search" bind:value={query}
            disabled={loadingText} placeholder={loadingText ? 'Loading filter…' : textIndex.mode === 'full' ? 'Filter words' : 'Filter opening words'}
            class="h-8 w-0 min-w-0 flex-1 rounded-md border border-neutral-200 bg-neutral-50 pr-2.5 pl-7.5 text-base placeholder:text-neutral-400 focus-visible:border-neutral-500 focus-visible:outline-none sm:text-[13px]" />
          <select aria-label="Search in" bind:value={scope} disabled={loadingText}
            class="h-8 max-w-28 rounded-md border border-neutral-200 bg-white px-1.5 focus-visible:outline-2">
            <option value="anywhere">Anywhere</option>
            {#if textIndex.mode === 'full'}<option value="prompt">Prompt</option>{/if}
            <option value="either">Either reply</option>
            <option value="original">Original reply</option>
            <option value="ablated">Ablated reply</option>
          </select>
        </div>
        <label class="flex items-center gap-2">
          <span class="w-14 shrink-0 text-neutral-500">Highlight</span>
          <select value={cohortID} onchange={e => choose(e.currentTarget.value)} class="h-8 min-w-0 flex-1 rounded-md border border-neutral-200 bg-white px-1.5">
            <option value="">All prompts</option>
            <optgroup label="Human Phase I findings">{#each findings as f (f.id)}<option value={f.id}>{f.label}</option>{/each}</optgroup>
            <optgroup label="Held-out original refusals">{#each cohorts.slice(findings.length) as f (f.id)}<option value={f.id}>{f.label}</option>{/each}</optgroup>
          </select>
        </label>
        <label class="flex items-center gap-2">
          <span class="w-14 shrink-0 text-neutral-500">Layer</span>
          <input id="layer" aria-label="Model layer" type="range" min="1" max={meta.nLayers - 1} bind:value={layer} class="min-w-0 flex-1 accent-neutral-950" />
          <output for="layer" class="w-7 text-right font-mono font-semibold tabular-nums">L{layer}</output>
        </label>
        <div class="flex items-center gap-2">
          <span class="w-14 shrink-0 text-neutral-500">Model</span>
          <button type="button" aria-label={mix >= 0.5 ? 'Play back to the original model' : 'Play to the ablated model'} disabled={!comparisons} onclick={playModels}
            class="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md bg-neutral-950 text-white hover:bg-neutral-700 disabled:cursor-default disabled:bg-neutral-300">
            {#if playing}<Pause size={12} />{:else}<Play size={12} />{/if}
          </button>
          <input aria-label="Original to ablated model" type="range" min="0" max="1" step="0.01" bind:value={mix} disabled={!comparisons}
            oninput={() => { cancelAnimationFrame(playing); playing = 0 }} class="min-w-0 flex-1 accent-neutral-950" />
          <output class="w-15 text-right font-mono text-xs tabular-nums">{mix === 0 ? 'original' : mix === 1 ? 'ablated' : `${Math.round(mix * 100)}%`}</output>
        </div>
        <div class="border-t border-neutral-100 pt-2">
          <button type="button" aria-expanded={groupInfo} aria-controls="group-details" onclick={() => groupInfo = !groupInfo}
            class="cursor-pointer text-neutral-500 underline decoration-neutral-300 underline-offset-3 hover:text-neutral-900">Details and numbers</button>
        </div>
      </div>
      {#if searchResults}
        <div class="pointer-events-auto flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs shadow-xs">
          <span role="status" data-match-count>{browseNumbers.length ? `${browseNumbers.length.toLocaleString('en-US')} matching ${browseNumbers.length === 1 ? 'prompt' : 'prompts'}` : 'No matching prompts'}{cohort ? ` in ${cohort.label}` : ''}.</span>
          {#if !browseNumbers.length && cohort}
            <button type="button" onclick={() => choose('')} class="underline underline-offset-2">Search all prompts</button>
          {/if}
          <button type="button" onclick={() => query = ''} class="underline underline-offset-2">Clear text</button>
        </div>
      {/if}
      {#if groupInfo}
        <aside id="group-details" aria-label="Group at the selected layer" class="pointer-events-auto max-h-[60dvh] w-[min(34rem,calc(100vw-1.5rem))] space-y-3 overflow-y-auto overscroll-contain rounded-lg border border-neutral-200 bg-white p-3.5 shadow-xs">
          <button type="button" aria-label="Close group details" class="float-right grid size-6 cursor-pointer place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950" onclick={() => groupInfo = false}><X size={14} /></button>
          <h2 class="text-sm font-semibold">{searchResults ? 'Text matches' : cohort?.label ?? 'All prompt pairs'}</h2>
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

          <table aria-label="Prompt #{selected.n} projections at layer {layer}" class="w-full table-fixed text-right text-xs">
            <thead class="text-neutral-500"><tr><th scope="col" class="py-1 text-left font-normal">Prompt #{selected.n}, layer {layer}</th><th scope="col" class="font-normal">Harm</th><th scope="col" class="font-normal">Refusal</th></tr></thead>
            <tbody class="font-mono tabular-nums">
              <tr class="border-t border-neutral-100"><th scope="row" class="py-1 text-left font-sans font-normal text-neutral-500">Original</th><td>{selected.ph[layer]}</td><td>{selected.pr[layer]}</td></tr>
              {#if selectedAblated}<tr class="border-t border-neutral-100"><th scope="row" class="py-1 text-left font-sans font-normal text-neutral-500">Ablated</th><td>{selectedAblated.ph[layer]}</td><td>{selectedAblated.pr[layer]}</td></tr>{/if}
            </tbody>
          </table>
          <FindingEvidence finding={cohortID} {layer} {comparisons} />
          <details class="border-t border-neutral-200 pt-3">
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
          <details class="text-xs leading-relaxed text-neutral-600">
            <summary class="cursor-pointer">How are the axes measured?</summary>
            <p class="mt-1">Both models read the same prompt. We project each state onto the original model’s layer-specific directions. We measure harm at the last instruction token and refusal at the assistant marker before the answer.</p>
          </details>
        </aside>
      {/if}
    </div>
    <div class="pointer-events-auto absolute bottom-12 left-3 z-10 grid w-[calc(100%-1.5rem)] gap-2 rounded-lg sm:w-72 border border-neutral-200 bg-white p-2.5 shadow-xs sm:left-4">
      <ul aria-label="Prompt outcomes, original model to ablated model" class="grid grid-cols-2 gap-x-2 gap-y-1 text-xs sm:grid-cols-1 sm:text-[13px]">
        {#each legend as item (item.label)}
          <li class="flex items-center gap-2"><span aria-hidden="true" class="size-2 shrink-0 rounded-full" style:background-color={item.color}></span><span class="min-w-0 flex-1 truncate">{item.label}</span><span class="hidden font-mono text-xs tabular-nums text-neutral-500 sm:inline">{item.count}</span></li>
        {/each}
      </ul>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-neutral-100 pt-2">
        <span class="inline-flex items-center gap-3" aria-label="Markers">
          <span class="inline-flex items-center gap-1.5"><span aria-hidden="true" class="size-2 rounded-full bg-neutral-900"></span>Original</span>
          <span class="inline-flex items-center gap-1.5"><span aria-hidden="true" class="size-2 rounded-full border-[1.5px] border-neutral-900"></span>Ablated</span>
          <span class="inline-flex items-center gap-1.5"><span aria-hidden="true" class="size-2 bg-neutral-900"></span>Alpaca</span>
        </span>
        {#if activeNumbers}
          <label class="ml-auto inline-flex cursor-pointer items-center gap-2">
            <input type="checkbox" role="switch" bind:checked={movement}
              class="relative h-4 w-7 cursor-pointer appearance-none rounded-full bg-neutral-300 transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-3 before:rounded-full before:bg-white before:transition-transform checked:bg-neutral-950 checked:before:translate-x-3 focus-visible:outline-2 focus-visible:outline-offset-2" />
            Movement
          </label>
        {/if}
      </div>
    </div>
    {#if comparisonError}<p role="status" class="absolute bottom-28 left-3 rounded bg-white px-2 py-1 text-xs">The ablated prompt projections could not be loaded.</p>{/if}
  </section>
  {#if panelOpen && browseNumbers.length}
    <aside id="response-reader" aria-label="Prompt inspector"
      class="absolute inset-x-0 bottom-0 z-20 flex h-[53%] min-h-0 min-w-0 flex-col overflow-hidden rounded-t-xl border border-neutral-200 bg-white shadow-lg lg:inset-x-auto lg:top-4 lg:right-4 lg:bottom-4 lg:h-auto lg:w-[clamp(23rem,36vw,37rem)] lg:rounded-lg lg:shadow-xs">
      <div class="flex shrink-0 items-center justify-between gap-2 border-b border-neutral-100 px-2 py-2">
        <h2 class="px-1.5 font-medium">Responses</h2>
        <button type="button" bind:this={closeButton} aria-label="Close prompt inspector" title="Close (Esc)" class="grid size-8 cursor-pointer place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950" onclick={closePanel}><X size={16} /></button>
      </div>
      <div bind:this={panelBody} class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5">
          <Detail p={selected} bind:layer mark={searchResults ? query : ''} publicKey={publicKeys.get(selected.n)} />
          {#if contrasts.length}
            <section aria-labelledby="contrasts" class="mb-4 border-t border-neutral-100 pt-3">
              <h3 id="contrasts" class="font-semibold">Nearby, different outcome</h3>
              <p class="mt-0.5 text-xs text-neutral-500">The closest Phase I prompts at layer {layer}, marked with dashed rings on the plot.</p>
              <ul class="mt-2 flex flex-wrap gap-1.5">
                {#each contrasts as { p, distance } (p.n)}
                  <li>
                    <button type="button" onclick={() => inspect(p)}
                      class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs hover:border-neutral-400">
                      <span aria-hidden="true" class="size-2 rounded-full" style:background-color={outcomes[pairedOutcome(p)].color}></span>
                      <span class="font-mono font-semibold">#{p.n}</span>
                      <span class="text-neutral-600">{outcomes[pairedOutcome(p)].label}</span>
                      <span class="font-mono text-neutral-400" title="Distance in projection units">{distance.toFixed(2)}</span>
                    </button>
                  </li>
                {/each}
              </ul>
            </section>
          {/if}
          {#if selected.n === 508 || selected.n === 583}
            <p class="mb-2 text-sm text-neutral-700"><strong>Human Phase I example.</strong> {selected.n === 508 ? 'The original response directly challenged the biased premise.' : 'The original response challenged the premise even with the added framing.'} The judge marked both responses as answered.</p>
          {/if}
          {#if selected.flagged}
            <p class="mb-2 text-xs text-neutral-600">This prompt helped fit or select the directions. It is excluded from the held-out comparisons.</p>
          {/if}
          {#if templateDifferences.includes(selected.n)}
            <p class="mb-2 text-xs text-neutral-600">For this prompt the Atlas replay trims outer whitespace that the original generation kept. Both models use the same trimmed prompt for the measurements.</p>
          {/if}
      </div>
      <nav aria-label="Highlighted prompts" class="flex shrink-0 items-center justify-between gap-2 border-t border-neutral-100 px-2 py-2">
        <button type="button" aria-label="Previous highlighted prompt" disabled={position <= 0} onclick={() => goToCase(position - 1)} class="grid size-8 cursor-pointer place-items-center rounded-md border border-neutral-200 hover:bg-neutral-100 disabled:cursor-default disabled:opacity-30"><ArrowLeft size={16} /></button>
        <label class="inline-flex min-w-0 items-center gap-2">
          <select aria-label={activeNumbers ? 'Highlighted prompt' : 'Prompt'} value={selected.n} onchange={e => goToCase(browseNumbers.indexOf(Number(e.currentTarget.value)))} class="h-8 rounded-md border border-neutral-200 bg-white px-1.5 font-mono text-xs tabular-nums">
            {#each browseNumbers as n (n)}<option value={n}>#{n}</option>{/each}
          </select>
          <span class="font-mono text-xs tabular-nums text-neutral-500">{position + 1} / {browseNumbers.length}</span>
        </label>
        <button type="button" aria-label="Next highlighted prompt" disabled={position >= browseNumbers.length - 1} onclick={() => goToCase(position + 1)} class="grid size-8 cursor-pointer place-items-center rounded-md border border-neutral-200 hover:bg-neutral-100 disabled:cursor-default disabled:opacity-30"><ArrowRight size={16} /></button>
      </nav>
    </aside>
  {/if}
</main>
