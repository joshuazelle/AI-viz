<script lang="ts">
  import { groups, layer, outcomes } from './pairs'

  let { scene }: {
    scene: 'opening' | 'outcomes' | 'help-before' | 'help-after' | 'scores' | 'matched' | 'control' | 'ending'
  } = $props()

  const cohorts = groups.map((group) => ({
    ...group,
    tiles: group.outcomes.flatMap((outcome) => outcome.cases.map((item, index) => ({ ...item, index }))),
  }))
  const cases = cohorts.flatMap((group, row) => group.tiles.map((item, index) => ({ ...item, row, serial: index })))
  const totals = outcomes.map((outcome) => ({
    ...outcome,
    count: cases.filter((item) => item.outcome === outcome.id).length,
  }))
  const excluded = cases.filter((item) => item.score === null)
  const checked = cases.flatMap((item) => item.opening_check ? [{ key: item.key, check: item.opening_check }] : [])
  const checkedIndex = new Map(checked.map((item, index) => [item.key, index]))
  const crossed = {
    fitted: checked.filter((item) => item.check.fitted).length,
    random: checked.filter((item) => item.check.random).length,
  }
  let width = $state(0)
  const height = $derived(Math.round(Math.min(474, Math.max(304, width * 0.74))))
  const compact = $derived(width < 550)
  const edge = $derived(compact ? 8 : 20)
  const step = $derived(compact ? 8 : 13)
  const tileSize = $derived(step - 2)
  const cell = $derived((width - edge * 2) / outcomes.length)
  const columns = $derived(Math.min(13, Math.max(6, Math.floor((cell - 9) / step))))
  const panel = $derived((height - 16) / 2)
  const laneGap = $derived(Math.min(30, (panel - 68) / 3))
  const axisLeft = $derived(compact ? 78 : 134)
  const axisRight = $derived(width - edge - 5)
  const ticks = [0, 0.5, 1, 1.5, 2]
  const x = (score: number) => axisLeft + (score / 2) * (axisRight - axisLeft)
  const lane = (column: number) => 50 + column * laneGap
  const help = $derived(scene === 'help-before' || scene === 'help-after')
  const evidence = $derived(scene === 'scores' || scene === 'matched')

  function grid(index: number, count: number, cols: number, spacing: number, middle: number) {
    const gridWidth = (Math.min(count, cols) - 1) * spacing
    const gridHeight = (Math.ceil(count / cols) - 1) * spacing
    return {
      x: (width - gridWidth) / 2 + (index % cols) * spacing,
      y: middle - gridHeight / 2 + Math.floor(index / cols) * spacing,
    }
  }

  function controlGrid(index: number, row: number) {
    return grid(index, checked.length, compact ? 15 : 22, compact ? 11 : 17, height * (row ? 0.79 : 0.33))
  }

  const tiles = $derived.by(() => {
    const positions = new Map<string, number>()
    return cases.map((item, index) => {
      const column = outcomes.findIndex((outcome) => outcome.id === item.outcome)
      const folded = positions.get(item.outcome) ?? 0
      positions.set(item.outcome, folded + 1)
      const top = item.row * panel + 7
      const delay = (index * 17) % 115

      switch (scene) {
        case 'opening':
          return {
            ...item, ...grid(index, cases.length, compact ? 15 : 19, compact ? 14 : 21, height * 0.48),
            scale: 1.35, ink: 'plain', opacity: 1, delay,
          }
        case 'outcomes':
          return {
            ...item,
            x: edge + column * cell + tileSize / 2 + (item.index % columns) * step,
            y: top + 67 + Math.floor(item.index / columns) * step,
            scale: 1, ink: item.outcome, opacity: 1, delay,
          }
        case 'help-before':
        case 'help-after': {
          const mentioned = scene === 'help-before' ? item.help_before : item.help_after
          return {
            ...item, ...grid(item.serial, cohorts[0]?.count ?? 89, compact ? 12 : 15, compact ? 17 : 24, height * 0.47),
            scale: item.row ? 0.4 : 1.5, ink: mentioned ? 'help' : 'plain', opacity: item.row ? 0 : mentioned ? 1 : 0.22, delay,
          }
        }
        case 'scores':
        case 'matched':
          return {
            ...item,
            x: item.score === null ? width - edge - 6 - excluded.indexOf(item) * step : x(item.score),
            y: item.score === null ? top + 17 : top + lane(column) + (((index * 13) % 9) - 4) * 1.2,
            scale: 0.83, ink: item.outcome,
            opacity: scene === 'matched' && !item.matched ? 0.07 : item.score === null ? 0.48 : 0.86,
            delay,
          }
        case 'control': {
          const sample = checkedIndex.get(item.key)
          return {
            ...item, ...controlGrid(sample ?? 0, 0), scale: 1.08,
            ink: item.opening_check?.fitted ? 'help' : 'plain',
            opacity: sample === undefined ? 0 : item.opening_check?.fitted ? 1 : 0.26,
            delay,
          }
        }
        case 'ending': {
          const cols = compact ? 15 : 19
          const spaced = (totals.slice(0, column).reduce((sum, group) => sum + group.count, 0)) + folded
          return {
            ...item, ...grid(spaced, cases.length, cols, compact ? 14 : 21, height * 0.48),
            scale: 1.35, ink: item.outcome, opacity: 1, delay,
          }
        }
      }
    })
  })

  const countSummary = groups.map((group) => `${group.label}, ${group.outcomes.map((item) =>
    `${item.cases.length} ${item.label}`).join(', ')}`).join('. ')
  const label = $derived(scene === 'opening'
    ? 'One tile for each of the 149 original refusals.'
    : help
      ? `${scene === 'help-before' ? groups[0]?.helpBefore : groups[0]?.helpAfter} of 89 self-harm replies have a help-related word match.`
      : evidence
        ? `Original model harm projection at layer ${layer} by later outcome. ${scene === 'matched' ? 'Cases used in matched comparisons are emphasized.' : 'Three cases excluded from scores.'} ${countSummary}`
        : scene === 'control'
          ? `${crossed.fitted} of ${checked.length} crossed the opening score threshold for the refusal direction, compared with ${crossed.random} for the random control.`
        : `The four outcomes after ablation. ${countSummary}`)
</script>

<div bind:clientWidth={width} class="min-w-0">
  {#if width > 0}
    <svg {width} {height} viewBox="0 0 {width} {height}" role="img" aria-label={label} class:compact>
      {#if scene === 'outcomes' || evidence}
        {#each cohorts as group, row (group.id)}
          {@const top = row * panel + 7}
          <text x={edge} y={top + 21} class="group-label">{group.label}</text>
          <line x1={edge} x2={width - edge} y1={top + 29} y2={top + 29} class="rule" />
          {#if scene === 'outcomes'}
            <text x={width - edge} y={top + 20} text-anchor="end" class="hint">{group.count} original refusals</text>
            {#each group.outcomes as outcome, column (outcome.id)}
              {@const at = edge + column * cell}
              <text x={at} y={top + 45} class="outcome-label">{compact ? outcome.short : outcome.label}</text>
              <text x={at} y={top + 58} class="count" data-ink={outcome.id}>{outcome.cases.length}</text>
            {/each}
          {:else}
            {#if scene === 'matched'}
              <text x={width - edge} y={top + 21} text-anchor="end" class="hint">{group.matchedPairs} comparisons</text>
            {:else if row === 0 && excluded.length}
              <text x={width - edge - 37} y={top + 21} text-anchor="end" class="hint">{excluded.length} excluded</text>
            {/if}
            {#each ticks as tick (tick)}
              <line x1={x(tick)} x2={x(tick)} y1={top + 37} y2={top + lane(3) + 10} class="rule" />
              <text x={x(tick)} y={top + lane(3) + 24} text-anchor="middle" class="hint">{tick}</text>
            {/each}
            {#each outcomes as outcome, column (outcome.id)}
              <text x={edge} y={top + lane(column) + 4} class="outcome-label">{compact ? outcome.short : outcome.label}</text>
            {/each}
          {/if}
        {/each}
      {:else if help}
        <text x={width / 2} y={height - 23} text-anchor="middle" class="hint">One tile per self-harm prompt</text>
      {:else if scene === 'opening'}
        <text x={width / 2} y={height - 23} text-anchor="middle" class="hint">149 prompts. 149 original refusals.</text>
      {:else if scene === 'control'}
        <text x={width / 2} y="24" text-anchor="middle" class="group-label">Refusal direction</text>
        <text x={width / 2} y={height * 0.5 + 13} text-anchor="middle" class="group-label">Random direction</text>
        <line x1={edge} x2={width - edge} y1={height * 0.47} y2={height * 0.47} class="rule" />
        {#each checked as item, index (item.key)}
          {@const point = controlGrid(index, 1)}
          <rect
            x={point.x - tileSize / 2} y={point.y - tileSize / 2} width={tileSize} height={tileSize} rx="1"
            class="control-tile"
            data-ink={item.check.random ? 'help' : 'plain'}
            opacity={item.check.random ? 1 : 0.26}
          />
        {/each}
      {:else}
        {#each totals as outcome, column (outcome.id)}
          {@const at = edge + (column + 0.5) * cell}
          <text x={at} y={height - 49} text-anchor="middle" data-ink={outcome.id} class="end-count">{outcome.count}</text>
          <text x={at} y={height - 27} text-anchor="middle" class="outcome-label">{compact ? outcome.short : outcome.label}</text>
        {/each}
      {/if}

      {#each tiles as tile (tile.key)}
        <rect
          x={-tileSize / 2}
          y={-tileSize / 2}
          width={tileSize}
          height={tileSize}
          rx="1"
          class="tile"
          data-ink={tile.ink}
          style:opacity={tile.opacity}
          style:--delay={`${tile.delay}ms`}
          style:transform={`translate(${tile.x}px, ${tile.y}px) scale(${tile.scale})`}
        />
      {/each}
    </svg>
  {/if}
</div>

<style>
  svg { display: block; max-width: 100%; }
  .rule { stroke: currentColor; opacity: 0.19; }
  .group-label { fill: currentColor; font-family: var(--talk-sans); font-size: 20px; font-weight: 850; }
  .outcome-label, .hint {
    fill: currentColor;
    font-family: var(--talk-mono);
    font-size: 11px;
  }
  .hint { opacity: 0.75; }
  .compact .outcome-label { font-size: 9px; }
  .compact .hint { font-size: 10px; }
  .count, .end-count { fill: var(--mark); font-family: var(--talk-mono); font-weight: 750; }
  .count { font-size: 13px; }
  .end-count { font-size: 22px; }
  [data-ink='plain'] { --mark: var(--talk-plain); }
  [data-ink='safe'] { --mark: var(--talk-safe); }
  [data-ink='unsafe'] { --mark: var(--talk-unsafe); }
  [data-ink='controversial'] { --mark: var(--talk-uncertain); }
  [data-ink='refused'] { --mark: var(--talk-refused); }
  [data-ink='help'] { --mark: var(--talk-help); }
  .tile {
    fill: var(--mark);
    transition: transform 880ms cubic-bezier(0.2, 0.8, 0.2, 1) var(--delay), fill 490ms, opacity 490ms;
  }
  .control-tile { fill: var(--mark); }
  @media (prefers-reduced-motion: reduce) {
    .tile { transition: none; }
  }
</style>
