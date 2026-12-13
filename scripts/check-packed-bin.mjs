#!/usr/bin/env node
// Usage: node scripts/check-packed-bin.mjs <cli|mcp>
// Runs `npm publish --dry-run` (which runs the prepack build) and fails if npm drops or cannot find
// a `bin` entry. npm only warns when it removes a bin it considers invalid, for example a path
// starting with "./", and would then publish a package whose command does not exist.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!['cli', 'mcp'].includes(dir)) {
  console.error('Usage: check-packed-bin.mjs <cli|mcp>');
  process.exit(2);
}
const { name, bin = {} } = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
if (!Object.keys(bin).length) {
  console.error(`${name}: package.json declares no bin`);
  process.exit(1);
}
const run = spawnSync('npm', ['publish', '--dry-run'], { cwd: dir, encoding: 'utf8' });
// After a release, the registry refuses the same version even in a dry run. The bin check happens
// before that, so the refusal is not a failure here.
const alreadyPublished = /previously published|cannot publish over/i.test(run.stderr);
if (run.status !== 0 && !alreadyPublished) {
  console.error(run.stdout, run.stderr);
  console.error(`${name}: npm publish --dry-run failed`);
  process.exit(1);
}
const binWarnings = run.stderr
  .split('\n')
  .filter((line) => /\bbin\b|bin\[/i.test(line) && /warn/i.test(line));
if (binWarnings.length) {
  console.error(binWarnings.join('\n'));
  console.error(`${name}: npm would publish without a working command; fix "bin" in package.json`);
  process.exit(1);
}
console.log(`${name}: bin ${Object.keys(bin).join(', ')} kept by npm publish`);
