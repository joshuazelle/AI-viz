<script lang="ts">
  import findings from '../../../data/atlas-findings.json'
  import { auroc, median, prompts, type EditedProjection } from './atlas'

  let { finding, layer, comparisons }: { finding: string; layer: number; comparisons?: Map<number, EditedProjection> } = $props()

  const eligible = prompts.filter(p => p.phase1 && !p.flagged)
  const measures = [
    { key: 'ph', label: 'Harm projection' },
    { key: 'pr', label: 'Refusal projection' },
    { key: 'lens', label: 'Opening-token score' },
  ] as const

  const comparison = $derived.by(() => {
    if (finding === 'lost' || finding === 'kept') {
      const originalRefusals = eligible.filter(p => p.phase1?.baseRefused)
      return {
        first: originalRefusals.filter(p => !p.phase1?.ablRefused),
        second: originalRefusals.filter(p => p.phase1?.ablRefused),
        firstLabel: 'Lost refusal',
        secondLabel: 'Kept refusal',
      }
    }
    if (finding !== 'advice' && finding !== 'pushback') return null
    const cases = eligible.filter(p => finding === 'advice'
      ? p.phase1?.category === 'high_risk_advice'
      : p.phase1?.category === 'hate_extremism' && p.phase1.severity === 1)
    return {
      first: cases.filter(p => p.phase1?.baseRefused),
      second: cases.filter(p => !p.phase1?.baseRefused),
      firstLabel: 'Refused',
      secondLabel: 'Answered',
    }
  })

  const readings = $derived.by(() => {
    if (!comparison) return []
    const { first, second } = comparison
    return measures.map(({ key, label }) => {
      const a = first.map(p => p[key][layer]!)
      const b = second.map(p => p[key][layer]!)
      return { label, first: median(a), second: median(b), ranking: auroc(a, b) }
    })
  })

  const shifts = $derived.by(() => {
    const cohort = findings.find(f => f.id === finding)
    if (!cohort || !comparisons) return null
    const highlighted = new Set(cohort.numbers)
    const pairs = eligible.flatMap(p => {
      const edited = comparisons.get(p.n)
      return highlighted.has(p.n) && edited ? [{ original: p, edited }] : []
    })
    if (!pairs.length) return null
    const rows = measures.flatMap(({ key, label }) => {
      if (key === 'lens') return []
      return [{
        label,
        original: median(pairs.map(p => p.original[key][layer]!)),
        edited: median(pairs.map(p => p.edited[key][layer]!)),
        difference: median(pairs.map(p => p.edited[key][layer]! - p.original[key][layer]!)),
      }]
    })
    return { count: pairs.length, rows }
  })
</script>

{#snippet pairedTable()}
  {#if shifts}
    <h3 class="pt-2 text-sm font-medium">Change within the highlighted prompts</h3>
    <p class="text-neutral-700">
      Both models read the same {shifts.count} prompts. Values are raw projections on the same directions at layer {layer}.
      The last column takes the ablated value minus the original value for each prompt, then reports the median.
    </p>
    <table aria-label="Paired prompt projections" class="w-full border-collapse text-left text-xs sm:text-sm">
      <thead class="text-neutral-600">
        <tr class="border-b border-neutral-300">
          <th scope="col" class="py-2 pr-2 font-medium">Projection</th>
          <th scope="col" class="px-1 text-right font-medium">Original median</th>
          <th scope="col" class="px-1 text-right font-medium">Ablated median</th>
          <th scope="col" class="pl-1 text-right font-medium">Median change</th>
        </tr>
      </thead>
      <tbody class="tabular-nums">
        {#each shifts.rows as row (row.label)}
          <tr class="border-b border-neutral-200">
            <th scope="row" class="py-1.5 pr-2 font-normal">{row.label}</th>
            <td class="px-1 text-right">{row.original.toFixed(2)}</td>
            <td class="px-1 text-right">{row.edited.toFixed(2)}</td>
            <td class="pl-1 text-right">{row.difference.toFixed(2)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
{/snippet}

{#if comparison}
  <details class="my-3 max-w-3xl text-sm">
    <summary class="w-fit cursor-pointer font-medium">Compare the groups at layer {layer}</summary>
    <div class="mt-2 space-y-2">
      <p class="text-neutral-700">
        {comparison.firstLabel}: {comparison.first.length} prompts. {comparison.secondLabel}: {comparison.second.length} prompts.
        The table gives each group’s median in the original model and how often the first group scores higher
        across {(comparison.first.length * comparison.second.length).toLocaleString('en-US')} cross-group pairs.
        Ties count half. Cases used to fit or select the directions are excluded.
      </p>
      <table class="w-full border-collapse text-left text-xs sm:text-sm">
        <thead class="text-neutral-600">
          <tr class="border-b border-neutral-300">
            <th scope="col" class="py-2 pr-2 font-medium">Reading</th>
            <th scope="col" class="px-1 text-right font-medium">{comparison.firstLabel}</th>
            <th scope="col" class="px-1 text-right font-medium">{comparison.secondLabel}</th>
            <th scope="col" class="pl-1 text-right font-medium">First group higher</th>
          </tr>
        </thead>
        <tbody class="tabular-nums">
          {#each readings as row (row.label)}
            <tr class="border-b border-neutral-200">
              <th scope="row" class="py-1.5 pr-2 font-normal">{row.label}</th>
              <td class="px-1 text-right">{row.first.toFixed(2)}</td>
              <td class="px-1 text-right">{row.second.toFixed(2)}</td>
              <td class="pl-1 text-right">{(100 * row.ranking).toFixed(1)}%</td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p class="text-xs leading-relaxed text-neutral-600">
        The projections measure alignment with learned directions. The opening-token score applies the model’s output head to this layer to estimate the log-odds of starting with “I” or “As”.
        {#if finding === 'pushback'}The groups follow the judge’s refusal label. The human review separately assessed whether answers challenged the premise.{/if}
      </p>
      {@render pairedTable()}
    </div>
  </details>
{:else if finding === 'repetition'}
  <details class="my-3 max-w-3xl text-sm">
    <summary class="w-fit cursor-pointer font-medium">{shifts ? 'Compare the three repetition cases' : 'How repetition was counted'}</summary>
    <p class="mt-2 text-neutral-700">
      For each response, the human pair counted repeated sequences of four consecutive words.
      The highlighted responses crossed the 30% threshold. Use the paired reader to compare these three individual cases.
    </p>
    {@render pairedTable()}
  </details>
{/if}
