# Publishing checklist (not yet done)

Nothing here has been published. `server.json` is prepared and ready; a maintainer runs these steps.
Status as of the MCP Registry docs read on 2026-11-22: the registry is in preview, so re-check the
[quickstart](https://modelcontextprotocol.io/registry/quickstart) before publishing.

## Rules the registry enforces

- The registry stores metadata only. The npm package must exist first.
- `name` in `server.json` must equal `mcpName` in `package.json` (`io.github.aliammari1/awesome-ai-tools`).
  With GitHub login the name must start with `io.github.<your-github-username>/`. If the GitHub
  username differs from `aliammari1`, change both files.
- `server.json` `version` and `packages[0].version` must equal the npm package version.
- `description` is limited to 100 characters.
- npm tarballs are immutable. A missing `mcpName` in a published version means a version bump.

## Steps

1. Confirm the npm scope `@aliammari` is owned by the publisher, or rename the package in
   `package.json` and `server.json` (`packages[0].identifier`).
2. From `mcp/`: `bun install`, `bun run test`, `bun run build`.
3. Inspect the tarball: `npm pack --dry-run` (expect `dist/`, `README.md`, `package.json` only).
4. `npm publish --access public` (`prepublishOnly` rebuilds).
5. Install `mcp-publisher` (see the quickstart) and run `mcp-publisher validate` in `mcp/`.
6. `mcp-publisher login github`, then `mcp-publisher publish`.
7. Verify: `curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.aliammari1/awesome-ai-tools"`.

## Versioning and lifecycle policy

- Semantic versioning. Tool names and output field names are the stable contract: removing or
  renaming them is a major bump; adding tools or fields is a minor bump; data-only changes need no
  release, because the server reads the catalog at start-up (checkout) or from the published JSON.
- Each release updates `package.json`, `server.json` (both version fields) together.
- To retire a version use `mcp-publisher status` to mark it deprecated rather than deleting it.

## Release automation (to add by a maintainer, not done here)

A GitHub Actions workflow on tag `mcp-v*` should: run tests, build, `npm publish` with provenance,
then publish to the registry with the `mcp-publisher` GitHub Action using GitHub OIDC, after
checking that the tag, `package.json` and `server.json` versions agree. See
<https://modelcontextprotocol.io/registry/github-actions>. Workflows live in `.github/`, which this
change did not touch.

## Remote hosting

The server speaks stdio. A hosted Streamable HTTP endpoint is not built. If one is added later,
add a `remotes` entry (`type: streamable-http`) to `server.json`.
