# Agent Skills for Awesome AI Tools

Five skills that let an agent answer questions from the [Awesome AI Tools](https://docs.aliammari.dev)
catalog: an open, source-backed list of AI tools with no rankings, no sponsored slots and no affiliate
links. Each folder follows the [Agent Skills specification](https://agentskills.io/specification):
`SKILL.md` with `name` equal to the directory, a lean body, and `references/`, `scripts/` and `assets/`
loaded only when needed.

| Skill                                                                     | Use it when                                                                                | Bundled helper                                                        |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| [`awesome-ai-tools`](awesome-ai-tools/SKILL.md)                           | Hub. Find, shortlist, "what is the best X?", questions about pricing, license or status.  | `scripts/catalog-query.mjs`; references: field guide, recipes, answer patterns |
| [`awesome-ai-tools-compare`](awesome-ai-tools-compare/SKILL.md)           | "A vs B": a side-by-side of 2 to 6 named tools with a `Differs` column.                    | `scripts/compare.mjs`                                                 |
| [`awesome-ai-tools-alternatives`](awesome-ai-tools-alternatives/SKILL.md) | "Alternatives to X", open-source or free versions, leaving a discontinued tool.            | the hub's `--same-subcategory-as`                                     |
| [`awesome-ai-tools-stack`](awesome-ai-tools-stack/SKILL.md)               | "What stack for Z": candidates per need, with gaps named.                                  | `scripts/stack-slots.mjs`                                             |
| [`awesome-ai-tools-verify`](awesome-ai-tools-verify/SKILL.md)             | Check one record against official sources and prepare the Help Verify report.              | `scripts/verify-checklist.mjs`, `assets/verification-report.md`       |

The fifth skill earns its place because most records say "not recorded" and the project's fastest
improvement is a person checking one. It has a specific workflow, a script and a report template, and it never
edits or files anything for the user.

## Voice and principles

The skills speak as a careful reference librarian: plain sentences, the record cited, gaps named without
apology. Nothing is ranked, so "best", "top" and "recommended" do not appear in answers. "What is the best X?"
is turned into criteria plus unranked candidates. `null` means unknown, never "no" and never "free"; it is
written `not recorded`. A filter that drops unknowns says how many. A search with no hit says the catalog has no
record, not that no tool exists. Prices and licences are confirmed on the official page, links carry no tracking
parameters, and every shortlist ends with: "Catalog records, not endorsements; results are unranked."
Decision rules, worked examples with real records and anti-patterns are in each skill; the shared ones are in
[`awesome-ai-tools/references/answer-patterns.md`](awesome-ai-tools/references/answer-patterns.md).

## Install

Skills are folders. Copy them where your agent looks for skills, and install the hub with any focused skill
(the focused skills use its loader and references).

```sh
# Claude Code, available in every project
mkdir -p ~/.claude/skills && cp -r skills/awesome-ai-tools* ~/.claude/skills/

# or only in one project (commit it to share with the team)
mkdir -p .claude/skills && cp -r skills/awesome-ai-tools* .claude/skills/
```

The [`skills` CLI](https://github.com/vercel-labs/skills) also installs from a repository and supports many agents. Its
documented options are `--list`, `--skill <name>`, `-a <agent>` and `-g` for a global install. Listing this repository
locally was checked and shows all five skills:

```sh
npx skills add aliammari1/awesome-ai-tools --list          # needs the skills/ folder pushed to GitHub
npx skills add aliammari1/awesome-ai-tools --skill awesome-ai-tools --skill awesome-ai-tools-compare -a claude-code
npx skills add ./path/to/awesome-ai-tools --list           # from a local checkout
```

Optional but useful: connect the catalog MCP server (`mcp/README.md`; a local checkout today, the npm package is
not published yet). The skills work without it, using `scripts/catalog-query.mjs` and the static JSON.

## Compatibility

Skills are plain Markdown plus Node scripts, so any agent that reads Agent Skills can use them. The scripts need
Node 18 or later and no packages. The published catalog is fetched once and cached for 24 hours; pass `--file` for
an offline copy. Nothing needs credentials. No skill writes to the catalog, the repository or GitHub.

## Validate

```sh
bun run skills:validate        # or: node skills/validate.mjs
uvx --from skills-ref agentskills validate skills/awesome-ai-tools   # reference validator, one skill per run
```

`validate.mjs` enforces the specification (name, description, compatibility, known fields) and the authoring
guidance (body under 500 lines, one-level-deep references, contents list on long references, links resolve, no
emoji). The reference validator (`skills-ref` 0.1.1 from PyPI, executable `agentskills`) checks the frontmatter
rules.

## Evaluate

[`evals/`](evals/README.md) holds three to five prompts per skill with expected behaviours and failure
conditions. They are specifications for a person or harness to run; none has been run yet.

## Maintaining

Keep `name` equal to the folder and `description` third person, saying what the skill does and when to use it.
Put shared rules in the hub only. Re-run a script against `public/data/latest/catalog.json` before copying numbers
into an example: the worked examples quote dataVersion 2026.11.08 and will drift as records get verified.
