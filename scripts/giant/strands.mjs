/** @central Finds everything on the giant that hangs loose. Every vertex knows how far it is from the solid body over the surface. Flooding down from the farthest points, each tip grows its own patch until two patches meet; the shorter one ends there, and how far it reached is how long that feather is. What is long enough is a strand, and one longer than `ownAbove` keeps its vertices to itself instead of lending them to the strand it meets. */
export function strandsOf(walked, neighbours, shortest, ownAbove) {
  const order = Array.from(walked.keys()).filter((vertex) => Number.isFinite(walked[vertex]) && walked[vertex] > 0).sort((a, b) => walked[b] - walked[a]);
  const owner = new Int32Array(walked.length).fill(-1);
  const patches = [];
  const rootOf = (patch) => {
    while (patches[patch].into !== undefined) patch = patches[patch].into;
    return patch;
  };
  order.forEach((vertex) => {
    const touching = [...new Set(neighbours[vertex].filter((next) => owner[next] >= 0).map((next) => rootOf(owner[next])))].sort((a, b) => patches[b].top - patches[a].top);
    if (touching.length === 0) {
      owner[vertex] = patches.push({ tip: vertex, top: walked[vertex], members: [vertex] }) - 1;
      return;
    }
    const [keeper, ...ended] = touching;
    ended.forEach((patch) => {
      const { top, members } = patches[patch];
      patches[patch].into = keeper;
      if (top - walked[vertex] >= shortest) patches[patch].strand = { root: walked[vertex], members: [...members] };
      if (top - walked[vertex] < ownAbove) members.forEach((member) => patches[keeper].members.push(member));
    });
    owner[vertex] = keeper;
    patches[keeper].members.push(vertex);
  });
  const whole = patches.filter(({ into, top }) => into === undefined && top >= shortest).map((patch) => ({ tip: patch.tip, root: 0, top: patch.top, members: patch.members }));
  const ended = patches.filter(({ strand }) => strand).map(({ tip, top, strand }) => ({ tip, top, ...strand }));
  return [...whole, ...ended].sort((a, b) => b.top - b.root - (a.top - a.root));
}
