#!/usr/bin/env node
import { run } from '../src/cli.mjs';
import { CliError } from '../src/catalog.mjs';

// A consumer that stops reading early (`aitools export | head`) is normal in a pipeline.
process.stdout.on('error', (error) => {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
});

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
