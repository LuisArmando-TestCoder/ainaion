/** @central What is written in the caves, in Interlingua. WALL_MESSAGES go on the walls of WRITTEN_CHAMBER, met in about this order on the way in. TOWER_PHRASES are words of the floating book, taken as they stand in book-text.ts, and go up the walls of its cave from the lowest ring to the highest. */
export const WRITTEN_CHAMBER = 'painted nave';

export const WALL_MESSAGES: readonly string[] = [
  'Nos te attende inter le stellas',
  'Retorna a nos',
  'Le gentilessa ha rumpite plus cordes que le violentia',
  'Expansion sustenibile',
  'Homeodynamica',
];

export const TOWER_PHRASES: readonly (readonly string[])[] = [
  ['toto jam existe', 'le energia ni se crea ni se destrue', 'Lassar esser', 'le narrativa nasce del tempore', 'extende le mano verso le infinito'],
  ['le chaos del toto possibile', 'nunquam il ha quietude absolute', 'que le balancia de un non rumpe le balancia de un altere', 'il es necessari imaginar Sisypho felice'],
  ['le existentia es continue', 'cata numero es exacte, ma le unda non es in alicun de illos', 'Permitter que le cambio cambia', 'esseres que evolve como le crystallos'],
  ['Cessar de esser pro devenir presentia', 'existe infinite universos in le infinite directiones', 'nasce le gravitate e le materia', 'al balancia on arriva sol'],
  ['oscillar insimul sin disfacer se', 'le toto existe al mesme tempore', 'illo debe esser oscillation'],
  ['toto essera hybride', 'nos es homeodynamic', 'nos semper lo ha essite'],
];
