import { validateEntries } from './validate-editorial.mjs';
import picks from '../catalog/editorial/tool-of-the-week.json' with { type: 'json' };
import { readCatalog } from './catalog.mjs';

try {
  const { tools, categories, warnings } = await readCatalog();
  const errors = validateEntries(picks, new Set(tools.map((t) => t.id)));
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(`Catalog valid: ${tools.length} tools across ${categories.length} categories.`);
  if (warnings.length) {
    console.log(
      `${warnings.length} editorial warning(s) (non-blocking). Run with --warnings to list them.`,
    );
    if (process.argv.includes('--warnings'))
      for (const w of warnings) console.log(`  warning: ${w}`);
  }
} catch (error) {
  console.error(`Catalog validation failed:\n${error.message}`);
  process.exitCode = 1;
}
