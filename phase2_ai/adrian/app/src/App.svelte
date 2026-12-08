<script lang="ts">
  import { tick } from 'svelte'
  import Atlas from './lib/Atlas.svelte'
  import AtlasStory from './lib/AtlasStory.svelte'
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

  let tab = $state<Tab>('atlas')
  let pub = $state.raw<Index | null>(null)
  let priv = $state.raw<Index | null>(null)
  let selected = $state<string | null>(null)
  let layer = $state(13)
  let atlasScroll = 0

  findIndex('./tokens').then((i) => (pub = i))
  // Only the local dev server serves this folder; elsewhere the Phase I tokens stay hidden.
  findIndex('/private/tokens').then((i) => (priv = i))

  function open(n: number) {
    selected = `p${n}`
    void show('tokens')
  }

  async function show(next: Tab) {
    if (tab === next) return
    if (tab === 'atlas') atlasScroll = window.scrollY
    tab = next
    await tick()
    window.scrollTo(0, next === 'atlas' ? atlasScroll : 0)
  }
</script>

<main class="mx-auto max-w-7xl px-4 pb-12 sm:px-6">
  <header class="sticky top-0 z-30 -mx-4 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 sm:-mx-6 sm:gap-6 sm:px-6">
    <span class="text-sm font-semibold text-slate-950 sm:text-base">Refusal Atlas</span>
    <nav aria-label="Views" class="flex gap-0.5 text-sm sm:gap-1">
      {#each tabs as [k, l] (k)}
        <button
          aria-pressed={tab === k}
          class={['rounded-full px-2.5 py-1.5', tab === k ? 'bg-indigo-100 font-semibold text-indigo-900' : 'text-slate-600 hover:bg-slate-100']}
          onclick={() => show(k)}>{l}</button
        >
      {/each}
    </nav>
  </header>

  <div class="mt-4 sm:mt-6">
    <div hidden={tab !== 'atlas'}>
      <AtlasStory />
      <Atlas onopen={priv ? open : null} />
    </div>
    {#if tab === 'tokens'}
      <p class={['mb-4 max-w-3xl', text.note]}>
        Each token coloured by how much the model's activation there points along the refusal (or harm) direction, at one
        layer; the heatmap shows every layer. Answers are read by the unmodified model, including the answers the ablated
        model wrote.
      </p>
      {#if !priv}
        <p class="mb-4 text-xs text-neutral-500">Phase I prompts and answers are shown only on our own machines.</p>
      {/if}
      {#if pub}
        <TokenView {pub} {priv} bind:selected />
      {:else}
        <p class={text.note}>Loading…</p>
      {/if}
    {:else if tab === 'averages'}
      <Averages bind:layer />
    {/if}
  </div>
</main>
