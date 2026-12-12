#!/usr/bin/env node
// Usage: node scripts/check-release-version.mjs <cli|mcp> [ref_type ref_name]
// Fails if package.json, server.json (mcp) and the release tag disagree. Used by release workflows.
import { readFileSync } from 'node:fs';

const [pkg, refType, refName] = process.argv.slice(2);
const prefixes = { cli: 'cli-v', mcp: 'mcp-v' };
if (!prefixes[pkg]) {
  console.error('Usage: check-release-version.mjs <cli|mcp> [ref_type ref_name]');
  process.exit(2);
}
const json = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const version = json(`${pkg}/package.json`).version;
const errors = [];
if (pkg === 'mcp') {
  const server = json('mcp/server.json');
  if (server.version !== version)
    errors.push(`server.json version ${server.version} != ${version}`);
  for (const p of server.packages ?? []) {
    if (p.version !== version)
      errors.push(`server.json package ${p.identifier} version ${p.version} != ${version}`);
  }
  if (server.name !== json('mcp/package.json').mcpName)
    errors.push('server.json name != package.json mcpName');
}
if (refType === 'tag' && refName !== `${prefixes[pkg]}${version}`) {
  errors.push(`tag ${refName} != ${prefixes[pkg]}${version}`);
}
if (errors.length) {
  for (const e of errors) console.error(`::error::${e}`);
  process.exit(1);
}
console.log(`${pkg} ${version}: versions consistent`);
