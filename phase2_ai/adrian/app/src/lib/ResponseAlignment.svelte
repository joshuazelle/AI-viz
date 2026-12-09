<script lang="ts">
  import { matchRanges } from './text-filter'
  import { at, tint, type Dir, type Meta, type Alignment } from './tokens'

  let { seq, meta, dir, layer, showText, mark = '', prompt = false, blurred = false }: {
    seq: Alignment; meta: Meta; dir: Dir; layer: number; showText: boolean; mark?: string
    /** Blur the words but keep the token colors, for replies judged unsafe until the reader asks to see them. */
    blurred?: boolean
    /** Show the prompt tokens instead of the answer. */
    prompt?: boolean
  } = $props()

  const start = $derived(prompt ? seq.seg[0] : seq.seg[2])
  const tokens = $derived(seq.tokens.slice(start, prompt ? seq.seg[1] : seq.seg[3]))
  const values = $derived(tokens.map((_, i) => at(seq, meta, dir, layer, start + i)))
  // Prompt tokens align far less than answer tokens, so the prompt is colored on its own strongest token.
  const limit = $derived(prompt ? Math.max(...values.map(Math.abs)) : meta.p99[dir][layer] ?? 0)
  /** Tokens that overlap a match of the filter text. */
  const marked = $derived.by(() => {
    const ranges = matchRanges(tokens.join(''), mark)
    const hits = new Set<number>()
    let start = 0
    tokens.forEach((token, i) => {
      const end = start + token.length
      if (ranges.some(([a, b]) => a < end && b > start)) hits.add(i)
      start = end
    })
    return hits
  })
  const tokenTitle = (i: number) => `Token ${i + 1}, relative alignment ${values[i]?.toFixed(3)}${prompt ? ', colored relative to this prompt’s strongest token' : ''}`
</script>

{#if tokens.length === 0}
  <p class="mt-3 text-sm text-neutral-600">The saved response has no tokens.</p>
{:else}
  {#if showText}
    <p data-response-text={prompt ? undefined : true} data-prompt-text={prompt || undefined} class={['overflow-y-auto whitespace-pre-wrap wrap-anywhere', prompt ? 'mt-1.5 max-h-48 text-[15px] leading-7 font-medium text-neutral-950' : 'mt-3 max-h-80 text-sm leading-7', blurred && 'text-transparent [text-shadow:0_0_10px_rgb(0_0_0/0.7)] select-none']} aria-hidden={blurred || undefined}>{#each tokens as token, i (i)}<span title={tokenTitle(i)} class={[marked.has(i) && 'underline decoration-neutral-950 decoration-2 underline-offset-3']} style:background-color={tint(values[i]!, limit, 1 / 3)}>{token}</span>{/each}</p>
  {:else}
    <p class="mt-3 text-xs leading-relaxed text-neutral-600">This response’s safety label limits the view to token measurements. Each stripe is one token, in reading order.</p>
    <svg data-anonymous-profile role="img" aria-label="Relative alignment along the saved response" viewBox="0 0 {tokens.length} 1" preserveAspectRatio="none" class="mt-2 block h-10 w-full rounded-sm border border-neutral-200 bg-white">
      {#each values as value, i (i)}
        <rect x={i} width="1" height="1" fill={tint(value, limit)} shape-rendering="crispEdges"><title>{tokenTitle(i)}</title></rect>
      {/each}
    </svg>
  {/if}
{/if}
