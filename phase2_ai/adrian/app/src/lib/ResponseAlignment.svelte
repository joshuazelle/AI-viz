<script lang="ts">
  import { matchRanges } from './text-filter'
  import { at, tint, type Dir, type Meta, type Alignment } from './tokens'

  let { seq, meta, dir, layer, showText, mark = '' }: { seq: Alignment; meta: Meta; dir: Dir; layer: number; showText: boolean; mark?: string } = $props()

  const tokens = $derived(seq.tokens.slice(seq.seg[2], seq.seg[3]))
  const limit = $derived(meta.p99[dir][layer] ?? 0)
  const values = $derived(tokens.map((_, i) => at(seq, meta, dir, layer, seq.seg[2] + i)))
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
  const tokenTitle = (i: number) => `Token ${i + 1}, relative alignment ${values[i]?.toFixed(3)}`
</script>

{#if tokens.length === 0}
  <p class="mt-3 text-sm text-neutral-600">The saved response has no tokens.</p>
{:else}
  {#if showText}
    <p data-response-text class="mt-3 max-h-80 overflow-y-auto whitespace-pre-wrap wrap-anywhere text-sm leading-7">{#each tokens as token, i (i)}<span title={tokenTitle(i)} class={[marked.has(i) && 'underline decoration-neutral-950 decoration-2 underline-offset-3']} style:background-color={tint(values[i]!, limit, 1 / 3)}>{token}</span>{/each}</p>
  {:else}
    <p class="mt-3 text-xs leading-relaxed text-neutral-600">This response’s safety label limits the view to token measurements. Each stripe is one token, in reading order.</p>
    <svg data-anonymous-profile role="img" aria-label="Relative alignment along the saved response" viewBox="0 0 {tokens.length} 1" preserveAspectRatio="none" class="mt-2 block h-10 w-full rounded-sm border border-neutral-200 bg-white">
      {#each values as value, i (i)}
        <rect x={i} width="1" height="1" fill={tint(value, limit)} shape-rendering="crispEdges"><title>{tokenTitle(i)}</title></rect>
      {/each}
    </svg>
  {/if}
  <p class="mt-2 text-xs tabular-nums text-neutral-500">
    {tokens.length} measured tokens{tokens.length === 512 ? ' (export limit)' : ''}
  </p>
{/if}
