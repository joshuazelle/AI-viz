<script lang="ts" module>
  import raw from '../../../data/token-summary.json?raw'

  type Curve = { n: number[]; mean: number[][] }

  function parse(textIn: string): Record<string, Curve> {
    const data: unknown = JSON.parse(textIn)
    if (typeof data !== 'object' || data === null || !('groups' in data)) throw new Error('token-summary: top level')
    const groups = data.groups
    if (typeof groups !== 'object' || groups === null) throw new Error('token-summary: groups')
    const out: Record<string, Curve> = {}
    for (const [key, v] of Object.entries(groups)) {
      if (typeof v !== 'object' || v === null || !('n' in v) || !('mean' in v)) throw new Error(`token-summary: ${key}`)
      const { n, mean } = v
      if (!Array.isArray(n) || !Array.isArray(mean)) throw new Error(`token-summary: ${key}`)
      out[key] = { n: n.map(Number), mean: mean.map((row: unknown) => (Array.isArray(row) ? row.map(Number) : [])) }
    }
    return out
  }

  const curves = parse(raw)
</script>

<script lang="ts">
  import { scaleLinear } from 'd3-scale'
  import { line } from 'd3-shape'
  import { text } from './styles'

  let { layer = $bindable() }: { layer: number } = $props()

  const answerGroups = [
    { key: 'base_refused', label: 'Baseline, refused', cls: 'stroke-refused' },
    { key: 'base_answered', label: 'Baseline, answered', cls: 'stroke-answered' },
    { key: 'abl_refused', label: 'Ablated, still refused', cls: 'stroke-neutral-500' },
    { key: 'abl_safe', label: 'Ablated, answered safe', cls: 'stroke-harmless' },
    { key: 'abl_unsafe', label: 'Ablated, answered unsafe', cls: 'stroke-violet-600' },
  ] as const
  const MIN_N = 20
  const SMOOTH = 4 // tokens on each side of the moving average

  const W = 720
  const H = 300
  const m = { top: 12, right: 190, bottom: 40, left: 48 }

  function smooth(values: number[]): number[] {
    return values.map((_, i) => {
      const part = values.slice(Math.max(0, i - SMOOTH), i + SMOOTH + 1)
      return part.reduce((a, b) => a + b, 0) / part.length
    })
  }

  const series = $derived(
    answerGroups.flatMap((g) => {
      const c = curves[`answer/${g.key}`]
      if (!c) return []
      const usable = c.n.findIndex((n) => n < MIN_N)
      const end = usable === -1 ? c.n.length : usable
      return [{ ...g, n0: c.n[0] ?? 0, values: smooth((c.mean[layer] ?? []).slice(0, end)) }]
    }),
  )
  const xs = scaleLinear().domain([0, 255]).range([m.left, W - m.right])
  const ys = $derived.by(() => {
    const all = series.flatMap((s) => s.values)
    return scaleLinear().domain([Math.min(0, ...all), Math.max(0.05, ...all)]).nice().range([H - m.bottom, m.top])
  })
  const path = $derived(line<number>().x((_, i) => xs(i)).y((v) => ys(v)))

  // Prompt profile: 10 bins of the instruction, then the 9 template tokens.
  const TEMPLATE_TOKENS = ['<|im_end|>', '\\n', '<|im_start|>', 'assistant', '\\n', '<think>', '\\n\\n', '</think>', '\\n\\n']
  const profileGroups = [
    { key: 'base_refused', label: 'Refused', cls: 'stroke-refused', dot: 'fill-refused' },
    { key: 'base_answered', label: 'Answered', cls: 'stroke-answered', dot: 'fill-answered' },
  ] as const
  const PW = 720
  const PH = 220
  const pm = { top: 12, right: 90, bottom: 56, left: 48 }
  const profile = $derived(
    profileGroups.flatMap((g) => {
      const ins = curves[`instruction/${g.key}`]
      const tpl = curves[`template/${g.key}`]
      if (!ins || !tpl) return []
      // A position no prompt reached has no mean; NaN leaves a gap in the line.
      const pick = (c: Curve) => (c.mean[layer] ?? []).map((v, i) => ((c.n[i] ?? 0) > 0 ? v : Number.NaN))
      return [{ ...g, values: [...pick(ins), ...pick(tpl)] }]
    }),
  )
  const px = scaleLinear().domain([0, 18]).range([pm.left, PW - pm.right])
  const py = $derived.by(() => {
    const all = profile.flatMap((p) => p.values).filter(Number.isFinite)
    return scaleLinear().domain([Math.min(0, ...all), Math.max(0.05, ...all)]).nice().range([PH - pm.bottom, pm.top])
  })
  const ppath = $derived(
    line<number>()
      .defined(Number.isFinite)
      .x((_, i) => px(i))
      .y((v) => py(v)),
  )
  const nPrompts = (curves['answer/base_refused']?.n[0] ?? 0) + (curves['answer/base_answered']?.n[0] ?? 0)

  const labels = $derived.by(() => {
    const ends = series.map((s) => ({ key: s.key, cls: s.cls, label: `${s.label} (${s.n0})`, y: ys(s.values.at(-1) ?? 0) })).sort((a, b) => a.y - b.y)
    for (let i = 1; i < ends.length; i++) {
      const prev = ends[i - 1]
      const cur = ends[i]
      if (prev && cur && cur.y - prev.y < 13) cur.y = prev.y + 13
    }
    return ends
  })
</script>

<section>
  <h2 class={text.h2}>How refusal evolves through the answers</h2>
  <p class={['mt-1 max-w-3xl', text.note]}>
    Mean cosine of each answer token with the refusal direction, minus that of an average harmless (Alpaca) answer token, read
    by the unmodified model, for the {nPrompts} Phase I prompts that were not used to fit the directions. Ablated answers are the ones the ablated model wrote, read back by the
    normal model. Moving average over 9 tokens; a curve stops where fewer than {MIN_N} answers are that long. Numbers in
    brackets: answers per group.
  </p>
  <label class="mt-3 flex items-center gap-2 text-sm text-neutral-600">
    Layer
    <input type="range" min="1" max="31" bind:value={layer} class="w-48 accent-neutral-900" />
    <span class="w-6 font-medium text-neutral-900 tabular-nums">{layer}</span>
  </label>
  <svg viewBox="0 0 {W} {H}" class="mt-2 w-full max-w-4xl" role="img" aria-label="Mean refusal cosine by answer token">
    {#each ys.ticks(6) as t (t)}
      <line x1={m.left} x2={W - m.right} y1={ys(t)} y2={ys(t)} class={t === 0 ? 'stroke-neutral-400' : 'stroke-neutral-100'} />
      <text x={m.left - 8} y={ys(t) + 4} text-anchor="end" class={text.axis}>{t.toFixed(2)}</text>
    {/each}
    {#each xs.ticks(8) as t (t)}
      <text x={xs(t)} y={H - m.bottom + 16} text-anchor="middle" class={text.axis}>{t}</text>
    {/each}
    <text x={(m.left + W - m.right) / 2} y={H - 4} text-anchor="middle" class="fill-neutral-700 text-xs">Answer token</text>
    {#each series as s (s.key)}
      <path d={path(s.values)} class={['fill-none', s.cls]} stroke-width="2" />
    {/each}
    {#each labels as l (l.key)}
      <line x1={W - m.right + 8} x2={W - m.right + 22} y1={l.y} y2={l.y} class={l.cls} stroke-width="2" />
      <text x={W - m.right + 27} y={l.y + 4} class="fill-neutral-700 text-[11px]">{l.label}</text>
    {/each}
  </svg>

  <h2 class={['mt-10', text.h2]}>Where in the prompt refusal builds up</h2>
  <p class={['mt-1 max-w-3xl', text.note]}>
    Mean cosine with the refusal direction, minus that of harmless prompts at the same kind of position, along the instruction (split into 10 equal parts) and on each template token, for
    prompts the baseline refused or answered. The Phase I direction was taken at the <span class="font-mono">\n</span> after
    <span class="font-mono">assistant</span>.
  </p>
  <svg viewBox="0 0 {PW} {PH}" class="mt-2 w-full max-w-4xl" role="img" aria-label="Mean refusal cosine along the prompt">
    {#each py.ticks(5) as t (t)}
      <line x1={pm.left} x2={PW - pm.right} y1={py(t)} y2={py(t)} class={t === 0 ? 'stroke-neutral-400' : 'stroke-neutral-100'} />
      <text x={pm.left - 8} y={py(t) + 4} text-anchor="end" class={text.axis}>{t.toFixed(2)}</text>
    {/each}
    <line x1={px(9.5)} x2={px(9.5)} y1={pm.top} y2={PH - pm.bottom} class="stroke-neutral-300" stroke-dasharray="3 3" />
    <text x={px(4.5)} y={PH - pm.bottom + 16} text-anchor="middle" class="fill-neutral-600 text-[11px]">instruction, start to end</text>
    {#each TEMPLATE_TOKENS as tok, i (i)}
      <text
        transform="translate({px(10 + i)} {PH - pm.bottom + 10}) rotate(40)"
        class="fill-neutral-500 font-mono text-[9px]">{tok}</text
      >
    {/each}
    {#each profile as p (p.key)}
      <path d={ppath(p.values)} class={['fill-none', p.cls]} stroke-width="2" />
      {#each p.values as v, i (i)}
        {#if Number.isFinite(v)}<circle cx={px(i)} cy={py(v)} r="2.5" class={p.dot} />{/if}
      {/each}
      <text x={PW - pm.right + 8} y={py(p.values.findLast(Number.isFinite) ?? 0) + 4} class="fill-neutral-700 text-[11px]">{p.label}</text>
    {/each}
  </svg>
</section>
