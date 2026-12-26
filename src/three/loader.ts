import type { ElementFactory, ElementId, ElementModule } from './types';

// Each element becomes its own chunk, fetched only when its scene is close.
const factories = import.meta.glob<{ default: ElementFactory }>('./elements/*/index.ts');

export async function loadElement(id: ElementId): Promise<ElementModule> {
  const load = factories[`./elements/${id}/index.ts`];
  if (!load) throw new Error(`Unknown 3D element: ${id}`);
  return (await load()).default();
}
