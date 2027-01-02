/** @central Raises buildings beside the running world, in the order they are asked for, so no picture waits for one. The thread starts with the first question. Where a browser refuses it, the page does the work itself in small slices between two pictures. */
import type { Patient } from '../../engine/math/index.ts';
import { type Raise, type RaiseAsk, type RaisedFrom, type RaisedName, raisedPatiently } from '../../engine/mesh/index.ts';
import { createAskedThread } from '../asked-thread.ts';
import raisingThread from './raising-thread.ts?thread';

export function createRaising(signal: AbortSignal, inSlices: <Result>(work: Patient<Result>) => Promise<Result>): Raise {
  const ask = createAskedThread<RaiseAsk>(raisingThread, signal);
  return <Name extends RaisedName>(wanted: RaiseAsk<Name>) => ask<RaisedFrom<Name>>(wanted as RaiseAsk).catch(() => inSlices(raisedPatiently(wanted)));
}
