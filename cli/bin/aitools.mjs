#!/usr/bin/env node
import { run } from '../src/cli.mjs';
import { CliError } from '../src/catalog.mjs';

try {
  await run(process.argv.slice(2));
} catch (error) {
  if (error instanceof CliError) {
    console.error(`aitools: ${error.message}`);
    process.exitCode = 1;
  } else if (error?.code === 'EPIPE') {
    process.exitCode = 0;
  } else {
    console.error(error);
    process.exitCode = 2;
  }
}
