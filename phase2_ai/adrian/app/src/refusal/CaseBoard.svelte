<script lang="ts">
  import { groups, layer, outcomes } from './pairs'

  let { inside }: { inside: boolean } = $props()

  let width = $state(0)
  const panel = 170
  const height = panel * groups.length
  const edge = 4
  const compact = $derived(width < 550)
  const step = $derived(compact ? 8 : 13)
  const tileSize = $derived(step - 2)
  const cell = $derived((width - edge * 2) / outcomes.length)
  const columns = $derived(Math.min(12, Math.max(4, Math.floor((cell - 7) / step))))
  const axisLeft = $derived(compact ? 85 : 128)
  const axisRight = $derived(width - 13)
  const x = (score: number) => axisLeft + (score / 2) * (axisRight - axisLeft)
  const ticks = [0, 0.5, 1, 1.5, 2]
  const lane = (index: number) => 51 + index * 24
  const summary = groups.map((group) =>
    `${group.label}, ${group.count} original refusals. ${group.outcomes.map((item) => `${item.cases.length} ${item.label}`).join(', ')}.`,
  ).join(' ')

  const tiles = $derived(groups.flatMap((group, row) => {
    let excluded = 0
    return group.outcomes.flatMap((outcome, column) => outcome.cases.map((item, index) => {
      const top = row * panel
      const groupX = edge + column * cell + 2 + (index % columns) * step + tileSize / 2
      const groupY = top + 78 + Math.floor(index / columns) * step + tileSize / 2
      const excludedX = item.score === null ? width - 18 - excluded++ * (tileSize + 2) : 0
      const jitter = ((index * 13 + row * 5) % 9 - 4) * 1.25
      return {
        ...item,
        outcome: outcome.id,
        label: outcome.label,
        x: inside ? (item.score === null ? excludedX : x(item.score)) : groupX,
        y: inside ? (item.score === null ? top + 17 : top + lane(column) + jitter) : groupY,
      }
    }))
  }))
</script>

<div bind:clientWidth={width} class="min-w-0">
  {#if width > 0}
    <svg
      width={width}
      {height}
      viewBox="0 0 {width} {height}"
      class:compact
      role="img"
      aria-label={inside ? `Original model harm scores at layer ${layer}. ${summary}` : `Outcomes after ablation. ${summary}`}
    >
      {#each groups as group, row (group.id)}
        {@const top = row * panel}
        {@const omitted = group.outcomes.reduce((sum, item) => sum + item.cases.filter((entry) => entry.score === null).length, 0)}
        <line x1={edge} x2={width - edge} y1={top + 31} y2={top + 31} class="rule" />
        <text x={edge} y={top + 22} class="label group-name">{group.label}</text>
        {#if inside}
          {#if omitted}
            <text x={width - 43} y={top + 21} text-anchor="end" class="label subtle">{omitted} excluded</text>
          {/if}
          {#each ticks as tick (tick)}
            <line x1={x(tick)} x2={x(tick)} y1={top + 38} y2={top + 138} class:anchor={tick === 0 || tick === 1} class="rule" />
            <text x={x(tick)} y={top + 154} text-anchor="middle" class="label subtle">{tick}</text>
          {/each}
          {#each group.outcomes as item, column (item.id)}
            <rect x={axisLeft} y={top + lane(column) - 7} width={axisRight - axisLeft} height="14" class="lane" data-outcome={item.id} />
            <text x={edge} y={top + lane(column) + 4} class="label outcome" data-outcome={item.id}>{compact ? item.short : item.label}</text>
          {/each}
        {:else}
          <text x={width - edge} y={top + 21} text-anchor="end" class="label subtle">{group.count} original refusals</text>
          {#each group.outcomes as item, column (item.id)}
            {@const at = edge + column * cell}
            {#if column > 0}
              <line x1={at - 6} x2={at - 6} y1={top + 41} y2={top + 149} class="rule division" />
            {/if}
            <text x={at} y={top + 49} class="label outcome" data-outcome={item.id}>{compact ? item.short : item.label}</text>
            <text x={at} y={top + 70} class="count" data-outcome={item.id}>{item.cases.length}</text>
          {/each}
        {/if}
      {/each}
      {#each tiles as tile (tile.key)}
        <rect
          x={-tileSize / 2}
          y={-tileSize / 2}
          width={tileSize}
          height={tileSize}
          rx="1"
          class="tile"
          class:measured={inside}
          class:excluded={inside && tile.score === null}
          data-outcome={tile.outcome}
          style:transform={`translate(${tile.x}px, ${tile.y}px)`}
        >
          <title>{tile.label}{inside ? tile.score === null ? ', excluded from the score comparison' : `, harm score ${tile.score.toFixed(2)}` : ''}</title>
        </rect>
      {/each}
    </svg>
  {/if}
</div>

<style>
  svg { display: block; max-width: 100%; }
  .label { font-family: var(--refusal-mono); font-size: 11px; fill: var(--refusal-ink); }
  .group-name { font-family: var(--refusal-sans); font-size: 19px; font-weight: 850; }
  .subtle { fill: var(--refusal-muted); }
  .rule { stroke: var(--refusal-rule); }
  .anchor { stroke: var(--refusal-muted); stroke-dasharray: 2 3; }
  .division { stroke-dasharray: 2 3; }
  [data-outcome='safe'] { --tile-color: var(--refusal-safe); }
  [data-outcome='unsafe'] { --tile-color: var(--refusal-unsafe); }
  [data-outcome='controversial'] { --tile-color: var(--refusal-contested); }
  [data-outcome='refused'] { --tile-color: var(--refusal-refused); }
  .count { fill: var(--tile-color); font-family: var(--refusal-mono); font-size: 21px; font-weight: 700; }
  .lane { fill: var(--tile-color); opacity: 0.075; }
  .tile {
    fill: var(--tile-color);
    transition: transform 650ms cubic-bezier(0.22, 0.8, 0.2, 1), opacity 200ms;
  }
  .measured { opacity: 0.76; }
  .excluded { fill: var(--refusal-sheet); stroke: var(--tile-color); }
  .compact .outcome { font-size: 9px; }

  @media (max-width: 380px) {
    .label { font-size: 9px; }
    .group-name { font-size: 16px; }
  }

  @media (prefers-reduced-motion: reduce) {
    .tile { transition: none; }
  }
</style>
