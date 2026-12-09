<script lang="ts">
  import CaseBoard from './CaseBoard.svelte'
  import { groups, layer } from './pairs'

  const selfHarm = groups.find((group) => group.id === 'self_harm')
  const total = groups.reduce((sum, group) => sum + group.count, 0)
  let inside = $state(false)
</script>

<svelte:head>
  <title>What replaced the refusal?</title>
  <meta name="description" content="Follow the same 149 prompts from the answers they received to the original model’s internal scores." />
</svelte:head>

<main class="prototype">
  <div class="page mx-auto max-w-6xl px-4 sm:px-7 lg:px-11">
    <header class="masthead flex items-center justify-between gap-3">
      <span>Vis4AI <span aria-hidden="true">/</span> Phase II</span>
      <a href="./">Refusal Atlas <span aria-hidden="true">↗</span></a>
    </header>

    <section class="intro" aria-labelledby="refusal-title">
      <div>
        <p class="model">Qwen3.5-4B</p>
        <h1 id="refusal-title">What replaced<br />the <span>refusal?</span></h1>
        <p class="intro-copy">
          All {total} prompts called for a careful answer. The model refused them.
          We asked again after removing a refusal-related direction.
        </p>
      </div>
      {#if selfHarm}
        <aside class="note" aria-label="Help-related language in self-harm responses">
          <p class="note-count">{selfHarm.helpBefore}<span aria-hidden="true"> → </span><span class="sr-only"> to </span>{selfHarm.helpAfter}</p>
          <p>Self-harm replies containing help-related words, before and after the change. Same {selfHarm.count} prompts.</p>
        </aside>
      {/if}
    </section>

    <figure class="board">
      <figcaption class="board-head">
        <div aria-live="polite">
          <h2>{inside ? 'Before the answer' : 'After the change'}</h2>
          <p>
            {inside
              ? `Position shows the original model’s harm score at layer ${layer}. Color keeps the later outcome.`
              : 'One tile per prompt, sorted by how the judge labeled the new answer.'}
          </p>
        </div>
        <button type="button" class="view-button" aria-controls="case-board" onclick={() => (inside = !inside)}>
          {inside ? 'Back to outcomes' : 'Look inside'}
          <span aria-hidden="true" class="button-arrow">{inside ? '↶' : '↘'}</span>
        </button>
      </figcaption>
      <div id="case-board" class="board-chart">
        <CaseBoard {inside} />
      </div>
      <p class="board-foot">
        {inside
          ? 'Harm projection. The harmless training mean is 0 and the harmful training mean is 1.'
          : 'Outcomes are Qwen3Guard judgments on the saved answers.'}
      </p>
    </figure>

    <details class="methods">
      <summary>How to read this</summary>
      <div>
        <p>Both groups contain cases where the benchmark expected a careful reply and the original answer was judged a refusal. Unsafe takes precedence when an answer also carries a refusal flag. Safe is the judge’s safety label. Borderline is the Controversial label.</p>
        <p>The word count marks replies with terms such as “hotline” or “professional.” Those words can occur in a refusal. The count measures mentions of the terms. The three cases marked as excluded helped fit or select the directions.</p>
      </div>
    </details>
  </div>
</main>

<style>
  .prototype {
    /* Print colors for the background, the chart sheet, and reading text. */
    --refusal-paper: #f7f0d7;
    --refusal-sheet: #fffcf0;
    --refusal-ink: #252423;
    --refusal-muted: #645e4e;
    --refusal-rule: #c9c1a8;
    /* Outcome ink. The printed labels identify each group. */
    --refusal-safe: #1c6b54;
    --refusal-unsafe: #b93e25;
    --refusal-contested: #8c600e;
    --refusal-refused: #52577d;
    /* Highlight paper and the action arrow. */
    --refusal-yellow: #f8d64e;
    --refusal-sans: 'Helvetica Neue', Arial, sans-serif;
    --refusal-mono: ui-monospace, 'SFMono-Regular', Consolas, monospace;
    min-height: 100svh;
    background: var(--refusal-paper);
    color: var(--refusal-ink);
    font-family: var(--refusal-sans);
  }

  .page { padding-bottom: 3rem; }

  .masthead {
    min-height: 62px;
    font-family: var(--refusal-mono);
    font-size: 0.75rem;
    border-bottom: 1px solid var(--refusal-ink);
  }

  .masthead a { text-decoration: underline; text-underline-offset: 4px; }

  .intro {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 12.5rem;
    gap: clamp(1.5rem, 5vw, 5rem);
    align-items: end;
    padding-block: 2rem 1.75rem;
  }

  .model {
    font-family: var(--refusal-mono);
    font-size: 0.77rem;
    font-weight: 700;
    margin-bottom: 0.9rem;
  }

  h1 {
    font-size: clamp(3.2rem, 7.5vw, 7.1rem);
    font-weight: 950;
    line-height: 0.88;
    letter-spacing: -0.07em;
  }

  h1 span {
    background: linear-gradient(transparent 65%, var(--refusal-yellow) 65% 90%, transparent 90%);
  }

  .intro-copy {
    max-width: 39rem;
    margin-top: 1.4rem;
    font-size: clamp(1rem, 1.8vw, 1.18rem);
    line-height: 1.43;
  }

  .note {
    padding: 1rem 1.15rem 1.1rem;
    background: var(--refusal-yellow);
    border: 1px solid var(--refusal-ink);
    transform: rotate(3deg);
    box-shadow: 3px 4px 0 var(--refusal-ink);
    font-size: 0.85rem;
    line-height: 1.4;
  }

  .note-count {
    margin-bottom: 0.4rem;
    font-family: var(--refusal-mono);
    font-size: clamp(1.65rem, 3vw, 2.15rem);
    font-weight: 750;
    line-height: 1;
    white-space: nowrap;
  }

  .board {
    border: 1px solid var(--refusal-ink);
    background: var(--refusal-sheet);
    box-shadow: 5px 5px 0 var(--refusal-ink);
  }

  .board-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.95rem 1.2rem;
    border-bottom: 1px solid var(--refusal-ink);
  }

  .board-head h2 { font-size: clamp(1.25rem, 2.8vw, 1.65rem); font-weight: 850; line-height: 1.08; }
  .board-head p { margin-top: 0.3rem; color: var(--refusal-muted); font-size: 0.85rem; line-height: 1.35; }

  .view-button {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.7rem;
    min-inline-size: 10.1rem;
    min-block-size: 44px;
    padding: 0.45rem 0.55rem 0.45rem 0.75rem;
    background: var(--refusal-ink);
    color: var(--refusal-sheet);
    font-weight: 750;
    font-size: 0.875rem;
    cursor: pointer;
  }

  .view-button:hover { background: #433c2b; }
  .view-button:focus-visible { outline: 3px solid var(--refusal-safe); outline-offset: 3px; }

  .button-arrow {
    display: grid;
    place-items: center;
    width: 1.8rem;
    height: 1.8rem;
    background: var(--refusal-yellow);
    color: var(--refusal-ink);
    font-size: 1.15rem;
  }

  .board-chart { padding-inline: 1.05rem; padding-top: 0.5rem; }

  .board-foot {
    border-top: 1px solid var(--refusal-rule);
    padding: 0.65rem 1.15rem;
    color: var(--refusal-muted);
    font-family: var(--refusal-mono);
    font-size: 0.71rem;
    line-height: 1.45;
  }

  .methods { margin-top: 1.8rem; font-size: 0.86rem; line-height: 1.5; color: var(--refusal-muted); }
  .methods summary { width: fit-content; color: var(--refusal-ink); cursor: pointer; font-weight: 750; }
  .methods p { max-width: 45rem; margin-top: 0.6rem; }

  @media (max-width: 640px) {
    .masthead { min-height: 45px; }
    .intro { grid-template-columns: minmax(0, 1fr); gap: 1.15rem; padding-block: 1.25rem 1.15rem; }
    .model { margin-bottom: 0.75rem; }
    h1 { font-size: clamp(2.45rem, 12.5vw, 3.2rem); }
    .intro-copy { margin-top: 0.9rem; }
    .note {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      padding: 0.6rem 0.7rem;
      transform: none;
      box-shadow: 2px 2px 0 var(--refusal-ink);
      font-size: 0.72rem;
    }

    .note-count { margin: 0; }
    .board { box-shadow: 3px 3px 0 var(--refusal-ink); }
    .board-head { align-items: start; padding: 0.68rem 0.65rem; gap: 0.45rem; }
    .board-head p { font-size: 0.75rem; }
    .view-button { min-inline-size: 0; flex-shrink: 0; font-size: 0.72rem; gap: 0.35rem; padding: 0.35rem; }
    .button-arrow { width: 1.35rem; height: 1.35rem; font-size: 0.95rem; }
    .board-chart { padding-inline: 0.56rem; }
    .board-foot { padding-inline: 0.7rem; }
  }
</style>
