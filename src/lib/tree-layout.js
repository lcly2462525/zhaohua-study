export function treeLayout(graph, rootId, expanded) {
  const nodes = [],
    edges = [];
  let nextRow = 0;
  function visit(id, depth) {
    const node = graph.get(id);
    const entry = { node, depth, row: 0 };
    nodes.push(entry);
    const children = expanded.has(id) ? node.children : [];
    const laidOut = children.map((child) => visit(child, depth + 1));
    if (laidOut.length) {
      entry.row = (laidOut[0].row + laidOut.at(-1).row) / 2;
      for (const child of laidOut) edges.push([entry, child]);
    } else entry.row = nextRow++;
    return entry;
  }
  visit(rootId, 0);
  return { nodes, edges };
}
