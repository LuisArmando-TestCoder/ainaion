/** @central Shows the molecule on the bench: fits it to its place on the page, turns it, and hands it to the GPU. */
import { createGpuContext, createMoleculePass, MOLECULE_PICTURE, type MoleculePass } from '../../engine/gpu/index.ts';
import { elementOf, leansOn, type Place } from '../../engine/matter/index.ts';
import type { Bench } from './bench.ts';
import { linear, paintOf } from './paint.ts';

export const MOLECULE_VIEW = { closest: 0.42, turnPerSecond: 0.32, dragTurn: 0.008, zoom: 3.1, mostPixels: 1.15e6, easing: 6, rodRadius: 0.13, rodGap: 0.2 } as const;

export interface MoleculeView {
  readonly draw: (seconds: number) => void;
  readonly release: () => void;
}

type Turned = [number, number, number];

export async function createMoleculeView(canvas: HTMLCanvasElement, backdrop: HTMLImageElement, bench: Bench, isCalm: () => boolean, signal: AbortSignal): Promise<MoleculeView> {
  const [gpu] = await Promise.all([createGpuContext(canvas, 'premultiplied'), backdrop.decode()]);
  const pass: MoleculePass = createMoleculePass(gpu, backdrop);
  let yaw = 0.4;
  let pitch = 0.3;
  let scale = 0.4;
  let clock = 0;
  let isHeld = false;
  canvas.addEventListener('pointerdown', (event) => {
    isHeld = true;
    canvas.setPointerCapture(event.pointerId);
  }, { signal });
  canvas.addEventListener('pointermove', (event) => {
    if (!isHeld) return;
    yaw += event.movementX * MOLECULE_VIEW.dragTurn;
    pitch = Math.max(-1.4, Math.min(1.4, pitch + event.movementY * MOLECULE_VIEW.dragTurn));
  }, { signal });
  for (const kind of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(kind, () => (isHeld = false), { signal });

  const turned = (place: Place): Turned => {
    const x = place[0] * Math.cos(yaw) + place[2] * Math.sin(yaw);
    const z = place[2] * Math.cos(yaw) - place[0] * Math.sin(yaw);
    return [x * scale, (place[1] * Math.cos(pitch) - z * Math.sin(pitch)) * scale, (place[1] * Math.sin(pitch) + z * Math.cos(pitch)) * scale];
  };
  const radiusOf = (symbol: string): number => 0.24 + elementOf(symbol).radii[0]! * 0.3;

  return {
    release: () => {
      pass.release();
      gpu.device.destroy();
    },
    draw: (seconds) => {
      clock += seconds;
      if (!isHeld && !isCalm()) yaw += seconds * MOLECULE_VIEW.turnPerSecond;
      const { clientWidth: wide, clientHeight: tall } = canvas;
      if (!wide || !tall) return;
      const { molecule, places } = bench.picture();
      const reach = Math.max(0.1, ...places.map((place, atom) => Math.sqrt(place[0] ** 2 + place[1] ** 2 + place[2] ** 2) + radiusOf(molecule.atoms[atom]!)));
      scale += (Math.min(MOLECULE_VIEW.closest, MOLECULE_PICTURE.reach / reach) - scale) * (1 - Math.exp(-MOLECULE_VIEW.easing * seconds));
      const leans = leansOn(molecule);
      const at = places.map(turned);
      const paints = molecule.atoms.map((symbol) => linear(paintOf(symbol)));
      const rods = molecule.bonds.flatMap(([from, to, pairs]) => {
        const [a, b] = [at[from]!, at[to]!];
        const flat = Math.hypot(b[1] - a[1], b[0] - a[0]) || 1;
        const side = [-(b[1] - a[1]) / flat, (b[0] - a[0]) / flat] as const;
        const count = Math.min(3, pairs);
        return Array.from({ length: count }, (_, index) => {
          const shift = (index - (count - 1) / 2) * MOLECULE_VIEW.rodGap * scale;
          const moved = (place: Turned): Turned => [place[0] + side[0] * shift, place[1] + side[1] * shift, place[2]];
          return { from: moved(a), to: moved(b), radius: (MOLECULE_VIEW.rodRadius * scale) / Math.sqrt(count), paintFrom: paints[from]!, paintTo: paints[to]! };
        });
      });
      const shrink = Math.sqrt(Math.min(1, MOLECULE_VIEW.mostPixels / (wide * tall * devicePixelRatio ** 2))) * devicePixelRatio;
      const [own, room] = [canvas.getBoundingClientRect(), backdrop.getBoundingClientRect()];
      const cover = Math.max(room.width / backdrop.naturalWidth, room.height / backdrop.naturalHeight);
      const [seenWide, seenTall] = [backdrop.naturalWidth * cover, backdrop.naturalHeight * cover];
      pass.draw(
        {
          atoms: at.map((place, atom) => ({ place, radius: radiusOf(molecule.atoms[atom]!) * scale, paint: paints[atom]!, lean: Math.max(-1, Math.min(1, leans[atom]!)) })),
          rods,
          seconds: clock,
          zoom: MOLECULE_VIEW.zoom * Math.min(1, wide / tall),
          backdrop: { corner: [(own.left - room.left + (seenWide - room.width) / 2) / seenWide, (own.top - room.top + (seenTall - room.height) / 2) / seenTall], size: [own.width / seenWide, own.height / seenTall] },
        },
        Math.max(1, Math.round(wide * shrink)),
        Math.max(1, Math.round(tall * shrink)),
      );
    },
  };
}
