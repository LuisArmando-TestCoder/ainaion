/** @central The names of everything the laboratory says with a picture. scripts/lines/laboratory.ts draws one turning mesh for each of them; a name without a picture, or a picture without a name, does not compile. */
import type { Trait } from '../../engine/matter/index.ts';

type PageSign = 'molecule' | 'atoms' | 'pairs' | 'shelf' | 'method';
type DeedSign = 'make' | 'rearrange' | 'empty' | 'close' | 'add' | 'break' | 'apart' | 'pour' | 'whole' | 'free' | 'scoop' | 'heat' | 'hold';
type RockSign = 'stone' | 'ice' | 'iron' | 'rock-1' | 'rock-10' | 'rock-100' | 'rock-1000';
type FoundSign = 'holds' | 'bend' | 'lean' | 'weighs' | 'oneWeighs' | 'burning' | 'melts' | 'boils' | 'ignites' | 'warming' | 'falls' | 'ash';
type AtomSign = 'outer' | 'share' | 'pull' | 'radius' | 'length';
type MethodSign = 'computed' | 'named' | 'approximated' | 'measured';

export type SignName = PageSign | DeedSign | RockSign | FoundSign | AtomSign | MethodSign | Trait;
