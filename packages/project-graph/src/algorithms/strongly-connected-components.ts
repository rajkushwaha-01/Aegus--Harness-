/**
 * Tarjan's strongly connected components (SCC) algorithm on a directed adjacency list.
 * Returns components in deterministic order, with each component's node IDs sorted.
 */
export function findStronglyConnectedComponents(
  nodeIds: readonly string[],
  adjacency: ReadonlyMap<string, readonly string[]>
): string[][] {
  let index = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const components: string[][] = [];

  const sortedIds = [...nodeIds].sort();

  function strongConnect(v: string): void {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    const neighbors = [...(adjacency.get(v) ?? [])].sort();
    for (const w of neighbors) {
      if (!indices.has(w)) {
        strongConnect(w);
        const lowV = lowlink.get(v) ?? 0;
        const lowW = lowlink.get(w) ?? 0;
        lowlink.set(v, Math.min(lowV, lowW));
      } else if (onStack.has(w)) {
        const lowV = lowlink.get(v) ?? 0;
        const idxW = indices.get(w) ?? 0;
        lowlink.set(v, Math.min(lowV, idxW));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const component: string[] = [];
      while (stack.length > 0) {
        const w = stack.pop();
        if (w === undefined) {
          break;
        }
        onStack.delete(w);
        component.push(w);
        if (w === v) {
          break;
        }
      }
      component.sort();
      components.push(component);
    }
  }

  for (const id of sortedIds) {
    if (!indices.has(id)) {
      strongConnect(id);
    }
  }

  return components.sort((a, b) => (a[0] ?? '').localeCompare(b[0] ?? ''));
}
