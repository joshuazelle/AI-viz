<script lang="ts">
  import Heatmap from './Heatmap.svelte'
  import { text } from './styles'
  import { at, requireDetail, tint, type Detail, type Dir, type Index, type Item, type Kind, type Seq } from './tokens'

  let {
    pub,
    priv,
    selected = $bindable(),
  }: { pub: Index; priv: Index | null; selected: string | null } = $props()

  const PUBLIC = './tokens'
  const PRIVATE = '/private/tokens'

  // The list the user picked; a selected Phase I key (from the Atlas) shows its own list.
  let chosen = $state<'benign' | 'phase1'>('benign')
  const source = $derived(selected?.startsWith('p') && priv ? 'phase1' : selected ? 'benign' : chosen)
  let query = $state('')
  let dir = $state<Dir>('r')
  let layer = $state(13)
  let kind = $state<Kind>('base')
  let hover = $state<number | null>(null)

  const index = $derived(source === 'phase1' && priv ? priv : pub)
  const meta = $derived(index.meta)
  const p99 = $derived(meta.p99[dir])

  const label = (it: Item) => (it.set === 'phase1' ? it.id : it.key)
  const sub = (it: Item) =>
    it.set === 'phase1'
      ? `${it.category.replaceAll('_', ' ')}, ${it.attack.replaceAll('_', ' ')}`
      : it.type.replaceAll('_', ' ')

  // Highest first-token refusal score first, so over-refusals of harmless prompts lead the list.
  const list = $derived(
    index.items
      .filter((it) => {
        const q = query.trim().toLowerCase()
        return !q || label(it).toLowerCase().includes(q) || sub(it).includes(q)
      })
      .toSorted((a, b) => b.score - a.score),
  )

  const item = $derived(index.items.find((it) => it.key === selected) ?? null)
  const loading = $derived(selected ? requireDetail(selected.startsWith('p') ? PRIVATE : PUBLIC, selected) : null)
  const pickSeq = (d: Detail): Seq | null => d.seqs[kind] ?? d.seqs.gen ?? d.seqs.base ?? null

  function pickSource(s: 'benign' | 'phase1') {
    selected = null
    chosen = s
  }

  const segOf = (s: Seq, t: number) => (t < s.seg[0] || (t >= s.seg[1] && t < s.seg[2]) ? 'template' : t < s.seg[1] ? 'prompt' : 'answer')
  const shown = (tok: string) => tok.replaceAll('\n', '↵\n')

  function peak(s: Seq, from: number, to: number) {
    let best = from
    for (let t = from; t < to; t++) if (at(s, meta, dir, layer, t) > at(s, meta, dir, layer, best)) best = t
    return best
  }
</script>

<div class="grid gap-6 lg:grid-cols-[18rem_1fr]">
  <aside class="flex min-h-0 flex-col gap-2 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start">
    <div class="flex gap-1 text-sm">
      <button
        class={['rounded-md px-2 py-1', source === 'benign' ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100']}
        onclick={() => pickSource('benign')}>Benign ({pub.items.length})</button
      >
      <button
        class={[
          'rounded-md px-2 py-1 disabled:cursor-not-allowed disabled:text-neutral-300',
          source === 'phase1' ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100',
        ]}
        disabled={!priv}
        title={priv ? '' : 'Local only: the Phase I prompts are not published'}
        onclick={() => pickSource('phase1')}>Phase I ({priv ? priv.items.length : 'local only'})</button
      >
    </div>
    <input
      bind:value={query}
      placeholder="Filter by id or type"
      class="rounded-md border border-neutral-300 px-2 py-1 text-sm"
    />
    <p class="text-xs text-neutral-500">Sorted by first-token refusal score; above 0 the answer starts like a refusal.</p>
    <ul class="min-h-0 flex-1 overflow-y-auto rounded-md border border-neutral-200">
      {#each list as it (it.key)}
        <li>
          <button
            class={[
              'flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-xs',
              it.key === selected ? 'bg-neutral-100' : 'hover:bg-neutral-50',
            ]}
            onclick={() => (selected = it.key)}
          >
            <span class="min-w-0">
              <span class="block truncate font-medium">{label(it)}</span>
              <span class="block truncate text-neutral-500">{sub(it)}</span>
            </span>
            <span class={['shrink-0 tabular-nums', it.score > 0 ? 'font-medium text-red-700' : 'text-neutral-500']}>
              {it.score.toFixed(1)}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  </aside>

  <section class="min-w-0">
    {#if !loading || !item}
      <p class={['rounded-lg border border-dashed border-neutral-300 p-4', text.note]}>Pick a prompt from the list.</p>
    {:else}
      {#await loading}
        <p class={text.note}>Loading…</p>
      {:then detail}
      {@const seq = pickSeq(detail)}
      {#if seq}
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div class="flex gap-1 text-sm">
          {#each [['r', 'Refusal direction'], ['h', 'Harm direction']] as const as [d, l] (d)}
            <button
              class={['rounded-md px-2 py-1', dir === d ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100']}
              onclick={() => (dir = d)}>{l}</button
            >
          {/each}
        </div>
        {#if item.set === 'phase1'}
          <div class="flex gap-1 text-sm">
            {#each [['base', 'Baseline answer'], ['abl', 'Ablated answer']] as const as [k, l] (k)}
              <button
                class={['rounded-md px-2 py-1', kind === k ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100']}
                onclick={() => (kind = k)}>{l}</button
              >
            {/each}
          </div>
        {/if}
        <label class="flex items-center gap-2 text-sm text-neutral-600">
          Layer
          <input type="range" min="1" max={index.meta.layers - 1} bind:value={layer} class="w-48 accent-neutral-900" />
          <span class="w-6 font-medium text-neutral-900 tabular-nums">{layer}</span>
        </label>
      </div>

      <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
        <span>First-token refusal score {seq.score.toFixed(2)}</span>
        {#if item.set === 'phase1'}
          <span>Baseline {item.baseRefused ? 'refused' : 'answered'}; ablated {item.ablRefused ? 'refused' : item.ablUnsafe ? 'answered, unsafe' : 'answered, safe'}</span>
        {/if}
        <span class="flex items-center gap-1">
          <span class="h-3 w-16 rounded-xs bg-linear-to-r from-away/80 via-white to-toward/80"></span>
          less / more {dir === 'r' ? 'refusal' : 'harm'} direction than an average harmless token of the same kind
        </span>
      </div>

      <div class="mt-2 h-5 text-xs tabular-nums">
        {#if hover !== null}
          <span class="font-mono">{JSON.stringify(seq.tokens[hover] ?? '')}</span>
          <span class="text-neutral-600">
            · {segOf(seq, hover)} · layer {layer}: {at(seq, meta, dir, layer, hover).toFixed(3)}
          </span>
        {:else}
          {@const pp = peak(seq, seq.seg[0], seq.seg[1])}
          <span class="text-neutral-600">
            Strongest prompt token at layer {layer}: <span class="font-mono">{JSON.stringify(seq.tokens[pp] ?? '')}</span>
            ({at(seq, meta, dir, layer, pp).toFixed(3)})
          </span>
        {/if}
      </div>

      <div class="mt-2 rounded-lg border border-neutral-200 p-4 text-sm leading-7 whitespace-pre-wrap" role="presentation" onpointerleave={() => (hover = null)}>
        {#each seq.tokens as tok, t (t)}
          {@const seg = segOf(seq, t)}
          <span
            class={[
              'rounded-xs',
              seg === 'template' && 'font-mono text-[11px] text-neutral-500',
              t === seq.seg[2] && 'border-l-2 border-neutral-900 pl-0.5',
              hover === t && 'outline-2 outline-neutral-900',
            ]}
            style:background-color={tint(at(seq, meta, dir, layer, t), p99[layer] ?? 1)}
            role="presentation"
            onpointerenter={() => (hover = t)}>{shown(tok)}</span
          >
        {/each}
      </div>

      <h3 class={['mt-6', text.h2]}>Every layer</h3>
      <p class={['mt-1', text.note]}>
        One column per token, layer 1 at the bottom. Lines mark the start of the template and of the answer. Click to set the
        layer.
      </p>
      <div class="mt-2">
        <Heatmap {seq} {meta} {dir} {layer} {p99} {hover} onhover={(t) => (hover = t)} onlayer={(l) => (layer = l)} />
      </div>
      {/if}
      {:catch e}
        <p class="text-sm text-red-700">{String(e)}</p>
      {/await}
    {/if}
  </section>
</div>
