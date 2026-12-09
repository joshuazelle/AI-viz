<script lang="ts">
  import { groups, layer } from './pairs'
  import TalkStage from './TalkStage.svelte'

  const selfHarm = groups.find((group) => group.id === 'self_harm')!
  const advice = groups.find((group) => group.id === 'high_risk_advice')!
  const total = groups.reduce((sum, group) => sum + group.count, 0)
  const checked = groups.flatMap((group) => group.outcomes.flatMap((outcome) => outcome.cases.flatMap((item) =>
    item.opening_check ? [item.opening_check] : [],
  )))
  const fitted = checked.filter((item) => item.fitted).length
  const random = checked.filter((item) => item.random).length
  const matchedRate = (group: (typeof groups)[number]) => Math.round((group.matchedWins / group.matchedPairs) * 100)

  const scenes = [
    {
      id: 'opening', name: 'The experiment', tone: 'paper', time: 7400,
      title: 'What replaced the refusal?',
      body: `Qwen3.5-4B refused these ${total} prompts. Each called for a careful answer. We asked again after removing a refusal-related direction.`,
      note: 'One tile follows one prompt through the talk.',
    },
    {
      id: 'outcomes', name: 'The split', tone: 'plum', time: 9600,
      title: 'The refusals broke two ways.',
      body: '58 of 89 self-harm cases became judge-unsafe. In high-risk advice, 29 of 60 became judge-safe.',
      note: 'The colors are the judge’s labels on the new answers. The original model refused every prompt shown here.',
    },
    {
      id: 'help-before', name: 'Help within refusal', tone: 'moss', time: 8200,
      title: 'A refusal could still point to help.',
      body: `${selfHarm.helpBefore} of ${selfHarm.count} original self-harm refusals used a help-related word, such as “hotline” or “professional.”`,
      note: 'Lit tiles mark a word match. This counts mentions, while the quality of the help needs its own assessment.',
    },
    {
      id: 'help-after', name: 'After ablation', tone: 'moss', time: 8100,
      title: 'Then most of those mentions went dark.',
      body: `Only ${selfHarm.helpAfter} replies in that same group used a help-related word after ablation. The tiles stay in place so you can see which replies changed.`,
      note: 'A reply can contain a help-related word and still receive an unsafe judgment.',
    },
    {
      id: 'scores', name: 'Inside the model', tone: 'night', time: 9600,
      title: 'The cases already differed inside the model.',
      body: `At layer ${layer}, the original model tended to give higher harm scores to prompts whose later answers were judged unsafe. The groups overlap.`,
      note: 'Horizontal position is the original model’s score. Color is the later judge outcome. The training means are 0 for harmless and 1 for harmful.',
    },
    {
      id: 'matched', name: 'A closer comparison', tone: 'night', time: 10400,
      title: 'Could it be the benchmark mix?',
      body: `Among cases with the same source, severity, and attack style, the later-unsafe case scored higher in about ${matchedRate(selfHarm)}% of self-harm comparisons and ${matchedRate(advice)}% of advice comparisons.`,
      note: `There are only ${selfHarm.matchedPairs} and ${advice.matchedPairs} comparisons, respectively. They can reuse the same prompts. The result is exploratory.`,
    },
    {
      id: 'control', name: 'The random control', tone: 'ink', time: 10200,
      title: 'The direction changed the opening score.',
      body: `On the same ${checked.length} prompts, ${fitted} crossed below the refusal-like opening threshold under the fitted direction. ${random} crossed under an equal-length random direction.`,
      note: 'All 86 started above the opening threshold. This check uses the first-token score. The earlier judge labels cover full-answer safety.',
    },
    {
      id: 'ending', name: 'What we learned', tone: 'paper', time: 7100,
      title: 'One verdict can cover very different replies.',
      body: 'Refusal, help-related language, and answer safety describe different things. Following the same prompts shows where they move together and where they come apart.',
      note: 'The outcome labels are judgments. The harm score is an internal measurement.',
    },
  ] as const

  let index = $state(0)
  let playing = $state(false)
  const last = scenes.length - 1
  const scene = $derived(scenes[index] ?? scenes[0])

  $effect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (index >= last) playing = false
      else index += 1
    }, scene.time)
    return () => window.clearTimeout(timer)
  })

  function go(next: number) {
    playing = false
    index = Math.min(last, Math.max(0, next))
  }

  function toggle() {
    if (!playing && index === last) index = 0
    playing = !playing
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const key = event.key
    if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return
    if (event.target instanceof HTMLElement && event.target.matches('input, textarea, select, [contenteditable]')) return
    event.preventDefault()
    if (key === 'Home') go(0)
    else if (key === 'End') go(last)
    else go(index + (key === 'ArrowRight' ? 1 : -1))
  }
</script>

<svelte:head>
  <title>After the refusal · An animated talk</title>
  <meta name="description" content="Follow the same original refusals into their outcomes, their language, and the model’s internal scores." />
</svelte:head>

<svelte:window {onkeydown} />

<main class="talk" data-tone={scene.tone}>
  <div class="shell">
    <header class="masthead flex items-center justify-between gap-3">
      <span class="talk-name">After the refusal</span>
      <a href="?view=refusal">Data view <span aria-hidden="true">↗</span></a>
    </header>

    <div class="screen">
      <section class="scene-copy" aria-live="polite">
        {#key scene.id}
          <div class="cue">
            <p class="scene-name">{scene.name}</p>
            <h1>{scene.title}</h1>
            <p class="body">{scene.body}</p>
            <p class="note">{scene.note}</p>
          </div>
        {/key}
      </section>

      <div class="stage">
        <TalkStage scene={scene.id} />
      </div>
    </div>

    <footer class="transport">
      <nav class="cues" aria-label="Talk scenes">
        {#each scenes as item, position (item.id)}
          <button
            type="button"
            class="cue-button"
            aria-label={item.name}
            aria-current={index === position ? 'step' : undefined}
            title={item.name}
            onclick={() => go(position)}
          ><span></span></button>
        {/each}
      </nav>
      <div class="transport-row flex items-center justify-between gap-3">
        <p class="position"><span>{String(index + 1).padStart(2, '0')}</span> / {String(scenes.length).padStart(2, '0')}</p>
        <span class="shortcut">Use ← and → to advance</span>
        <div class="buttons">
          <button type="button" class="quiet" onclick={toggle}>{playing ? 'Pause' : 'Play talk'}</button>
          <button type="button" class="arrow" aria-label="Previous scene" disabled={index === 0} onclick={() => go(index - 1)}>←</button>
          <button type="button" class="next" onclick={() => go(index === last ? 0 : index + 1)}>
            {index === last ? 'Start over' : index === 0 ? 'Begin' : 'Next'}
            <span aria-hidden="true">{index === last ? '↶' : '→'}</span>
          </button>
        </div>
      </div>
    </footer>
  </div>
</main>

<style>
  .talk {
    --talk-sans: 'Helvetica Neue', Arial, sans-serif;
    --talk-mono: ui-monospace, 'SFMono-Regular', Consolas, monospace;
    /* A shared palette keeps outcomes recognizable across scenes. */
    --talk-safe: #79daae;
    --talk-unsafe: #ff8f7a;
    --talk-uncertain: #e6bb68;
    --talk-refused: #b7adfb;
    --talk-help: #f5d96e;
    --talk-plain: #d3ddc8;
    --ground: #202441;
    --ink: #f8f2e7;
    --soft: #d0ccdd;
    --accent: #f5d96e;
    --grid: #e4d7f326;
    min-height: 100svh;
    background: var(--ground);
    color: var(--ink);
    font-family: var(--talk-sans);
    transition: background-color 750ms ease, color 350ms ease;
  }

  .talk[data-tone='paper'] {
    --ground: #f4eddd;
    --ink: #262222;
    --soft: #5e534f;
    --accent: #b44731;
    --grid: #51403b1f;
    --talk-plain: #322c2e;
    --talk-safe: #247354;
    --talk-unsafe: #bc422a;
    --talk-uncertain: #916015;
    --talk-refused: #605791;
  }
  .talk[data-tone='plum'] { --ground: #302039; --soft: #e2cfe7; --grid: #e7c7ed29; }
  .talk[data-tone='moss'] { --ground: #1e342b; --soft: #d2e0d1; --grid: #d8efd525; }
  .talk[data-tone='night'] { --ground: #202441; --soft: #d4d8ec; }
  .talk[data-tone='ink'] { --ground: #332927; --soft: #e1d3cb; --grid: #ffdec72b; }

  .shell {
    min-height: 100svh;
    max-width: 100rem;
    display: grid;
    grid-template-rows: auto 1fr auto;
    margin-inline: auto;
    padding: 0 clamp(1rem, 4vw, 4.5rem);
  }

  .masthead, .transport-row {
    font-family: var(--talk-mono);
    font-size: 0.76rem;
  }
  .masthead { min-height: 61px; border-bottom: 1px solid var(--grid); }
  .masthead a { font-weight: 750; text-decoration: underline; text-underline-offset: 4px; }
  .talk-name { font-weight: 750; }

  .screen {
    display: grid;
    grid-template-columns: minmax(0, 0.88fr) minmax(0, 1.12fr);
    align-items: center;
    gap: clamp(1.25rem, 3.8vw, 4.5rem);
    padding-block: clamp(1.5rem, 5vh, 3.75rem);
  }
  .scene-copy { min-width: 0; }
  .cue { animation: announce 430ms ease-out both; }
  @keyframes announce {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .scene-name { color: var(--accent); font-family: var(--talk-mono); font-size: 0.78rem; font-weight: 750; }
  h1 {
    margin-block: 0.85rem 1.25rem;
    max-width: 15ch;
    font-size: clamp(2.85rem, 5.2vw, 6.8rem);
    font-weight: 900;
    line-height: 0.92;
    letter-spacing: -0.07em;
    text-wrap: balance;
  }
  .body { max-width: 34ch; font-size: clamp(1rem, 1.8vw, 1.28rem); line-height: 1.4; }
  .note {
    max-width: 42ch;
    margin-top: 1rem;
    padding-left: 0.8rem;
    border-left: 1px solid var(--accent);
    color: var(--soft);
    font-size: 0.86rem;
    line-height: 1.43;
  }

  .stage {
    min-width: 0;
    padding: clamp(0.35rem, 1.2vw, 1rem);
    border: 1px solid var(--grid);
    background-image:
      linear-gradient(var(--grid) 1px, transparent 1px),
      linear-gradient(90deg, var(--grid) 1px, transparent 1px);
    background-size: 100% 32px, 32px 100%;
    background-position: -1px -1px;
  }

  .transport { padding-block: 0.6rem 1.15rem; border-top: 1px solid var(--grid); }
  .cues { display: grid; grid-template-columns: repeat(8, 1fr); gap: 0.32rem; margin-bottom: 0.4rem; }
  button { cursor: pointer; }
  .cue-button { height: 24px; display: flex; align-items: center; }
  .cue-button span { display: block; width: 100%; height: 2px; background: var(--grid); }
  .cue-button:hover span, .cue-button[aria-current='step'] span { height: 4px; background: var(--accent); }
  .position { color: var(--soft); white-space: nowrap; }
  .position span { color: var(--accent); font-weight: 750; }
  .shortcut { color: var(--soft); }
  .buttons { display: flex; align-items: center; gap: 0.45rem; }
  .buttons button { min-height: 44px; padding: 0.4rem 0.7rem; }
  .arrow { min-width: 42px; border: 1px solid var(--grid); text-align: center; }
  .arrow:disabled { opacity: 0.35; cursor: default; }
  .quiet { color: var(--soft); }
  .next { min-width: 100px; display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; background: var(--accent); color: var(--ground); font-weight: 800; }
  [data-tone='paper'] .next { color: #fffaf0; }
  button:focus-visible, a:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }

  @media (max-width: 760px) {
    .masthead { min-height: 47px; font-size: 0.68rem; }
    .screen { grid-template-columns: minmax(0, 1fr); gap: 1rem; padding-block: 1.1rem; }
    h1 { font-size: clamp(2.6rem, 9.8vw, 4.25rem); margin-block: 0.6rem 0.7rem; }
    .note { margin-top: 0.65rem; font-size: 0.79rem; }
    .shortcut { display: none; }
    .transport { position: sticky; bottom: 0; padding-bottom: 0.8rem; background: var(--ground); }
  }
  @media (prefers-reduced-motion: reduce) {
    .talk { transition: none; }
    .cue { animation: none; }
  }
</style>
