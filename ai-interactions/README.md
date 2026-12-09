# AI interaction records

The records are separated by phase. Phase I files sit at the top of this folder (where they were submitted at the
midpoint); Phase II records are in `phase2/`.

| Phase | AI-aided pair | Record | Content |
|---|---|---|---|
| Phase I | Joseph Dorfman, Joshua Zelle | `prompt_for_vizualization.txt` | The prompt that produced the Phase I scrollytelling pipeline (`scrolly_pipeline/`, `output/scrolly/`) |
| Phase I | Joseph Dorfman, Joshua Zelle | `chatgpt_log_readable.pdf` | ChatGPT conversation used to explore additional plots and viewpoints |
| Phase II | Kacper Zaleski, Adrian Kaiser | `phase2/log.md` | Curated, append-only log, one block per session (Kacper with Claude Code, Adrian with Codex). It has one line per important prompt in the form `prompt → AI: suggestion → we: decision`, plus tagged `(failure)` and `(lesson)` notes |

The human-only pairs (Phase I: Kacper and Adrian, `humans/`; Phase II: Joe and Joshua, `phase2_humans/`) worked
without AI and have no records here.

Prompts and model answers contain harmful text, so full session transcripts are not part of the repository; the
log refers to prompts by ID, category or count. The reflection on these records is in `../ai_reflection_midpoint.md`
(Phase I) and `../ai_reflection_final.md` (both phases).
