# Before “no”

An interactive Vis4AI talk for the AI-aided pair. The story opens in a gallery with a room-sized “NO” assembled from 1,000 prompt tiles. The tiles move between the two recorded Phase I conditions. The camera then enters a dark room where a sheet of measured refusal–answer comparisons turns through 90 degrees. One axis is the score gap from a learned direction. The other is the gap from the vocabulary decoder. The audience can advance through block inputs or match on recorded prompt metadata while watching the same pair comparisons.

The light gallery and the dark comparison room use one 3D stage, camera movement, and large type for projection. The shape of “NO” is staged. It stands for the 1,000 prompts, and does not encode rank. The comparison sheet uses a different mark. Each point is a considered refusal–answer pair. Both endpoints in the 90-degree turn use the same pairs. Do not equate the raw refusal flag, the first-token proxy and safety.

The done check is an independent recalculation of the sample, both readouts, and the matching comparison. Run the production presentation through all beats on desktop and phone, with keyboard, reduced motion and a WebGL fallback. Capture at least one held frame and one frame during the room reveal and the turn. Retain the course evidence and the AI interaction log. The other pair’s Phase II findings and joint recording belong to the full group presentation.

## Open or rebuild

The standalone file is `dist/Before no.html` after the build below. Double-click it or use `open` on macOS. It contains the fonts, Three.js rendering code, evidence and interaction. A browser without WebGL2 shows the same data in a flat canvas. The controls work with a keyboard and honor the system’s reduced-motion preference.

Run these commands from the existing `phase2_ai/adrian/app` directory. They use the package versions in the repository lock file.

```sh
pnpm install --frozen-lockfile
pnpm exec vite build --config no.config.ts
node no/standalone.ts
```

For the editable preview, run `pnpm exec vite --config no.config.ts`. For type checks, run `pnpm check`. To regenerate the numerical input, run `node no/export-evidence.ts`. It reads `../data/atlas.json` and exports only anonymous outcome codes and measured scores. No model download or private evaluation file is needed to build or present.

## Present

Use the arrow keys to advance and the Index to jump to a scene. Press F for fullscreen. Cue shows presenter notes. In the 90-degree scene, drag the plot or use the Direction and Logit lens buttons. Pin one pair to follow a concrete disagreement. In the depth scene, Travel to 31 runs the sequence of recorded block inputs. The prompt set selector narrows the calculation, and the colored legend filters the view.

The room is the visual story. The observed Phase I tiles, the same-pair rank measurements, and the final first-token ranking are separate measurements explained in the Evidence drawer. The [scientific audit](notes/2026-12-08-scientific-audit.md) records the source counts and checks. The [pair-space notes](notes/2026-12-08-pair-space-encoding.md) give the axis transforms and why their limits stay fixed. The [Phase II interaction record](../../../../ai-interactions/phase2/log.md) tracks the abandoned design and the 3D replacement.
