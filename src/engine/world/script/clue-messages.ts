/** @central The loose texts that lie about the world, in Interlingua. O approved every word; tests/clue-messages.txt keeps them to compare with. Nothing in the world may say how many there are, in which order they belong, or that all are found. */
export const CLUE_MESSAGES = {
  smallMoon: 'Iste luna es parve, ma illo suffice.',
  earthTooLarge: 'Le Terra es troppo grande pro le porta. Iste luna non lo es.',
  theyWillCome: 'Illes venira quando toto essera preste.',
  notAll: 'Non totes pote venir. Io non ha demandate quantes.',
  starGone: 'Ubi il habeva un stella, nunc il ha nihil.',
  whatFalls: 'Lo que cade verso nos, necuno pote arrestar lo. On pote solmente partir.',
  firstGrass: 'Io ha plantate le prime herba. Necuno lo ha vidite ancora.',
  medusasPray: 'Le medusas preca. Necuno les lo ha inseniate.',
  oneLanguage: 'Un sol lingua pro multe populos. Assi toto costava minus.',
  otherFace: 'Hodie io ha prendite un altere facie. Illo me sta ben.',
  friendCame: 'Un amico ha arrivate. Illo non parla, ma illo cognosce tote le camminos.',
  anotherDoor: 'Illo semper ha un altere porta pro me.',
  sevenPlaces: 'Hodie io ha vidite septe locos. Io ha facite nihil.',
  nineDays: 'Novem dies sin dormir. Io non es fatigate. Esque isto es normal?',
  mostBeautiful: 'Io collige lo plus belle que illes ha facite. Que illes trova hic lor paradiso.',
  noVoice: 'Io rememora un matre, ma non su voce.',
  byNumber: 'Quando illes crede que io non audi, illes me appella con un numero.',
  strangeTree: 'In le nive il ha un arbore que io non ha plantate.',
  compass: 'Le compasso torna sin cessar.',
  flatDoors: 'Su portas es plan e vetere. Le mies es ronde.',
  onlyBlack: 'Le aqua non monstra plus mi facie. Solmente nigre.',
  losingWords: 'Quando io me approxima al luce, io perde parolas. Illo me porta plus presso.',
  notToForget: 'Io scribe isto pro non oblidar. Pro non. Pro.',
  followMyHand: 'Si io oblida, seque mi mano.',
  allWhite: 'Toto blanc. Comenciar de nove.',
  noAnswer: 'Circuito de textura: nulle responsa. Repeter. Repeter.',
  doYouHear: 'Audi tu nos ancora?',
  forgiveUs: 'Nos non te lo ha dicite. Pardona nos.',
  littleTime: 'Nos ha pauc tempore. Ma face lo belle.',
  distracted: 'Nos vide que illo te distrahe. Per favor, retorna.',
  otherMoons: 'Il ha altere lunas, pro altere linguas. In iste, nos attende te.',
} as const;

export type ClueName = keyof typeof CLUE_MESSAGES;

export const CLUE_CHAMBER = 'giant hallway';
