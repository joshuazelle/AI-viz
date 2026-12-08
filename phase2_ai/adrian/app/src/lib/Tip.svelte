<script lang="ts">
  import type { Snippet } from 'svelte'

  // x and y are fractions of the chart box, so the tip follows a viewBox-scaled SVG.
  let { x, y, children }: { x: number; y: number; children: Snippet } = $props()
</script>

<div
  class="pointer-events-none absolute z-10 w-max max-w-64 rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs shadow-sm"
  style:left="{x * 100}%"
  style:top="{y * 100}%"
  style:transform="translate({x > 0.6 ? 'calc(-100% - 12px)' : '12px'}, -50%)"
>
  {@render children()}
</div>
