/** @central Which parts of the world are kept between visits, and the order in which they are put back: the land first, then the being on it, then what carries the being. The little giant waits in the caves, so it comes back once they are open. */
import type { Vec3 } from '../../engine/math/index.ts';
import type { Boating, Giants, LittleGiant, Simulation, Timbers } from '../../engine/physics/index.ts';
import { CHAPTER_SIGNS, type DugVolume, type PlanetTurn } from '../../engine/world/index.ts';
import type { Input } from '../input.ts';
import type { MenuPanel, Switch } from '../menu-panel.ts';
import type { WornBody } from '../worn-body.ts';
import type { Sanctuaries } from '../sanctuaries.ts';
import type { ShipAdventure } from '../ship-adventure.ts';
import type { TelescopePlay } from '../telescope-play.ts';
import type { Ways } from '../ways.ts';
import type { Life } from './life.ts';

export interface LifeParts {
  readonly simulation: Pick<Simulation, 'walker' | 'seconds' | 'gliding' | 'book' | 'monster' | 'resumeMonster'>;
  readonly planetTurn: Pick<PlanetTurn, 'sunSeconds'>;
  readonly giants: Pick<Giants, 'skip' | 'each'>;
  readonly littleGiant: Pick<LittleGiant, 'befriend' | 'call' | 'goHome' | 'isFriend' | 'isHome'>;
  readonly parent: { readonly get: () => number | null; readonly set: (parent: number) => void };
  readonly sanctuaries: Pick<Sanctuaries, 'record' | 'resume'>;
  readonly boating: Pick<Boating, 'record' | 'resume'>;
  readonly timbers: Pick<Timbers, 'record' | 'resume'>;
  readonly dug: Pick<DugVolume, 'record' | 'resume'>;
  readonly adventure: Pick<ShipAdventure, 'record' | 'resume'>;
  readonly input: Pick<Input, 'looks' | 'lookTo' | 'setZoom'>;
  readonly menu: Pick<MenuPanel, 'press' | 'pressed' | 'wear' | 'put'>;
  readonly wornBody: Pick<WornBody, 'name' | 'outfit'>;
  readonly ways: Pick<Ways, 'record' | 'resume'>;
  readonly telescope: Pick<TelescopePlay, 'record' | 'resume' | 'looksOfBeing'> | undefined;
  readonly heading: () => Vec3;
  readonly stand: (at: Vec3, forward: Vec3, heading: Vec3) => void;
}

export interface LifeRecorder {
  readonly record: () => Life;
  readonly resume: (life: Life) => void;
  readonly resumeLittleGiant: (life: Life) => void;
}

export function createLifeRecorder(parts: LifeParts): LifeRecorder {
  const { simulation, planetTurn, giants, littleGiant, parent, sanctuaries, boating, timbers, dug, adventure, input, menu, ways, telescope, wornBody } = parts;
  const hasBook = (): boolean => simulation.book.hasBook() && simulation.book.stage() !== 'taking';
  const hasGlider = (): boolean => !['none', 'waiting', 'taking'].includes(simulation.gliding.stage());
  const resumeBook = ({ belongings, pages = [] }: Life): void => {
    const sheet = belongings?.bookSheet ?? null;
    const gathered = CHAPTER_SIGNS.filter((chapter) => pages.includes(chapter));
    simulation.book.give({ isBound: sheet !== null, sheet: sheet ?? 0, chapters: gathered });
  };
  return {
    record: () => {
      const { position: at, forward } = simulation.walker();
      const seconds = simulation.seconds();
      const monster = simulation.monster();
      const ship = adventure.record();
      const lens = telescope?.record();
      return {
        being: { at, forward, heading: parts.heading(), ...(telescope?.looksOfBeing() ?? input.looks()), seconds, sunSeconds: planetTurn.sunSeconds(seconds) },
        belongings: { hasGlider: hasGlider(), bookSheet: hasBook() ? simulation.book.sheet() : null },
        pages: simulation.book.chapters(),
        giants: { travelled: giants.each[0]!.travelled(), little: littleGiant.isHome() ? 'home' : littleGiant.isFriend() ? 'friend' : 'elsewhere', parent: parent.get() },
        sanctuaries: sanctuaries.record(),
        boats: boating.record(),
        boards: timbers.record(),
        dug: dug.record(),
        ...(ship && { ship }),
        ...(lens && { lens }),
        body: wornBody.name(),
        garments: [...wornBody.outfit()],
        wendigo: monster.becomes ?? monster.form,
        switches: menu.pressed(),
        visits: ways.record(),
      };
    },
    resume: (life) => {
      const { at, forward, heading, orbit, pitch, zoom } = life.being;
      if (life.visits) ways.resume(life.visits);
      if (life.sanctuaries) sanctuaries.resume(life.sanctuaries);
      if (life.boards) timbers.resume(life.boards);
      if (life.dug) dug.resume(life.dug, at);
      if (life.giants) giants.skip(life.giants.travelled - giants.each[0]!.travelled());
      if (life.belongings?.hasGlider) simulation.gliding.give();
      resumeBook(life);
      if (life.body) menu.wear(life.body);
      life.garments?.forEach((garment) => menu.put(garment, true));
      if (life.wendigo) simulation.resumeMonster(life.wendigo);
      if (life.switches) Object.entries(life.switches).forEach(([name, isOn]) => menu.press(name as Switch, isOn));
      parts.stand(at, forward, heading);
      input.lookTo(orbit, -pitch);
      input.setZoom(zoom);
      if (life.boats) boating.resume(life.boats);
      if (life.ship) adventure.resume(life.ship);
      if (life.lens) telescope?.resume(life.lens);
    },
    resumeLittleGiant: ({ giants: kept }) => {
      if (!kept || kept.little === 'elsewhere') return;
      littleGiant.befriend();
      if (kept.little === 'friend') littleGiant.call();
      if (kept.little !== 'home' || kept.parent === null || !(kept.parent in giants.each)) return;
      littleGiant.goHome();
      parent.set(kept.parent);
    },
  };
}
