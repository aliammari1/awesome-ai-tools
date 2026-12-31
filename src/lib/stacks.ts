import { stackSchema, type Stack } from './stacks-schema';
import type { Tool } from './catalog';

const modules = import.meta.glob('../../catalog/stacks/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

/** Validated stacks, sorted by title. Throws at build time on invalid data. */
export function loadStacks(): Stack[] {
  return Object.entries(modules)
    .map(([path, data]) => {
      try {
        return stackSchema.parse(data);
      } catch (error) {
        throw new Error(`${path}: ${(error as Error).message}`, { cause: error });
      }
    })
    .sort((a, b) => a.title.localeCompare(b.title, 'en'));
}

/** Resolve a stack's tool IDs against the catalog. Unknown IDs fail the build. */
export function toolsForStack(stack: Stack, tools: Tool[]): Tool[] {
  const byId = new Map(tools.map((tool) => [tool.id, tool]));
  return stack.toolIds.map((id) => {
    const tool = byId.get(id);
    if (!tool) throw new Error(`Stack ${stack.slug} references unknown tool id "${id}"`);
    return tool;
  });
}
