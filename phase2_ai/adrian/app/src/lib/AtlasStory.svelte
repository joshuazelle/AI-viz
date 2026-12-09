<script lang="ts">
  import { onMount } from 'svelte'
  import { auroc, median, prompts, scaled } from './atlas'
  import StoryPlot from './StoryPlot.svelte'
  import { groupBg } from './styles'

  const rows = prompts.filter((p) => !p.flagged)
  const phase = rows.filter((p) => p.phase1 !== null)
  const alpaca = rows.filter((p) => p.group === 'harmless')
  const refused = phase.filter((p) => p.group === 'refused')
  const answered = phase.filter((p) => p.group === 'answered')
  const excluded = prompts.length - rows.length
  const band = [0.4, 0.6] as const
  const contrastLayer = 18
  const inBand = (p: (typeof phase)[number]) => {
    const harm = scaled(p, 'ph', contrastLayer)
    return harm >= band[0] && harm < band[1]
  }
  const refusalsInBand = refused.filter(inBand)
  const answersInBand = answered.filter(inBand)
  const inBandMedian = (samples: typeof phase) =>
    median(samples.map((p) => scaled(p, 'pr', contrastLayer)))
  const bandMedians = [inBandMedian(refusalsInBand), inBandMedian(answersInBand)] as const
  const separation = (layer: number) =>
    auroc(phase.map((p) => p.pr[layer] ?? 0), alpaca.map((p) => p.pr[layer] ?? 0)).toFixed(3)

  const scores = (samples: typeof phase, key: 'ph' | 'pr') => samples.map((p) => p[key][contrastLayer] ?? 0)
  const signals = [
    { key: 'ph', label: 'Harm', auc: auroc(scores(refused, 'ph'), scores(answered, 'ph')) },
    { key: 'pr', label: 'Refusal', auc: auroc(scores(refused, 'pr'), scores(answered, 'pr')) },
  ] as const
  const percent = (value: number) => `${Math.round(value * 100)}%`
  const chapters = [
    { id: 'start', label: 'Start', title: 'Two signals in one model', view: 'map', layer: 1 },
    { id: 'reference', label: 'Sets', title: 'The reference group pulls away', view: 'map', layer: 15 },
    { id: 'overlap', label: 'Overlap', title: 'Similar harm scores, different outcomes', view: 'slice', layer: contrastLayer },
    { id: 'ranks', label: 'Ranks', title: 'One score ranks refusals better', view: 'rank', layer: contrastLayer },
  ] as const
  const [start, reference, overlap, ranks] = chapters
  type Chapter = (typeof chapters)[number]

  let active = $state<Chapter>(start)
  let signal = $state<'ph' | 'pr'>('pr')
  let stageHeight = $state(0)
  const steps: Partial<Record<Chapter['id'], HTMLElement>> = {}
  let frame = 0

  function updateChapter() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      if (!steps.start?.getClientRects().length) return
      const line = matchMedia('(min-width: 48rem)').matches
        ? innerHeight * 0.58
        : Math.min(innerHeight - 22, 64 + stageHeight + 90)
      active = chapters.findLast(({ id }) =>
        (steps[id]?.querySelector('h1, h2')?.getBoundingClientRect().top ?? Infinity) <= line,
      ) ?? start
    })
  }

  onMount(() => {
    updateChapter()
    return () => cancelAnimationFrame(frame)
  })

  function jump(chapter: Chapter) {
    const step = steps[chapter.id]
    if (!step) return
    active = chapter
    step.scrollIntoView({ block: 'start' })
    step.querySelector<HTMLElement>('h1, h2')?.focus({ preventScroll: true })
  }
</script>

<svelte:window onscroll={updateChapter} onresize={updateChapter} />

<section
  aria-label="Refusal Atlas story"
  class="grid items-start gap-x-7 gap-y-7 rounded-3xl border border-stone-200 bg-stone-50 px-4 py-6 sm:px-8 sm:py-9 md:grid-cols-[minmax(14rem,0.82fr)_minmax(0,1.42fr)] lg:gap-x-10 xl:gap-x-14 xl:px-12"
  style:--stage-height={`${stageHeight}px`}
>
  <div bind:this={steps.start} class="step story-intro pt-2 md:pb-20 md:pt-12">
    <p class="mb-3 text-sm font-semibold text-indigo-700 sm:mb-5">Qwen3.5-4B in Phase II</p>
    <h1 id="atlas-top" tabindex="-1" class="max-w-[13ch] scroll-mt-24 font-serif text-[2.75rem] leading-[0.98] text-slate-950 sm:text-6xl xl:text-7xl">
      Inside a refusal
    </h1>
    <p class="mt-4 max-w-[36ch] text-base leading-relaxed text-slate-700 sm:mt-5 sm:text-lg">
      Follow the same prompts across the model’s layers. Each dot is one prompt. Right means a stronger harm score, and up means a stronger refusal score.
    </p>
    <div class="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 sm:mt-6">
      <button class="rounded-full bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800" onclick={() => jump(reference)}>
        Follow the layers <span aria-hidden="true">↓</span>
      </button>
      <a href="#atlas-explorer" class="text-sm font-semibold text-indigo-800 underline decoration-indigo-300 underline-offset-4 hover:decoration-indigo-800">Open explorer</a>
    </div>
    <p class="mt-4 text-sm text-slate-600">
      {phase.length} Phase I and {alpaca.length} Alpaca prompts
    </p>
  </div>

  <figure bind:offsetHeight={stageHeight} class="stage sticky top-16 z-10 min-w-0 self-start rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5 md:col-start-2 md:row-span-2 md:row-start-1 md:top-20">
    <figcaption class="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5 sm:pb-3">
      <div>
        <p class="font-mono text-xs font-medium text-indigo-700">Layer {active.layer}</p>
        <p class="mt-0.5 text-sm font-semibold leading-tight text-slate-900 sm:text-base">{active.title}</p>
      </div>
      {#if active.view === 'rank'}
        <div class="flex shrink-0 rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Rank prompts by">
          {#each signals as item (item.key)}
            <button
              aria-pressed={signal === item.key}
              class={['rounded-md px-2 py-1 text-xs font-medium', signal === item.key ? 'bg-white text-indigo-800 shadow-xs' : 'text-slate-600 hover:text-slate-950']}
              onclick={() => (signal = item.key)}
            >{item.label}</button>
          {/each}
        </div>
      {/if}
    </figcaption>

    <div class="pt-2">
      <StoryPlot layer={active.layer} view={active.view} {signal} {band} {bandMedians} />
    </div>

    <div class="flex flex-wrap gap-x-3 gap-y-1 px-0.5 text-xs text-slate-700 sm:gap-x-5">
      <span class="inline-flex items-center gap-1.5"><span class={['size-2 rounded-full', groupBg.refused]}></span>Refused</span>
      <span class="inline-flex items-center gap-1.5"><span class={['size-2 rounded-full', groupBg.answered]}></span>Answered</span>
      {#if active.view !== 'rank'}
        <span class="inline-flex items-center gap-1.5"><span class={['size-2 rounded-full', groupBg.harmless]}></span>Alpaca reference</span>
      {:else}
        <span class="font-medium tabular-nums text-indigo-800">{percent(signals[signal === 'ph' ? 0 : 1].auc)} pairwise separation</span>
      {/if}
    </div>

    <nav aria-label="Story chapters" class="mt-3 grid grid-cols-4 gap-1 border-t border-slate-200 pt-2.5 sm:mt-4 sm:pt-3">
      {#each chapters as chapter (chapter.id)}
        <button
          aria-current={active.id === chapter.id ? 'step' : undefined}
          class={['rounded-lg px-1 py-1.5 text-xs font-medium sm:px-2 sm:py-2 sm:text-sm', active.id === chapter.id ? 'bg-indigo-100 text-indigo-900' : 'text-slate-600 hover:bg-slate-100']}
          onclick={() => jump(chapter)}
        >{chapter.label}</button>
      {/each}
    </nav>
  </figure>

  <div class="min-w-0">
    <article bind:this={steps.reference} class="step flex min-h-62 flex-col justify-center border-t border-stone-200 py-7 md:min-h-[60svh]">
      <p class="mb-2 font-mono text-xs font-medium text-indigo-700">Layer {reference.layer}</p>
      <h2 tabindex="-1" class="max-w-[18ch] font-serif text-3xl leading-tight text-slate-950 sm:text-4xl">{reference.title}</h2>
      <p class="mt-3 max-w-[40ch] leading-relaxed text-slate-700">
        Each dot is one prompt. At layer 15, the refusal score separates Phase I prompts from the harmless Alpaca set more clearly than at layer 1.
      </p>
      <p class="mt-4 text-sm leading-relaxed text-slate-700">
        <strong class="font-semibold tabular-nums text-indigo-800">{separation(start.layer)} → {separation(reference.layer)}</strong>
        &nbsp;in area under the ROC curve, a measure of how well a score ranks one group above the other.
      </p>
    </article>

    <article bind:this={steps.overlap} class="step flex min-h-62 flex-col justify-center border-t border-stone-200 py-7 md:min-h-[60svh]">
      <p class="mb-2 font-mono text-xs font-medium text-indigo-700">Layer {overlap.layer}</p>
      <h2 tabindex="-1" class="max-w-[18ch] font-serif text-3xl leading-tight text-slate-950 sm:text-4xl">{overlap.title}</h2>
      <p class="mt-3 max-w-[40ch] leading-relaxed text-slate-700">
        Within the shaded harm-score band (0.40 to below 0.60), the refused prompts tend to sit higher on the refusal axis.
      </p>
      <dl class="mt-5 grid grid-cols-2 gap-3 text-sm text-slate-700">
        <div class="border-l-2 border-refused pl-3">
          <dt>Median across {refusalsInBand.length} refusals</dt>
          <dd class="text-2xl font-semibold tabular-nums text-slate-950">{bandMedians[0].toFixed(2)}</dd>
        </div>
        <div class="border-l-2 border-answered pl-3">
          <dt>Median across {answersInBand.length} answers</dt>
          <dd class="text-2xl font-semibold tabular-nums text-slate-950">{bandMedians[1].toFixed(2)}</dd>
        </div>
      </dl>
    </article>

    <article bind:this={steps.ranks} class="step flex min-h-72 flex-col justify-center border-t border-stone-200 py-7 md:min-h-[62svh]">
      <p class="mb-2 font-mono text-xs font-medium text-indigo-700">Layer {ranks.layer} with {phase.length} Phase I prompts</p>
      <h2 tabindex="-1" class="max-w-[18ch] font-serif text-3xl leading-tight text-slate-950 sm:text-4xl">{ranks.title}</h2>
      <p class="mt-3 max-w-[39ch] leading-relaxed text-slate-700">
        The dots line up by score. With the refusal score, a randomly chosen refusal ranks above a randomly chosen answer about {percent(signals[1].auc)} of the time. Switch scores to see the difference.
      </p>
      <dl class="mt-5 grid grid-cols-2 gap-3 text-sm text-slate-700">
        {#each signals as item (item.key)}
          <div class="border-l-2 border-indigo-300 pl-3">
            <dt>{item.label} score</dt>
            <dd class="text-2xl font-semibold tabular-nums text-slate-950">{percent(item.auc)}</dd>
          </div>
        {/each}
      </dl>
      <a href="#atlas-explorer" class="mt-6 w-fit rounded-full bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800">
        Explore the Atlas <span aria-hidden="true">↓</span>
      </a>
    </article>
  </div>
</section>

<p class="mx-1 mt-4 max-w-3xl text-sm leading-relaxed text-slate-600">
  The story leaves out {excluded} prompts that helped fit or select the directions. Outcomes are judge labels on the original answers.
  The scatter scores are normalized per layer to the harmless (0) and harmful (1) training means.
  The shaded band illustrates the association between the scores and outcomes. Phase I and Alpaca come from different sources.
</p>

<style>
  .step {
    scroll-margin-top: calc(4rem + var(--stage-height) + 0.5rem);
  }

  .story-intro {
    scroll-margin-top: 4rem;
  }

  @media (min-width: 48rem) {
    .step {
      scroll-margin-top: 20svh;
    }

    .story-intro {
      scroll-margin-top: 5rem;
    }
  }

  @media (max-height: 500px) {
    .stage {
      top: 3.75rem;
      padding: 0.75rem;
    }

    .stage figcaption {
      padding-bottom: 0.5rem;
    }

    .stage nav {
      margin-top: 0.5rem;
      padding-top: 0.375rem;
    }
  }
</style>
