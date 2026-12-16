export interface TopologicalSortResult {
  readonly sorted: string[];
  readonly hasCycle: boolean;
}

/**
 * Deterministic Kahn's topological sort for a directed graph.
 */
export function topologicalSort(
  nodeIds: readonly string[],
  adjacency: ReadonlyMap<string, readonly string[]>
): TopologicalSortResult {
  const inDegree = new Map<string, number>();
  for (const id of nodeIds) {
    inDegree.set(id, 0);
  }

  for (const id of nodeIds) {
    for (const target of adjacency.get(id) ?? []) {
      if (inDegree.has(target)) {
        inDegree.set(target, (inDegree.get(target) ?? 0) + 1);
      }
    }
  }

  const queue: string[] = [...nodeIds]
    .filter((id) => (inDegree.get(id) ?? 0) === 0)
    .sort();
  const sorted: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) {
      break;
    }
    sorted.push(current);

    for (const neighbor of [...(adjacency.get(current) ?? [])].sort()) {
      const nextDeg = (inDegree.get(neighbor) ?? 0) - 1;
      inDegree.set(neighbor, nextDeg);
      if (nextDeg === 0) {
        queue.push(neighbor);
        queue.sort();
      }
    }
  }

  return {
    sorted,
    hasCycle: sorted.length !== nodeIds.length,
  };
}
