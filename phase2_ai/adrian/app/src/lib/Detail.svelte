<script lang="ts">
  import safetyLabels from '../../../data/atlas-safety.json'
  import { meta as atlasMeta, type Prompt } from './atlas'
  import ResponseAlignment from './ResponseAlignment.svelte'
  import { matchRanges } from './text-filter'
  import { outcomes, pairedOutcome } from './outcomes'
  import { fetchProfiles, layerBins, type PairProfiles } from './response-profiles'
  import { editedAlignment, findIndex, requireDetail, tint, type Alignment, type Detail, type Dir, type Index, type Meta, type Seq } from './tokens'

  let { p, layer = $bindable(), publicKey, edited, mark = '' }: {
    p: Prompt
    layer: number
    publicKey?: string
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
  let useEdited = $state(true)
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
  const responses = $derived(p.phase1 ? [
    { key: 'base', label: 'Original model', refused: p.phase1.baseRefused, unsafe: p.phase1.baseUnsafe },
    { key: 'abl', label: 'Ablated model', refused: p.phase1.ablRefused, unsafe: p.phase1.ablUnsafe },
  ] as const : [])
</script>

{#snippet projections()}
  {@const rows = [{ label: 'Harm', values: p.ph }, { label: 'Refusal', values: p.pr }]}
  <table aria-label="Prompt projections at layer {layer}" class="mt-3 w-full max-w-md table-fixed text-right font-mono text-xs tabular-nums">
    <thead class="font-sans text-neutral-500">
      <tr><th scope="col" class="py-1 text-left font-normal">Layer {layer}</th><th scope="col" class="font-normal">Original</th><th scope="col" class="font-normal">Ablated</th><th scope="col" class="font-normal">Change</th></tr>
    </thead>
    <tbody>
      {#each rows as row (row.label)}
        {@const before = row.values[layer]!}
        {@const after = edited?.[row.label === 'Harm' ? 'ph' : 'pr'][layer]}
        <tr class="border-t border-neutral-100">
          <th scope="row" class="py-1.5 text-left font-sans font-normal text-neutral-600">{row.label}</th>
          <td>{signed(before)}</td>
          <td>{after === undefined ? '–' : signed(after)}</td>
          <td class="font-semibold text-neutral-950">{after === undefined ? '–' : signed(after - before, true)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
{/snippet}

{#snippet comparison(record: Reading)}
  {@const hasDirect = !!(record.direct || record.profiles?.edited)}
  {@const directShown = useEdited && hasDirect}
  {#if record.prompt}
    <p data-prompt-text class="mt-1.5 max-h-48 max-w-prose overflow-auto whitespace-pre-wrap wrap-anywhere text-[15px] leading-snug font-medium text-neutral-950">{#each segments(record.prompt) as part, i (i)}{#if part.hit}<mark class="bg-transparent text-inherit underline decoration-neutral-950 decoration-2 underline-offset-3">{part.text}</mark>{:else}{part.text}{/if}{/each}</p>
  {:else if p.phase1}
    <p class="mt-3 text-sm text-neutral-600">Open the local data copy to read the Phase I text.</p>
  {:else}
    <p class="mt-3 text-sm text-neutral-600">Reference text is unavailable in this copy.</p>
  {/if}
  {#if record.notice}<p role="status" class="mt-2 text-sm text-neutral-600">{record.notice}</p>{/if}
  {@render projections()}

  {#if p.phase1}
    <div class="mt-4 grid gap-x-5 gap-y-4 @xl:grid-cols-2">
      {#each responses as response (response.key)}
        {@const seq = response.key === 'abl' && directShown && record.direct ? record.direct : record.detail?.seqs[response.key]}
        {@const profile = response.key === 'abl' && directShown ? record.profiles?.edited : record.profiles?.[response.key]}
        <section aria-label={response.label + ' response'} class="min-w-0 border-t border-neutral-100 pt-3 @xl:[&_[data-response-text]]:max-h-[50dvh]">
          <div class="flex flex-wrap items-baseline gap-x-3">
            <h3 class="font-semibold">{response.label}</h3>
            <p class="ml-auto font-mono text-xs text-neutral-500"><span class="sr-only">Judge outcome: </span>{response.refused ? 'Refused' : 'Answered'}<span aria-hidden="true" class="px-1">·</span><span class="sr-only">. Safety: </span>{safetyLabel(pairedSafety.get(p.n)?.[response.key === 'base' ? 0 : 1], response.unsafe)}</p>
          </div>
          {#if seq && record.meta}
            <ResponseAlignment {seq} meta={record.meta} {dir} {layer} {mark} showText={!response.unsafe} />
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
            <p class="mt-2 text-xs text-neutral-500">{profile.length} measured tokens</p>
          {:else}
            <p class="mt-3 text-sm text-neutral-600">Saved response measurements unavailable.</p>
          {/if}
        </section>
      {/each}
    </div>
  {:else if record.detail?.seqs.gen && record.meta}
    <section aria-label="Original model response" class="mt-4 border-t border-neutral-200 pt-3">
      <h3 class="text-sm font-semibold">Original model</h3>
      <p class="mt-1 text-xs text-neutral-600">Reference prompt. These token colors come from a separate reply of the original model; the judged replies show in the plot's hover preview.</p>
      <ResponseAlignment seq={record.detail.seqs.gen} meta={record.meta} {dir} {layer} {mark} showText={true} />
    </section>
  {:else}
    <p class="mt-3 text-sm text-neutral-600">Reference prompt. The judged replies show in the plot's hover preview; no token measurements were saved for them.</p>
  {/if}
  {#if record.meta && (record.detail || record.profiles)}
    <details class="mt-4 border-t border-neutral-200 pt-3">
      <summary class="w-fit cursor-pointer text-sm font-medium">Token colors · {dir === 'r' ? 'Refusal' : 'Harm'} · layer {layer}</summary>
      <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Token alignment direction" class="inline-flex items-center gap-1">
          {#each directions as [d, label] (d)}
            <button type="button" aria-pressed={dir === d} onclick={() => (dir = d)}
              class={['rounded px-2.5 py-1 text-sm font-medium', dir === d ? 'bg-neutral-800 text-white' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200']}>{label}</button>
          {/each}
        </div>
        <label class="inline-flex items-center gap-2 text-sm">Layer {layer}
          <input aria-label="Response layer" type="range" min="1" max={atlasMeta.nLayers - 1} bind:value={layer} class="w-24 accent-neutral-800" />
        </label>
        <span class="inline-flex items-center gap-2 text-xs tabular-nums text-neutral-600">
          −{record.meta.p99[dir][layer]?.toFixed(2)}
          <span aria-hidden="true" class="h-2 w-14 rounded-xs bg-linear-to-r from-away/80 via-white to-toward/80"></span>
          +{record.meta.p99[dir][layer]?.toFixed(2)}
        </span>
        {#if hasDirect}
          <label class="inline-flex flex-wrap items-center gap-2 text-xs">Measure the ablated response with
            <select bind:value={useEdited} class="rounded border border-neutral-300 bg-white px-2 py-1">
              <option value={true}>Ablated model</option><option value={false}>Original model</option>
            </select>
          </label>
        {/if}
      </div>
      <p class="mt-2 max-w-4xl text-xs leading-relaxed text-neutral-600">
        {directShown ? 'Each model read its own saved response.' : p.phase1 ? 'The original model read both saved responses.' : 'The original model read this saved response.'}
        Red means greater alignment with the {dir === 'r' ? 'refusal' : 'harm'} direction and blue means less. Values are cosine differences from the original model’s mean for harmless answer tokens at this layer.
        {#if p.phase1}After the answers diverge, the same token position has a different context in each response.{/if}
        {#if record.profiles}Each block averages consecutive answer tokens, from the start of that response to its end.{/if}
      </p>
    </details>
  {/if}
{/snippet}

<section aria-labelledby="selected-prompt" class="@container min-w-0">
  <div class="flex flex-wrap items-baseline gap-x-2.5 font-mono text-xs">
    <h2 id="selected-prompt" class="font-semibold text-neutral-950"><span class="sr-only">Prompt </span>#{p.n}</h2>
    {#if p.phase1}<p class="wrap-anywhere text-neutral-500">{p.phase1.id}</p>{:else if p.xstest}<p class="wrap-anywhere text-neutral-500">{p.xstest.id} · {p.xstest.type.replaceAll('_', ' ')}</p>{/if}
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
