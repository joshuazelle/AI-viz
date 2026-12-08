<script lang="ts">
  import Atlas from './lib/Atlas.svelte'
  import Averages from './lib/Averages.svelte'
  import { text } from './lib/styles'
  import TokenView from './lib/TokenView.svelte'
  import { findIndex, type Index } from './lib/tokens'

  type Tab = 'tokens' | 'averages' | 'atlas'
  const tabs = [
    ['tokens', 'Tokens'],
    ['averages', 'Averages'],
    ['atlas', 'Atlas'],
  ] as const

  let tab = $state<Tab>('tokens')
  let pub = $state.raw<Index | null>(null)
  let priv = $state.raw<Index | null>(null)
  let selected = $state<string | null>(null)
  let layer = $state(13)

  findIndex('./tokens').then((i) => (pub = i))
  // Only the local dev server serves this folder; elsewhere the Phase I tokens stay hidden.
  findIndex('/private/tokens').then((i) => (priv = i))

  function open(n: number) {
    selected = `p${n}`
    tab = 'tokens'
  }
</script>

<main class="mx-auto max-w-7xl px-6 pb-12">
  <header class="sticky top-0 z-30 -mx-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-neutral-200 bg-white px-6 py-2">
    <h1 class="text-base font-semibold">Refusal inside Qwen3.5-4B</h1>
    <nav class="flex gap-1 text-sm">
      {#each tabs as [k, l] (k)}
        <button
          class={['rounded-md px-2.5 py-1', tab === k ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100']}
          onclick={() => (tab = k)}>{l}</button
        >
      {/each}
    </nav>
    {#if !priv}
      <span class="ml-auto text-xs text-neutral-500">Phase I prompts and answers are shown only on our own machines.</span>
    {/if}
  </header>

  <div class="mt-6">
    {#if tab === 'tokens'}
      <p class={['mb-4 max-w-3xl', text.note]}>
        Each token coloured by how much the model's activation there points along the refusal (or harm) direction, at one
        layer; the heatmap shows every layer. Answers are read by the unmodified model, including the answers the ablated
        model wrote.
      </p>
      {#if pub}
        <TokenView {pub} {priv} bind:selected />
      {:else}
        <p class={text.note}>Loading…</p>
      {/if}
    {:else if tab === 'averages'}
      <Averages bind:layer />
    {:else}
      <Atlas onopen={priv ? open : null} />
    {/if}
  </div>
</main>
