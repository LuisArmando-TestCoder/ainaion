/** @central Keeps test runs from piling up on a person's own machine. A Mac draws with its real graphics card, the same one the person plays on, so there only one run may hold it at a time, and none starts while the machine is already busy. Everywhere else runs draw in software and may share. */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, tmpdir } from 'node:os';
import { join } from 'node:path';

export const SHARED_MACHINE = { busyShareOfCores: 0.5, lock: 'ainaion-test-run.pid' };

export function refusal({ platform, load, cores, holder }) {
  if (platform !== 'darwin') return undefined;
  if (holder !== undefined) return `another test run (process ${holder}) is using this Mac's graphics card; wait for it to end`;
  if (load > cores * SHARED_MACHINE.busyShareOfCores) return `this Mac is busy (load ${load.toFixed(1)} on ${cores} cores); someone may be playing, so try again when it is quiet`;
  return undefined;
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function holderOf(lock) {
  if (!existsSync(lock)) return undefined;
  const pid = Number(readFileSync(lock, 'utf8'));
  return pid !== process.pid && isAlive(pid) ? pid : undefined;
}

export function takeTurn() {
  const lock = join(tmpdir(), SHARED_MACHINE.lock);
  const refused = refusal({ platform: process.platform, load: loadavg()[0], cores: cpus().length, holder: holderOf(lock) });
  if (refused) throw new Error(`Not starting: ${refused}`);
  if (process.platform !== 'darwin') return;
  writeFileSync(lock, String(process.pid));
  process.on('exit', () => holderOf(lock) === undefined && rmSync(lock, { force: true }));
}
