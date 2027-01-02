/** @central One end of a line on which packets may be lost, late or dropped, as they may over UDP. Every packet has a number and says which one was last heard from the other side, so both know what the other has. A row is sent as its change since the last packet that was confirmed, and whole when none was. So nothing is ever asked for again: what matters is said in each packet until it is confirmed, and an old movement is simply forgotten. `isSettled` tells when the other side surely has the newest state of a row: a row that was changed and changed back before the answer came is not settled, because the other side may still hold what was in between. Both ends run this same code, and it knows nothing of what the rows mean. */
import { createBitReader, createBitWriter } from './bits.ts';
import { readDelta, writeDelta } from './delta.ts';

export const DELTA_LINE = { version: 3, remembers: 64 } as const;

const VERSION_BITS = 8;
const NUMBER_BITS = 32;
const SLOT_BITS = 5;
const AGE_BITS = 6;
const NEVER = 0;

export type Rows = ReadonlyMap<number, Int32Array>;
export const sameRow = (one: Int32Array, other: Int32Array | undefined): boolean => other !== undefined && one.every((value, index) => value === other[index]);

export type LengthOf = (slot: number) => number | undefined;

export interface Heard {
  readonly answers: number;
  readonly rows: Rows;
}

export interface DeltaLine {
  readonly pack: (rows: Rows) => Uint8Array<ArrayBuffer>;
  readonly open: (bytes: Uint8Array) => Heard | undefined;
  readonly confirmed: (slot: number) => Int32Array | undefined;
  readonly isSettled: (slot: number, row: Int32Array, atFirst: Int32Array) => boolean;
  readonly unanswered: () => number;
  readonly lastSent: () => number;
}

interface Known {
  readonly number: number;
  readonly row: Int32Array;
}

interface Said {
  readonly since: number;
  readonly row: Int32Array;
}

function forgetBefore(oldest: number, packets: Map<number, Rows>): void {
  for (const number of packets.keys()) {
    if (number >= oldest) return;
    packets.delete(number);
  }
}

export function createDeltaLine(lengthOf: LengthOf): DeltaLine {
  const sent = new Map<number, Rows>();
  const heard = new Map<number, Rows>();
  const known = new Map<number, Known>();
  const said = new Map<number, Said>();
  let lastSent = NEVER;
  let lastHeard = NEVER;
  let lastAnswered = NEVER;

  const confirm = (answered: number): void => {
    const rows = sent.get(answered);
    if (!rows || answered <= lastAnswered) return;
    lastAnswered = answered;
    rows.forEach((row, slot) => known.set(slot, { number: answered, row }));
    forgetBefore(answered, sent);
  };
  const sinceFor = (slot: number, length: number): Known => {
    const last = known.get(slot);
    return last && lastSent - last.number < DELTA_LINE.remembers ? last : { number: lastSent, row: new Int32Array(length) };
  };

  return {
    pack: (rows) => {
      const writer = createBitWriter();
      lastSent += 1;
      sent.set(lastSent, rows);
      forgetBefore(lastSent - DELTA_LINE.remembers + 1, sent);
      writer.write(DELTA_LINE.version, VERSION_BITS);
      writer.write(lastSent, NUMBER_BITS);
      writer.write(lastHeard, NUMBER_BITS);
      writer.write(rows.size, SLOT_BITS + 1);
      rows.forEach((row, slot) => {
        if (!sameRow(row, said.get(slot)?.row)) said.set(slot, { since: lastSent, row });
        const since = sinceFor(slot, row.length);
        writer.write(slot, SLOT_BITS);
        writer.write(lastSent - since.number, AGE_BITS);
        writeDelta(writer, row, since.row);
      });
      return writer.bytes();
    },
    open: (bytes) => {
      const reader = createBitReader(bytes);
      if (reader.read(VERSION_BITS) !== DELTA_LINE.version) return undefined;
      const number = reader.read(NUMBER_BITS);
      const answers = reader.read(NUMBER_BITS);
      const count = reader.read(SLOT_BITS + 1);
      const rows = new Map<number, Int32Array>();
      if (number <= lastHeard) return reader.isWhole() ? { answers, rows } : undefined;
      for (let read = 0; read < count; read++) {
        const slot = reader.read(SLOT_BITS);
        const age = reader.read(AGE_BITS);
        const length = lengthOf(slot);
        const since = age === 0 ? length !== undefined && new Int32Array(length) : heard.get(number - age)?.get(slot);
        if (!since) return undefined;
        rows.set(slot, readDelta(reader, since));
        if (!reader.isWhole()) return undefined;
      }
      if (!reader.isWhole()) return undefined;
      lastHeard = number;
      heard.set(number, rows);
      forgetBefore(number - DELTA_LINE.remembers + 1, heard);
      confirm(answers);
      return { answers, rows };
    },
    confirmed: (slot) => known.get(slot)?.row,
    isSettled: (slot, row, atFirst) => {
      const last = said.get(slot);
      return last ? sameRow(row, last.row) && (known.get(slot)?.number ?? NEVER) >= last.since : sameRow(row, atFirst);
    },
    unanswered: () => lastSent - lastAnswered,
    lastSent: () => lastSent,
  };
}
