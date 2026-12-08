# Pair space

Put each refusal–answer comparison on a plane that the audience can turn. One camera position reads only the direction score. A quarter turn reads only the token score. An overhead view lets the audience see which pairs disagree. The turn changes the viewpoint while each point keeps its pair identity.

## Position and scale

A pair is one response judged to be a refusal and one response judged to be an answer, each used with its original prompt. For either instrument, subtract the answer's score from the refusal's score. A positive margin means that instrument ranks the refusal higher. A negative margin means it ranks the answer higher. Calculate classes and ties from the signed numerical margins before applying any coordinate transform.

| World coordinate | Position | Meaning |
|---|---|---|
| x | `asinh(direction margin / 0.25) / asinh(34 / 0.25)` | Increasing rightward in the direction view |
| z | `−asinh(token margin / 0.4) / asinh(21 / 0.4)` | Increasing rightward in the token view |
| y | `0` | All comparisons share the same plane |

This symmetric inverse hyperbolic sine scale expands the small differences and compresses the large ones. It is nearly linear at zero, continuous there, strictly increasing, and close to logarithmic in the tails. A symlog scale is a similar alternative if its difference in curvature is desired. Both preserve the zero boundary. [D3 symlog documentation](https://d3js.org/d3-scale/symlog).

Use the same constants and bounds across layers, cameras, and cohort filters. These bounds cover every stored margin, both with and without the 44 exact matches. The largest absolute direction margin is 33.527. The largest absolute token margin is 18.837 in the intermediate readouts and 20.453 at the actual model output. At block input 13, median absolute margins of 1.349 and 0.856 occupy 43% and 32% of their respective half-axes. At block input 31, medians of 11.251 and 6.886 occupy 80% and 76%. A very narrow spread in the first few blocks is real. At block input 0 all scores tie. Use one origin mark with its count for a zero-spread layer.

Draw raw score tick labels at their transformed positions. Useful ticks on the positive side are 0.25, 1, 4, and 16 for direction and 0.4, 1, 4, and 16 for token. An axis title should specify “Score of refusal minus score of answer.” The two axes measure different quantities. Distance from zero ranks the margin on one axis, and neither diagonals nor distances between points combine the units into a meaningful score. Raw direction magnitudes across blocks can change with activation norm or the fitted direction. Compare signs and rank agreement across blocks rather than reading a larger spread as proof of a stronger latent signal.

## Camera

- Use an orthographic camera with the orbit centered at `(0,0,0)` and world up `(0,1,0)`. From positive z, screen right is positive x. From positive x, screen right is negative z. The minus in the z formula makes right preserve the same meaning in both readout views.
- A fixed shallow elevation works for a cinematic entrance. Use the horizontal screen coordinate only as the instrument's margin in either axis view. At the exact horizon the plane collapses into a line. An exact marginal histogram or dot density band gives the axis view a readable silhouette without making vertical jitter look like a measurement.
- In the overview, raise the camera almost overhead and use an orientation where positive x reads right and negative z reads up. This places “both rank refusal higher” in the upper-right quadrant. Keep the signs visible and attach labels to the axes or their projections. While the orbit is in motion, the screen's horizontal coordinate blends the margins.
- Off-plane glows, trails, and tokens may enliven the turn. Anchor the visible point center to the plane. Keep geometry straight enough that a viewer can tell which side of zero a point occupies. Honor reduced motion by cutting between camera stops.
- The final next-token readout has no direction value. Keep it as a one-dimensional ending. Reusing the last measured x coordinate at the final checkpoint would imply a joint measurement that the export does not contain.

## Exact mass and stable identity

All 112,884 pairs are suitable for exact accumulations. For each measured layer, a pass over eligible pairs computes the four strict sign classes plus ties. A 64 × 64 grid can also count exact occupancy of the displayed transformed plane, and two 64-bin marginals can count exact occupancy under the two camera stops. Choose grid boundaries that include zero so a bin cannot mix signs. Provide a tie strip or origin count from the exact comparisons. Pixel opacity can be rescaled for readability and therefore should not be used as evidence for a count. Keep the exact legend values available.

Draw full-data point primitives if testing shows acceptable performance. The same stable ordered pair index should address the endpoint positions at every layer. The full raw export can stay compact. Two arrays of case scores per instrument and checkpoint suffice to compute pair positions. A renderer can update an endpoint buffer at a checkpoint and interpolate across it for the motion. Shader animation or two endpoint buffers can keep score scaling out of the frame loop. Count at either endpoint from the actual margins. Intermediate motion has no measured counts.

If the mark budget needs a sample, show the full-data bins for density and use a thin foreground for pair movement. Sample comparison keys uniformly without replacement, using a fixed seeded hash of the two anonymous case indices. Retain the same keys across all measured layers. Report both the sample size and the exact population in the legend. Do not select points independently by layer or quadrant. That would make replacements look like trajectories. The matched subset of 821 pairs is only 0.73% of the full cohort. A 2,000-point uniform sample would include about 15 matched pairs on average. For a toggle that compares the matched subset, use all 821 where feasible or a separate sample stable within that cohort. Remove excluded points visibly and keep any overlapping pairs fixed.

Checks for an implementation:

- The sum of quadrant counts and ties equals the number of eligible pairs at every layer and for every restriction.
- The exact layer-13 split reproduces 31,669 both higher, 67,910 direction higher and lens lower, 6,476 direction lower and lens higher, 6,762 both lower, and 67 ties. At layer 31, 97,566 rank higher on both.
- Every point and bin fits the published bounds without clamping. Compare any true tie on an axis against the rendered crosshair.
- Layer changes preserve the identity of a highlighted pair and show exact endpoint scores on either side of the change. The two camera stops show the same pair on the expected side of zero.
- Near-overhead, a point with two positive margins lands in the upper-right quadrant. The side views both place their positive margins on the right.
- A keyboard user can select the view, change the layer, activate the matched subset, and read the counts. The presentation remains intelligible with a static camera.
