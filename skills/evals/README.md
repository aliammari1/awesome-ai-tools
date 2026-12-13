# Evaluation specs

One JSON file per skill. Each entry has a `prompt`, optional `setup`, `expected_behaviors` (what a good run does) and
`failure_conditions` (what makes a run fail). They are specifications for a person or a harness to run later. None of them
has been run, and no pass rate is claimed.

How to run one by hand:

1. Start a fresh agent session with the skills installed (see `../README.md`).
2. Paste the `prompt`. Apply `setup` if present. Pin the catalog so numbers match: in a repository checkout run
   `bun run generate:data` first, then pass `--file public/data/latest/catalog.json`; without a checkout, save
   `https://docs.aliammari.dev/data/latest/catalog.json` once and pass that file to every run. Only the latest catalog
   is published, so check its `dataVersion` against the spec's and refresh quoted values if they differ.
3. Check every expected behaviour and every failure condition. Record a pass or fail with the transcript.
4. Compare against the same prompt without the skill, to see what the skill changes.

Values quoted in the specs (counts, names) come from dataVersion 2026.11.08 and drift as records are verified; refresh them
from the script output before a run. The shared failure conditions (no judgement words, no tracking parameters, the closing
note) are repeated in each entry on purpose so that a harness can read an entry alone.
