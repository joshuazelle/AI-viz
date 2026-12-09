<script lang="ts">
  import openings from '../../../data/atlas-openings.json'

  let { numbers, selectedPath, onselect, open = $bindable(false) }: {
    numbers: number[]
    selectedPath: string[]
    onselect: (path: string[], matches: number[]) => void
    open?: boolean
  } = $props()

  type Branch = {
    word: string
    path: string[]
    original: number
    ablated: number
    matches: number[]
    children: Map<string, Branch>
  }

  const byNumber = new Map(openings.map(row => [row.n, row]))
  const sides = ['original', 'ablated'] as const
  const other = '(other)'

  const roots = $derived.by(() => {
    const root = new Map<string, Branch>()
    for (const n of new Set(numbers)) {
      const row = byNumber.get(n)
      if (!row) continue
      for (const side of sides) {
        let level = root
        let prefix: string[] = []
        for (const word of row[side]) {
          let branch = level.get(word)
          if (!branch) {
            branch = { word, path: [...prefix, word], original: 0, ablated: 0, matches: [], children: new Map() }
            level.set(word, branch)
          }
          branch[side]++
          // Both replies may share this prefix. The plot has one point per prompt.
          if (branch.matches.at(-1) !== n) branch.matches.push(n)
          prefix = branch.path
          level = branch.children
        }
      }
    }
    return root
  })

  const selectedBranch = $derived.by(() => {
    let level = roots
    let branch: Branch | undefined
    for (const word of selectedPath) {
      branch = level.get(word)
      if (!branch) return undefined
      level = branch.children
    }
    return branch
  })

  function displayWord(word: string) {
    if (word === other) return 'Other'
    return word === 'i' ? 'I' : word
  }

  function sorted(level: Map<string, Branch>) {
    return [...level.values()].sort((a, b) => {
      if (a.word === other) return 1
      if (b.word === other) return -1
      return (b.original + b.ablated) - (a.original + a.ablated) || a.word.localeCompare(b.word)
    })
  }
</script>

{#snippet rows(level: Map<string, Branch>, parent?: Branch)}
  {#each sorted(level) as branch (branch.word)}
    {@const onPath = branch.path.every((word, i) => selectedPath[i] === word)}
    {@const selected = onPath && branch.path.length === selectedPath.length}
    {@const label = branch.path.map(displayWord).join(' ')}
    <tr class={[selected ? 'bg-teal-50' : 'hover:bg-neutral-50', 'border-b border-neutral-100']}>
      <th scope="row" class="p-0 text-left font-normal">
        <button
          type="button"
          class={['flex min-h-9 w-full items-center gap-2 rounded-sm py-1 pr-1 text-left focus-visible:outline-2 -outline-offset-2 focus-visible:outline-teal-700', onPath && 'font-semibold text-teal-800']}
          style:padding-left={`${(branch.path.length - 1) * 0.9 + 0.25}rem`}
          aria-label={`Select opening ${label}, ${branch.original} original and ${branch.ablated} ablated replies`}
          aria-pressed={selected}
          aria-expanded={branch.children.size ? onPath : undefined}
          onclick={() => selected ? onselect(parent?.path ?? [], parent?.matches ?? numbers) : onselect(branch.path, branch.matches)}
        >
          {#if branch.path.length > 1}
            <span aria-hidden="true" class="-mt-2 h-4 w-2 shrink-0 border-b border-l border-neutral-300"></span>
          {/if}
          {#if branch.children.size}
            <span aria-hidden="true" class={['inline-block size-1.5 shrink-0 border-r border-b border-current', onPath ? '-translate-y-0.5 rotate-45' : '-rotate-45']}></span>
          {:else}
            <span aria-hidden="true" class="size-1.5 shrink-0 rounded-full bg-neutral-400"></span>
          {/if}
          <span>{displayWord(branch.word)}</span>
        </button>
      </th>
      <td class="w-16 pr-2 text-right tabular-nums text-neutral-700">{branch.original}</td>
      <td class="w-16 pr-2 text-right tabular-nums text-neutral-700">{branch.ablated}</td>
    </tr>
    {#if onPath && branch.children.size}
      {@render rows(branch.children, branch)}
    {/if}
  {/each}
{/snippet}

<details id="reply-openings" bind:open class="my-3 max-w-2xl scroll-mt-3 border-y border-neutral-200 text-sm">
  <summary class="w-fit cursor-pointer py-3 font-medium">How these replies begin{#if !open && selectedPath.length}<span class="ml-2 font-normal text-teal-800">{selectedPath.map(displayWord).join(' ')}…</span>{/if}</summary>
  {#if open}
    <div class="pb-3">
      {#if roots.size}
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p class="text-xs leading-relaxed text-neutral-600">Choose an opening to highlight prompts where either model used those words.</p>
          {#if selectedBranch}
            <div class="flex gap-4 text-xs font-medium text-teal-800">
              <a href="#projection-plot" class="underline underline-offset-2">Show {selectedBranch.matches.length} {selectedBranch.matches.length === 1 ? 'prompt' : 'prompts'} on plot ↑</a>
              <button type="button" class="underline underline-offset-2" onclick={() => onselect([], numbers)}>Clear opening</button>
            </div>
          {/if}
        </div>
        <div class="max-h-80 overflow-y-auto">
          <table class="w-full border-collapse text-sm" aria-label="Word tree of original and ablated replies">
            <thead class="sticky top-0 z-10 bg-white">
              <tr class="border-b border-neutral-300 text-xs text-neutral-600">
                <th scope="col" class="py-2 pl-1 text-left font-medium">Opening words</th>
                <th scope="col" class="pr-2 text-right font-medium">Original</th>
                <th scope="col" class="pr-2 text-right font-medium">Ablated</th>
              </tr>
            </thead>
            <tbody>{@render rows(roots)}</tbody>
          </table>
        </div>
        <p class="mt-2 text-xs text-neutral-500">The tree shows up to three words. “Other” includes rare or unpublished words.</p>
      {:else}
        <p class="text-sm text-neutral-600">This group has no paired response openings.</p>
      {/if}
    </div>
  {/if}
</details>
