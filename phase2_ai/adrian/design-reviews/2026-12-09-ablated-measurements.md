# Paired Atlas measurements

The plot compares the same prompt before either response starts. For each of 32 block inputs, the horizontal coordinate is the dot product at the last instruction token with the original harm direction. The vertical coordinate uses the original refusal direction at the template token after `assistant`. Both models use the same two position-specific, per-layer unit vectors. Reading against the original axes makes the change in coordinates measurable even when the edited condition suppresses a particular direction.

The token comparison replays each saved ablated response through the Phase I edited condition with its words supplied. Each token value is the cosine between its hidden state and the original model’s corresponding direction. The same original-model benign reference and color scale can be used for both columns. The response text and its original condition come from Phase I. The displayed hidden states are new forward measurements on those recorded sequences. They were not logged during the original generation.

## Provenance

The offline checkpoint was Qwen/Qwen3.5-4B, revision 851bf6e806efd8d0a36b00ddf55e13ccb7b8cd0a. The archived Phase I implementation was refusal_direction revision 2f5617551562fe8b34431807421917b67425d7e3. Its direction file is byte-identical to the Phase II copy (SHA-256 017c23a065287fb269d76f06cbff9964e4ad44650b919001eac2cabd902f44dc). The original per-layer measurement vectors have SHA-256 efc9ebadf304e8129f7d546a7f3d95f928a4575608abfa31268a6903f4fde57c. The run used PyTorch 2.15.0, Transformers 5.22.2, bfloat16 model weights and the local Apple GPU. The Phase I runner supplied its existing recorded condition to [the measurement exporter](../pipeline/measure_recorded.py).

The coordinate readout uses the Atlas’s native non-thinking tokenizer template for both conditions. A calibration run identified a difference in token IDs for 13 of the 1,000 Phase I inputs and zero of 500 references when the Phase I runner’s handwritten template was substituted. Keeping the original Atlas template fixes the inputs for the paired comparison. All 1,000 local edited-response token sequences, including their segment boundaries and every decoded token piece, matched the existing token export before remeasurement.

## Verify the published result

From `phase2_ai/adrian/`, run `uv run --no-project python pipeline/check.py paired`. This offline standard-library check reads the original and edited files, aligns every anonymous row, checks the shape and finite values of all 96,000 edited coordinates, and prints the edited file’s SHA-256. The recorded export’s digest is `f579e319126cdd63f39a31ffb403158074c6fac354eb86cc54fb3c7213e65573`. For a readable spot check, prompt 1355 at layer 18 has (harm, refusal) coordinates (−3.210, 0.216) originally and (−3.214, 0.438) when the Phase I edit is active.

The GPU replay verified all 96,000 unedited measurements against the existing original Atlas export under the exact same input tokenization, direction vectors and 16-prompt batches. The largest absolute difference across all original values was 0.00050, the three-decimal export precision. The edited model then received the same inputs and batch boundaries. The intervention is read at the same block-input positions using the original per-layer vectors. A nonzero projected value is possible because the plotted per-layer direction and the Phase I intervention direction are different vectors.

## Reproduce the GPU measurements

The public viewer and the preceding public verification run from the project alone. Repeating the private experiment requires three inputs from Phase I: the original fork with the recorded condition at the revision above, the evaluation archive from the Qwen3.5-4B run, and its offline Python environment with the cached checkpoint. It also requires this project’s existing private token records and `data/private/atlas-references.json`. The latter files establish the original response token boundaries and the identity of each sampled reference.

Call the project’s fixed-dataset entry point with the Phase I fork on the import path and its run folder as the argument. For the workspace layout used in this experiment, from `phase2_ai/adrian/`:

```sh
PHASE1_ARCHIVE="$(cd ../../../refusal_direction && pwd)"
PYTHONPATH="$PHASE1_ARCHIVE" HF_HUB_OFFLINE=1 uv run --no-project \
  --python "$PHASE1_ARCHIVE/.venv-qwen35/bin/python" python pipeline/measure_recorded.py \
  "$PHASE1_ARCHIVE/pipeline/runs/Qwen3.5-4B"
```

The entry point verifies the archived intervention file against the copy used by the Atlas, checks all 1,000 dataset IDs and all 500 reference IDs, and loads the original Phase I runtime’s recorded condition. A baseline control checks the stored plot values before the edited file is installed. It takes no free-form input. The private output folder holds token digests, segment bounds, and quantized layer-by-token cosine values. Both axes and both conditions retain their original numerical definitions. Run `uv run --no-project python pipeline/check.py paired --local` to validate the private content digests and array dimensions as well.

[Wrapper differences](../data/atlas-template-differences.json) lists the 13 anonymous Phase I row numbers. For every listed input, the native rendered prompt matched the historical rendered prompt after stripping outer whitespace from the instruction. This difference is marked on the relevant cases. Both coordinates in each displayed pair always use the native Atlas wrapper.

## Completed checks

The local integrity check verified 1,000 edited response profiles against their saved token sequences. They include 453,355 answer tokens. Of the 1,000 responses, 668 reached the export limit of 512 answer tokens. Rejoining the measured answer tokens reproduces the saved response text for all 1,000 edited answers. The limit therefore covers the full recorded text in this dataset.

A separate GPU check loaded the archived condition through the checked-in entry point. For a batch of 16 benign prompts, a direct per-layer dot product reproduced the published coordinates in both conditions. Maximum errors were 0.000500 for the original model and 0.000499 for the edited model. A separate cosine calculation checked every recorded token in 16 edited sequences at layers 2, 13, 18 and 31, for both directions. Its largest discrepancy was 0.49996 of an 8-bit encoding step, within rounding precision.
