/** @central The pieces an airship is built from, as shapes and nothing else. Everybody reads the same list: the mesh draws it, and `solidOf` turns it into the parts the feet, the head and the camera meet, so whatever can be seen and is hard cannot be walked through. A `soft` piece is only seen, an `unseen` one only stops whoever comes, where something soft stands in its place, and a rail `stops` a body higher than its lowest stone and as far out as its widest, `stopsWide`. `seen` tells from how far a piece is worth drawing. Whatever is repeated is a `block`: a few pieces worked on once as one thing, laid by its place, drawn by the graphics card in one go for all its copies and more plainly the farther off it stands. */
import { type Flat, type Part, prism, rectangle, roundPlan } from '../bridges/index.ts';
import { type Ring, roundness } from '../parts/index.ts';
import type { AirshipFinish } from './airship-finishes.ts';

export type AirshipSeen = 'whole' | 'detail' | 'fine';
export type Place = readonly [x: number, y: number, z: number];

interface Made {
  readonly at: Place;
  readonly finish: AirshipFinish;
  readonly seen: AirshipSeen;
  readonly isSoft?: boolean;
  readonly isUnseen?: boolean;
}

export interface BoxPiece extends Made {
  readonly form: 'box';
  readonly half: readonly [ahead: number, aside: number];
  readonly tall: number;
  readonly stops?: number;
}

export interface TurnedPiece extends Made {
  readonly form: 'turned';
  readonly profile: readonly Ring[];
}

export interface ArchPiece extends Made {
  readonly form: 'arch';
  readonly runs: 'ahead' | 'aside';
  readonly opens: number;
  readonly spring: number;
  readonly crown: number;
  readonly wide: number;
  readonly tall: number;
  readonly thick: number;
  readonly rim: AirshipFinish;
}

export interface FlightPiece extends Made {
  readonly form: 'flight';
  readonly half: number;
  readonly rise: number;
  readonly steep: number;
}

export interface WedgePiece extends Made {
  readonly form: 'wedge';
  readonly long: number;
  readonly wide: readonly [near: number, far: number];
  readonly falls: number;
  readonly thick: number;
}

export interface VaultPiece extends Made {
  readonly form: 'vault';
  readonly half: readonly [ahead: number, aside: number];
  readonly rise: number;
  readonly isCrossed: boolean;
}

export interface DomePiece extends Made {
  readonly form: 'dome';
  readonly radius: number;
  readonly rise: number;
  readonly columns: number;
  readonly thick: number;
}

export interface BlossomPiece extends Made {
  readonly form: 'blossoms';
  readonly half: Place;
  readonly many: number;
  readonly size: number;
}

export interface GarlandPiece extends Made {
  readonly form: 'garland';
  readonly radius: number;
  readonly tall: number;
  readonly turns: number;
  readonly many: number;
  readonly size: number;
}

export interface AngelPiece extends Made {
  readonly form: 'angel';
  readonly tall: number;
  readonly faces: 1 | -1;
}

export interface SheetPiece extends Made {
  readonly form: 'sheet';
  readonly runs: 'ahead' | 'aside';
  readonly wide: number;
  readonly tall: number;
  readonly leans: number;
}

export interface StrutPiece extends Made {
  readonly form: 'strut';
  readonly to: Place;
  readonly thick: number;
}

export interface ShaftPiece extends Made {
  readonly form: 'shaft';
  readonly wide: number;
  readonly tall: number;
  readonly lies: boolean;
}

export interface HoopPiece extends Made {
  readonly form: 'hoop';
  readonly radius: number;
  readonly deep: number;
  readonly thick: number;
  readonly leans: number;
}

export interface BillowPiece extends Made {
  readonly form: 'billow';
  readonly half: Place;
}

export interface RunPiece extends Made {
  readonly form: 'run';
  readonly runs: 'ahead' | 'aside';
  readonly half: number;
  readonly outline: readonly Ring[];
  readonly stops?: number;
  readonly stopsWide?: number;
}

export interface BlockPiece extends Made {
  readonly form: 'block';
  readonly name: string;
  readonly pieces: readonly Piece[];
}

export type Piece = RunPiece | BlockPiece | BoxPiece | TurnedPiece | ArchPiece | FlightPiece | WedgePiece | VaultPiece | DomePiece | BlossomPiece | GarlandPiece | AngelPiece | SheetPiece | StrutPiece | ShaftPiece | HoopPiece | BillowPiece;

const STONE = { stone: 'dressed', seen: 'whole' } as const;
const SMOOTH_ROUND = { misses: 0.02, most: 16 } as const;

export function blockOf(what: string, at: Place, pieces: readonly Piece[]): BlockPiece {
  const { finish, seen } = pieces[0]!;
  return { form: 'block', name: `${what} ${JSON.stringify(pieces)}`, at, pieces, finish, seen };
}

export const movedBy = (piece: Piece, [x, y, z]: Place): Piece => ({ ...piece, at: [piece.at[0] + x, piece.at[1] + y, piece.at[2] + z] });

const block = ([x, y, z]: Place, half: readonly [number, number], tall: number): Part => prism({ at: [x, y, z], plan: rectangle(...half), tall, ...STONE });

const roundSides = (radius: number): number => Math.min(roundness(radius, SMOOTH_ROUND.misses), SMOOTH_ROUND.most);

function turnedPart({ at: [x, y, z], profile }: TurnedPiece): Part {
  const heights = profile.map(([, height]) => height);
  const [low, high] = [Math.min(...heights), Math.max(...heights)];
  const widest = Math.max(...profile.map(([radius]) => radius));
  return prism({ at: [x, y + low, z], plan: roundPlan(widest, roundSides(widest)), tall: high - low, ...STONE });
}

function archParts({ at: [x, y, z], runs, opens, spring, crown, wide, tall, thick }: ArchPiece): readonly Part[] {
  const top = y + tall;
  const jamb = (wide - opens) / 2;
  const jambs = jamb < 0.05 ? [] : [-1, 1].map((side) => {
    const along = side * (opens + jamb);
    return runs === 'ahead' ? block([x + along, y, z], [jamb, thick], spring) : block([x, y, z + along], [thick, jamb], spring);
  });
  return [...jambs, { shape: 'arch', at: [x, y + spring, z], runs, opens, crown, wide, half: thick, topAt: () => top, voussoirs: 0, ...STONE }];
}

function wedgePart({ at: [x, y, z], long, wide: [near, far], falls, thick }: WedgePiece): Part {
  const half = long / 2;
  const plan: readonly Flat[] = [[half, near], [-half, far], [-half, -far], [half, -near]];
  return prism({ at: [x - half, y - thick - falls * half, z], plan, tall: thick, slope: falls, ...STONE });
}

function domeParts({ at: [x, y, z], radius, columns, thick }: DomePiece): readonly Part[] {
  return Array.from({ length: columns }, (_, index): Part => {
    const angle = (index / columns) * 2 * Math.PI;
    return prism({ at: [x + Math.cos(angle) * radius, y - thick * 20, z + Math.sin(angle) * radius], plan: roundPlan(thick, roundSides(thick)), tall: thick * 20, ...STONE });
  });
}

function runParts({ at, runs, half, outline, stops, stopsWide }: RunPiece): readonly Part[] {
  const wide = Math.max(stopsWide ?? 0, ...outline.map(([across]) => across));
  return [block(at, runs === 'ahead' ? [half, wide] : [wide, half], stops ?? outline.at(-1)![1])];
}

export function solidOf(piece: Piece): readonly Part[] {
  if (piece.isSoft) return [];
  switch (piece.form) {
    case 'block': return piece.pieces.flatMap((each) => solidOf(movedBy(each, piece.at)));
    case 'run': return runParts(piece);
    case 'box': return [block(piece.at, piece.half, piece.stops ?? piece.tall)];
    case 'turned': return [turnedPart(piece)];
    case 'arch': return archParts(piece);
    case 'flight': return [prism({ at: [piece.at[0] + piece.rise / piece.steep / 2, piece.at[1] + piece.rise / 2 - 3, piece.at[2]], plan: rectangle(piece.rise / piece.steep / 2, piece.half), tall: 3, slope: piece.steep, ...STONE })];
    case 'wedge': return [wedgePart(piece)];
    case 'dome': return domeParts(piece);
    case 'angel': return [block(piece.at, [piece.tall * 0.12, piece.tall * 0.12], piece.tall)];
    default: return [];
  }
}
