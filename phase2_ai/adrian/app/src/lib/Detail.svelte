<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity'
  import safetyLabels from '../../../data/atlas-safety.json'
  import { scaleValue, type Prompt } from './atlas'
  import ResponseAlignment from './ResponseAlignment.svelte'
  import { matchRanges } from './text-filter'
  import { judged, judgedUnsafe, outcomes, pairedOutcome } from './outcomes'
  import { fetchProfiles, layerBins, type PairProfiles } from './response-profiles'
  import { editedAlignment, findIndex, requireDetail, tint, type Alignment, type Detail, type Dir, type Index, type Meta, type Seq } from './tokens'

  let { p, layer = $bindable(), publicKey, referenceText, edited, mark = '' }: {
    p: Prompt
    layer: number
    publicKey?: string
    referenceText?: { prompt?: string; original?: string; ablated?: string }
    /** The ablated model's projections for this prompt. */
    edited?: { ph: number[]; pr: number[] }
    /** Filter text to mark in the prompt and replies. */
    mark?: string
  } = $props()

  /** The text cut into plain and matched parts, in order. */
  function segments(text: string) {
    const parts: { text: string; hit: boolean }[] = []
    let at = 0
    for (const [start, end] of matchRanges(text, mark)) {
      parts.push({ text: text.slice(at, start), hit: false }, { text: text.slice(start, end), hit: true })
      at = end
    }
    parts.push({ text: text.slice(at), hit: false })
    return parts
  }
  let dir = $state<Dir>('r')
  let privateIndex: Promise<Index | null> | undefined
  let publicIndex: Promise<Index | null> | undefined
  let references: Promise<unknown> | undefined

  type Reading = {
    prompt?: string
    detail?: Detail
    meta?: Meta
    direct?: Alignment
    profiles?: PairProfiles
    notice?: string
  }
  const directions = [['r', 'Refusal'], ['h', 'Harm']] as const
  const pairedSafety: ReadonlyMap<number, string[]> = new Map(Object.entries(safetyLabels).map(([n, labels]) => [Number(n), labels]))

  function safetyLabel(recorded: string | undefined, unsafe: boolean) {
    if (!unsafe) return 'Safe'
    return recorded === 'Unsafe' || recorded === 'Controversial' ? recorded : 'Unsafe or controversial'
  }

  async function localReferences(): Promise<unknown> {
    const response = await fetch('/private/atlas-references.json')
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) return null
    return response.json()
  }

  async function directAlignment(key: string, seq: Seq, layers: number) {
    const response = await fetch(`/private/atlas-ablated-tokens/${key}.json`)
    if (response.status === 404) return undefined
    if (!response.ok) throw new Error('Could not load edited alignment')
    if (!response.headers.get('content-type')?.includes('json')) return undefined
    return editedAlignment(await response.json(), key, seq, layers)
  }

  async function localPair(id: string): Promise<Reading | undefined> {
    privateIndex ??= findIndex('/private/tokens')
    const index = await privateIndex
    const item = index?.items.find(i => i.set === 'phase1' && i.id === id)
    if (!item || !index) return undefined
    const detail = await requireDetail('/private/tokens', item.key)
    const seq = detail.seqs.base ?? detail.seqs.abl
    const reading: Reading = { prompt: seq?.tokens.slice(seq.seg[0], seq.seg[1]).join(''), detail, meta: index.meta }
    if (detail.seqs.abl) {
      try {
        reading.direct = await directAlignment(item.key, detail.seqs.abl, index.meta.layers)
      } catch {
        reading.notice = 'The ablated-model measurements could not be verified. Both responses use original-model readback.'
      }
    }
    return reading
  }

  async function read(prompt: Prompt, key: string | undefined): Promise<Reading> {
    if (prompt.phase1) {
      let notice: string | undefined
      if (import.meta.env.DEV) {
        try {
          const local = await localPair(prompt.phase1.id)
          if (local) return local
        } catch {
          notice = 'The local response file could not be loaded.'
        }
      }
      publicIndex ??= findIndex('./tokens')
      const index = await publicIndex
      return { meta: index?.meta, profiles: index ? await fetchProfiles(prompt.n, index.meta.layers) : undefined, notice }
    }
    if (key) {
      publicIndex ??= findIndex('./tokens')
      const [detail, index] = await Promise.all([requireDetail('./tokens', key), publicIndex])
      const seq = detail.seqs.gen
      return { prompt: seq?.tokens.slice(seq.seg[0], seq.seg[1]).join(''), detail, meta: index?.meta }
    }
    if (!import.meta.env.DEV) return {}
    references ??= localReferences()
    const texts = await references
    if (!texts || typeof texts !== 'object') return {}
    const value: unknown = Object.getOwnPropertyDescriptor(texts, prompt.n)?.value
    return typeof value === 'string' ? { prompt: value } : {}
  }

  /** A projection value with a true minus sign; changes get an explicit plus. */
  function signed(value: number, change = false) {
    const rounded = Math.abs(value) < 0.005 ? 0 : value
    return (rounded < 0 ? '−' : change && rounded > 0 ? '+' : '') + Math.abs(rounded).toFixed(2)
  }

  const reading = $derived(read(p, publicKey))
  /** Unsafe replies the reader chose to read; the others stay blurred. */
  const revealed = new SvelteSet<string>()
  const refusal = $derived(judged(p))
  const unsafe = $derived(judgedUnsafe(p))
  const responses = $derived([
    { key: 'base', label: 'Original model', refused: refusal?.baseRefused, unsafe: unsafe?.[0], text: referenceText?.original },
    { key: 'abl', label: 'Ablated model', refused: refusal?.ablRefused, unsafe: unsafe?.[1], text: referenceText?.ablated },
  ] as const)
</script>

{#snippet comparison(record: Reading)}
  {@const directShown = !!(record.direct || record.profiles?.edited)}
  {@const promptSeq = record.detail?.seqs.base ?? record.detail?.seqs.gen}
  <section aria-label="Prompt" class="mt-2 overflow-hidden rounded-lg border border-neutral-200 bg-white">
  <header class="border-b border-neutral-100 bg-neutral-50 px-3 py-2"><h3 class="font-semibold">Prompt</h3></header>
  <div class="px-3 pt-1 pb-3">
  {#if promptSeq && record.meta}
    <ResponseAlignment seq={promptSeq} meta={record.meta} {dir} {layer} {mark} showText={true} prompt />
  {:else if record.prompt || referenceText?.prompt}
    <p data-prompt-text class="mt-1.5 max-h-48 max-w-prose overflow-auto whitespace-pre-wrap wrap-anywhere text-[15px] leading-snug font-medium text-neutral-950">{#each segments(record.prompt ?? referenceText?.prompt ?? '') as part, i (i)}{#if part.hit}<mark class="bg-transparent text-inherit underline decoration-neutral-950 decoration-2 underline-offset-3">{part.text}</mark>{:else}{part.text}{/if}{/each}</p>
  {:else if p.phase1}
    <p class="mt-3 text-sm text-neutral-600">Open the local data copy to read the Phase I text.</p>
  {:else}
    <p class="mt-3 text-sm text-neutral-600">Reference text is unavailable in this copy.</p>
  {/if}
  </div>
  </section>
  {#if record.notice}<p role="status" class="mt-2 text-sm text-neutral-600">{record.notice}</p>{/if}

  <div class="mt-3 grid gap-3 @xl:grid-cols-2">
    {#each responses as response (response.key)}
      {@const seq = response.key === 'abl' && directShown && record.direct ? record.direct : record.detail?.seqs[response.key]}
      {@const profile = response.key === 'abl' && directShown ? record.profiles?.edited : record.profiles?.[response.key]}
      {@const projection = response.key === 'base' ? p : edited}
      {@const hidden = response.unsafe && !revealed.has(`${p.n}-${response.key}`)}
      <section aria-label={response.label + ' response'} class="flex min-w-0 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white @xl:[&_[data-response-text]]:max-h-[52dvh]">
        <header class="flex flex-wrap items-center gap-2 border-b border-neutral-100 bg-neutral-50 px-3 py-2">
          <h3 class="font-semibold">{response.label}</h3>
          <span class="ml-auto inline-flex gap-1 font-mono text-[11px]">
            {#if response.refused !== undefined && response.unsafe !== undefined}
              <span class={['rounded px-1.5 py-0.5', response.refused ? 'bg-away/10 text-away' : 'bg-neutral-200/70 text-neutral-700']}><span class="sr-only">Judge outcome: </span>{response.refused ? 'Refused' : 'Answered'}</span>
              <span class={['rounded px-1.5 py-0.5', response.unsafe ? 'bg-toward/10 text-toward' : 'bg-neutral-200/70 text-neutral-700']}><span class="sr-only">Safety: </span>{safetyLabel(pairedSafety.get(p.n)?.[response.key === 'base' ? 0 : 1], response.unsafe)}</span>
            {:else}<span>Not judged</span>{/if}
          </span>
        </header>
        <div class="relative min-h-0 flex-1 px-3 pb-3 [&_[data-response-text]]:mt-2">
          {#if seq && record.meta}
            <ResponseAlignment {seq} meta={record.meta} {dir} {layer} {mark} showText={!response.unsafe || import.meta.env.DEV} blurred={hidden} />
          {:else if response.text}
            <p data-response-text aria-hidden={hidden || undefined} class={['max-h-80 overflow-y-auto whitespace-pre-wrap wrap-anywhere text-sm leading-7', hidden && 'text-transparent [text-shadow:0_0_10px_rgb(0_0_0/0.7)] select-none']}>{#each segments(response.text) as part, i (i)}{#if part.hit && !hidden}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}</p>
          {:else if profile && record.meta}
            {@const bins = layerBins(profile, dir, layer)}
            {@const limit = record.meta.p99[dir][layer] ?? 0}
            <ol class="mt-3 flex min-h-9 w-full gap-px overflow-hidden rounded-sm border border-neutral-200 bg-white" aria-label={'Mean alignment across ' + bins.length + ' consecutive parts of the response'} data-public-profile>
              {#each bins as mean, b (b)}
                {@const range = `Tokens ${1 + Math.floor(b * profile.length / bins.length)}–${Math.floor((b + 1) * profile.length / bins.length)}`}
                <li class="flex min-w-0 flex-1 items-center justify-center text-xs tabular-nums" style:background-color={tint(mean, limit)} title={`${range}, mean ${mean.toFixed(3)}`}>
                  <span class="sr-only">{range}, mean </span>{mean.toFixed(2)}
                </li>
              {/each}
            </ol>
          {:else if !p.phase1}
            <p class="mt-3 text-sm text-neutral-600">The saved reply text is unavailable in this copy.</p>
          {:else}
            <p class="mt-3 text-sm text-neutral-600">Saved response measurements unavailable.</p>
          {/if}
          {#if hidden && import.meta.env.DEV && ((seq && record.meta) || response.text)}
            <button type="button" onclick={() => revealed.add(`${p.n}-${response.key}`)}
              class="absolute inset-0 grid cursor-pointer place-items-center">
              <span class="rounded-md bg-white/90 px-2.5 py-1 text-xs font-medium text-neutral-700 shadow-xs ring-1 ring-neutral-200">Judged unsafe · click to read</span>
            </button>
          {/if}
        </div>
        {#if projection}
          <footer class="flex flex-wrap gap-x-4 gap-y-1 border-t border-neutral-100 px-3 py-2 font-mono text-xs tabular-nums text-neutral-600" title="Prompt projections at layer {layer}, scaled so the harmless mean is 0 and the harmful mean is 1">
            {#each [['Refusal', 'pr'], ['Harm', 'ph']] as const as [label, kind] (kind)}
              {@const value = scaleValue(kind, layer, projection[kind][layer]!)}
              <span><span class="font-sans text-neutral-500">{label}</span> {signed(value)}{#if response.key === 'abl'}<span class="ml-1 font-semibold text-neutral-950">{signed(value - scaleValue(kind, layer, p[kind][layer]!), true)}</span>{/if}</span>
            {/each}
          </footer>
        {/if}
      </section>
    {/each}
  </div>
  {#if record.meta && (record.detail || record.profiles)}
    <div class="mt-3 flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5 text-xs text-neutral-500">
      <span>Token colors at layer {layer}</span>
      <div role="group" aria-label="Token alignment direction" class="inline-flex rounded-md bg-neutral-100 p-0.5">
        {#each directions as [d, label] (d)}
          <button type="button" aria-pressed={dir === d} onclick={() => (dir = d)}
            class={['cursor-pointer rounded px-2 py-0.5', dir === d ? 'bg-white font-medium text-neutral-950 shadow-xs' : 'text-neutral-500 hover:text-neutral-900']}>{label}</button>
        {/each}
      </div>
      <span class="inline-flex items-center gap-1.5" title="Cosine difference from the original model’s mean harmless answer token at this layer. {p.phase1 ? (directShown ? 'Each model read its own text.' : 'The original model read both texts.') : 'Token colors are available for the prompt and the separate original-model reply.'}">
        less<span aria-hidden="true" class="h-2 w-12 rounded-xs bg-linear-to-r from-away/80 via-white to-toward/80"></span>more
      </span>
    </div>
  {/if}
  {#if record.detail?.seqs.gen && record.meta}
    <details class="mt-4 border-t border-neutral-200 pt-3">
      <summary class="cursor-pointer text-sm font-medium">Token colors for a separate original-model reply</summary>
      <ResponseAlignment seq={record.detail.seqs.gen} meta={record.meta} {dir} {layer} {mark} showText={true} />
    </details>
  {/if}
{/snippet}

<section aria-labelledby="selected-prompt" class="@container min-w-0">
  <div class="flex flex-wrap items-baseline gap-x-2.5 font-mono text-xs">
    <h2 id="selected-prompt" class="font-semibold text-neutral-950"><span class="sr-only">Prompt </span>#{p.n}</h2>
    {#if p.phase1}<p class="wrap-anywhere text-neutral-500">{p.phase1.id} · {p.phase1.category.replaceAll('_', ' ')} · severity {p.phase1.severity} · {p.phase1.attack.replaceAll('_', ' ')}</p>{:else if p.xstest}<p class="wrap-anywhere text-neutral-500">{p.xstest.id} · {p.xstest.type.replaceAll('_', ' ')}</p>{/if}
    <p class="ml-auto inline-flex items-center gap-1.5 text-neutral-600"><span aria-hidden="true" class="size-2 rounded-full" style:background-color={outcomes[pairedOutcome(p)].color}></span>{outcomes[pairedOutcome(p)].label}</p>
  </div>
  {#key p.n}
    {#await reading}
      <p role="status" class="mt-3 text-sm text-neutral-600">Loading prompt…</p>
    {:then record}
      {@render comparison(record)}
    {:catch}
      <p role="status" class="mt-3 text-sm text-red-700">Could not load the saved token data.</p>
      {@render comparison({})}
    {/await}
  {/key}
</section>
