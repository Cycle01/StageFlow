import { createPackValidator, meshStateOptionsFromPack } from '../src/bridge/app.ts';
import { createIdentity } from '../src/identity.ts';
import { MeshNode, type MeshNodeOptions } from '../src/node.ts';
import { loadFixturePack } from '../src/node/pack.ts';
import { MemoryNetwork } from '../src/transports/memory.ts';

export const pack = loadFixturePack();

/** Festival evening, fixed so tests do not depend on the machine clock. */
export const START = Date.parse('2027-07-10T21:00:00Z');

export function fakeClock(start = START): { now: () => number; advance: (ms: number) => void } {
  let t = start;
  return { now: () => t, advance: (ms) => void (t += ms) };
}

export async function makeNode(
  net: MemoryNetwork,
  address: string,
  extra: Partial<MeshNodeOptions> = {},
): Promise<MeshNode> {
  const { identity } = await createIdentity();
  const node = new MeshNode({
    identity,
    transport: net.transport(address),
    state: meshStateOptionsFromPack(pack),
    validate: createPackValidator(pack),
    ...extra,
  });
  await node.start();
  return node;
}

/** Builds n nodes connected in a line: n0 - n1 - n2 - ... */
export async function line(net: MemoryNetwork, n: number, extra: Partial<MeshNodeOptions> = {}): Promise<MeshNode[]> {
  const nodes: MeshNode[] = [];
  for (let i = 0; i < n; i++) nodes.push(await makeNode(net, `n${i}`, extra));
  for (let i = 0; i + 1 < n; i++) net.connect(`n${i}`, `n${i + 1}`);
  await net.settle();
  return nodes;
}
