/** @central The thread that moves the cloth of everybody's garments. It is told who wears what and how they stand, and hands over the places of the cloth without copying. */
import { type ClothsAsked, createWornCloths } from '../../engine/world/index.ts';

const thread = globalThis as unknown as { onmessage: (event: MessageEvent<ClothsAsked>) => void; postMessage: (nets: unknown, handed: readonly ArrayBuffer[]) => void };
const movedOn = createWornCloths();
thread.onmessage = ({ data }) => {
  const nets = movedOn(data);
  thread.postMessage(nets, nets.map(({ net }) => net.buffer));
};
