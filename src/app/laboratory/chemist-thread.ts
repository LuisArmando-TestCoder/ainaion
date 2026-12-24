/** @central The thread the chemist works in. It passes on what it hears and what it answers, and nothing else. */
import { type Ask, createChemist } from './chemist.ts';

const chemist = createChemist();
const thread = globalThis as unknown as { onmessage: (event: MessageEvent<Ask>) => void; postMessage: (answer: unknown) => void };
thread.onmessage = ({ data }) => thread.postMessage(chemist.hear(data));
