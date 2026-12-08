<script lang="ts">
  import { at, tint, type Dir, type Meta, type Seq } from './tokens'

  let {
    seq,
    meta,
    dir,
    layer,
    p99,
    hover,
    onhover,
    onlayer,
  }: {
    seq: Seq
    meta: Meta
    dir: Dir
    layer: number
    p99: number[]
    hover: number | null
    onhover: (token: number | null) => void
    onlayer: (layer: number) => void
  } = $props()

  const ROW = 7
  const LAYERS = $derived(p99.length)
  const cell = $derived(Math.max(2, Math.min(10, Math.floor(1100 / seq.tokens.length))))
  const width = $derived(seq.tokens.length * cell)
  const height = $derived((LAYERS - 1) * ROW)

  // Layer 1 at the bottom, the last layer at the top; layer 0 has no refusal direction.
  const yOf = (l: number) => (LAYERS - 1 - l) * ROW

  function draw(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const ratio = window.devicePixelRatio || 1
    canvas.width = width * ratio
    canvas.height = height * ratio
    ctx.scale(ratio, ratio)
    ctx.clearRect(0, 0, width, height)
    for (let l = 1; l < LAYERS; l++) {
      for (let t = 0; t < seq.tokens.length; t++) {
        ctx.fillStyle = tint(at(seq, meta, dir, l, t), p99[l] ?? 1)
        ctx.fillRect(t * cell, yOf(l), cell, ROW)
      }
    }
    ctx.fillStyle = 'rgb(23 23 23)'
    for (const b of [seq.seg[1], seq.seg[2]]) ctx.fillRect(b * cell - 0.5, 0, 1, height)
  }

  function pick(e: MouseEvent): { t: number; l: number } {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const t = Math.floor((e.clientX - box.left) / cell)
    const l = LAYERS - 1 - Math.floor((e.clientY - box.top) / ROW)
    return { t: Math.max(0, Math.min(seq.tokens.length - 1, t)), l: Math.max(1, Math.min(LAYERS - 1, l)) }
  }
</script>

<div class="flex gap-2">
  <div class="relative w-8 shrink-0 text-right text-[10px] text-neutral-500 tabular-nums" style:height="{height}px">
    {#each [1, 8, 16, 24, LAYERS - 1] as l (l)}
      <span class="absolute right-0 -translate-y-1/2" style:top="{yOf(l) + ROW / 2}px">{l}</span>
    {/each}
  </div>
  <div class="min-w-0 overflow-x-auto">
    <div
      class="relative cursor-crosshair"
      style:width="{width}px"
      style:height="{height}px"
      role="slider"
      tabindex="0"
      aria-label="Cosine per token and layer; click to set the layer"
      aria-valuemin={1}
      aria-valuemax={LAYERS - 1}
      aria-valuenow={layer}
      onpointermove={(e) => onhover(pick(e).t)}
      onpointerleave={() => onhover(null)}
      onclick={(e) => onlayer(pick(e).l)}
      onkeydown={(e) => {
        if (e.key === 'ArrowUp') onlayer(Math.min(layer + 1, LAYERS - 1))
        if (e.key === 'ArrowDown') onlayer(Math.max(layer - 1, 1))
      }}
    >
      <!-- The attachment reruns whenever the sequence, direction, or size it reads changes. -->
      <canvas {@attach draw} class="absolute inset-0" style:width="{width}px" style:height="{height}px"></canvas>
      <div class="pointer-events-none absolute inset-x-0 border-y border-neutral-900" style:top="{yOf(layer)}px" style:height="{ROW}px"></div>
      {#if hover !== null}
        <div class="pointer-events-none absolute inset-y-0 border-x border-neutral-900" style:left="{hover * cell}px" style:width="{cell}px"></div>
      {/if}
    </div>
  </div>
</div>
