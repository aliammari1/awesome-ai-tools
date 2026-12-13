# Maintaining Awesome AI Tools

This guide covers routine review and incident response. [CONTRIBUTING.md](CONTRIBUTING.md) is the shorter entry point for contributors.

## Review a catalog submission

1. Check the official destination and look for an existing entry, including a duplicate under another name or URL. Treat a link check as evidence of reachability only; it cannot establish that a product is safe or worthwhile.
2. Check that the description says what the tool does in plain language. Ask for a source for unusual capabilities, pricing, or open-source claims. Unknown metadata should stay `null`.
3. Confirm the category and subcategory help readers find the tool. A new category needs a clear reason; avoid creating one for a single entry.
4. Check the catalog JSON and generated `README.md` diff. The `source` field records how an entry was added; it is not a review or safety badge. Keep the diff focused.
5. Use the CI result for schema, generation, code checks, and build. Review dependency changes separately. Network link reports may need manual interpretation because sites can block automated requests.

The default contributor path is `bun ci`, creating or editing a tool record, `bun run generate:readme`, then `bun run check:pr`. The `check:pr` command runs catalog validation, verifies that `README.md` is in sync, and executes the test suite. CI runs the full check suite (catalog validation, tests, typechecking, format check, Awesome lint, and site build). CI reads PR code with read-only repository permissions. Do not give untrusted PR jobs deployment credentials or automatic write access to the repository.

## Keep the catalog trustworthy

Fix ordinary dead links or stale descriptions through public issues and pull requests. Mark a genuinely retired product `deprecated` or `discontinued` when preserving its record helps maintainers understand the catalog history. These records are excluded from public clickable listings. Remove a confirmed malicious, hijacked, or phishing destination from the catalog promptly. Follow [SECURITY.md](SECURITY.md) for private reports; do not copy sensitive report details into a public issue before remediation.

The scheduled link check is a maintenance signal. Review redirects and context before changing records, and avoid repeatedly contacting a site that rejects automated traffic. Keep private-address exclusions enabled for any job that visits contributor-supplied URLs.

## CI and dependency upkeep

Keep the Bun version in `package.json` aligned with CI, and install from the lockfile with `bun ci`. Review dependency updates for release notes, license changes, and relevant advisories. Run `bun run check` before merging changes to scripts, catalog validation, or the site. The workflow's aggregate result is named **CI gate**. Review branch protection and merge queue rules before changing them: require **CI gate**, and retire any old **PR gate** or **Merge gate** requirements only after confirming the new check runs and reports correctly. Merge queue checks need the same validation as pull requests if a queue is enabled.

Dependency vulnerabilities are audited via `bun run audit:dependencies`. As documented in [SECURITY.md](SECURITY.md), the lint-only advisory `GHSA-vfj7-8cjw-p6xm` (`braces@3.0.3` via `awesome-lint`) is ignored using an explicit, single-advisory flag. Do not use blanket `--ignore` flags. Re-evaluate this ignore when `awesome-lint` or its upstream dependencies are bumped.

Pinned GitHub Actions reduce surprise updates. Update pins deliberately and review the upstream action and release notes. A PR job should be able to validate without secrets. Keep publication or deployment credentials in a separate trusted path.

## Multilingual Architecture and SEO Strategy

The static directory supports 7 locales (`en`, `fr`, `ar`, `es`, `de`, `zh`, `ja`), building detail pages and category listings across each locale.

- **Canonical Content:** `en` (English) is the single canonical source of truth for all tool descriptions, categories, and catalog metadata.
- **Duplicate Content & Google Search Central Compliance:**
  - Legacy locale URLs currently render English fallback UI and content so existing links do not break. Per Google Search Central guidelines on duplicate content:
    1. Every non-English page emits `<meta name="robots" content="noindex, follow">` to prevent indexing of untranslated duplicates.
    2. Every non-English page sets `<link rel="canonical">` to the corresponding `/en/...` route.
    3. `sitemap.xml` strictly indexes only `/en/...` URLs, keeping search crawler budgets focused on canonical pages.
    4. `hreflang` tags are intentionally omitted until human or full localized content is published for each language.
- **Edge Routing:** Root `/` redirects to `/en/` via `public/_redirects` (HTTP 302 on Cloudflare Pages) with fallback client meta-refresh in `src/pages/index.astro`. In Cloudflare Pages, static files in `dist/` (`dist/index.html`) take precedence over `_redirects` rules, serving `index.html` with client-side dark-themed meta-refresh unless edge redirect rules or Cloudflare Bulk Redirects are configured to intercept `/`.

## Release the CLI and MCP server

`aifind` (CLI) and `aifind-mcp` (MCP server) are on npm. The MCP server is listed in the MCP Registry as `io.github.aliammari1/aifind`.

1. Bump the version: `cli/package.json` for the CLI; for the MCP server, `mcp/package.json` and both version fields in `mcp/server.json`.
2. Merge to `main`, then push a tag: `cli-v<version>` or `mcp-v<version>`.
3. `release-cli.yml` / `release-mcp.yml` check that the tag and versions match, then test, build and publish with trusted publishing (OIDC) and provenance. Both run in the `npm-release` environment.
4. For the MCP server, run `mcp-publisher publish` in `mcp/` (after `mcp-publisher login github`) to update the registry entry.

Trusted publishing needs, once per package on npmjs.com: Settings > Trusted Publisher > GitHub Actions, repository `aliammari1/awesome-ai-tools`, the package's workflow file, environment `npm-release`. Without it, publish by hand from a clean checkout of `main` (`npm publish --access public`; your account needs 2FA).

## Deployment

The repository contains a Cloudflare Pages project name and `dist` output directory in [`wrangler.toml`](wrangler.toml). It does not establish whether the live Pages project uses Git integration or direct upload. Before editing deployment automation or repository settings, verify in the Cloudflare dashboard:

- the connected repository and production branch, if Git integration is enabled;
- the build command, output directory, environment variables, and custom domain;
- preview deployment permissions and the last successful production deployment.

Record the verified deployment mode and rollback steps here when they are known. If Git integration is active, confirm that a merged change produces the expected production deployment. If direct upload is active, document the trusted workflow and credential scope before changing it. For a bad release, use the Pages deployment history to restore the last known good deployment, then fix the source and rerun CI. Do not point production at an unreviewed PR build.

## Review submissions locally

Run `bun run inbox` with GitHub CLI authenticated. Open `.maintainer/inbox.html` to filter up to 300 open PRs and 300 issues. The Markdown, CSV and issue snapshot sit beside it. Keep these files private. The command reads GitHub without posting or editing anything.

The **Contributor replied** filter looks for a submitter comment after a maintainer comment or review. Check the thread before responding. Inline replies, edits, new commits and long threads may require manual inspection. Duplicate and wording flags are prompts for review. Direct PRs and issue submissions are both welcome.

Run `bun run batch 123 456` with selected issue numbers to prepare a local draft. Check the live issues, affiliation, evidence and duplicates before copying any records. Refresh the inbox first if the snapshot is stale. The draft stays under `.maintainer/` until you decide to use it.

## Read the catalog review

For a PR that changes tool records, open **Actions → Catalog review** and select the run for that PR. Its summary shows field changes, possible duplicates, missing evidence and the affiliation disclosed in the PR description. Check the linked sources yourself. A green run does not approve a listing, and it can also be a skip: if the summary says the report is not on the base branch yet, no report was made.

The job runs the base branch’s review code against proposed catalog data with read-only permissions. GitHub takes the workflow file itself from the PR, so a PR that also edits `.github/workflows/catalog-review.yml` can change its own report: review that diff first and do not rely on its summary. The CI validator remains the only hard gate. It leaves PR descriptions and discussion threads alone. For an issue submission, use the local inbox first. The same report runs once you propose the records in a PR.
