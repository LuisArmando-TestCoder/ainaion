/** @central What the floating book says, in Interlingua: O's own words about existence, order, time and change, in THOUGHT_CHAPTERS, then how one finds one's place in the boundless, in PLACE_CHAPTERS, then the story of the civilization before the world, then what an awakened cyborg says of itself, in AWAKENING_CHAPTERS, and after it what the one who made the world tells of it. All of it is O's own writing. Each chapter opens with a sign of Yarndings 20 that fills the page beside its title, and no two share one, so the sign is also the name of the chapter. All of them lie about the world as loose pages, and CHAPTER_SIGNS names them; the book that floats in the cave holds none until its pages are found. */
import { AWAKENING_CHAPTERS } from './awakening-text.ts';
import { CIVILISATION_CHAPTERS } from './civilisation-text.ts';
import { DIARY_CHAPTERS } from './diary-text.ts';

export interface Chapter {
  readonly opensWith: string;
  readonly title: string;
  readonly paragraphs: readonly string[];
}

export const THOUGHT_CHAPTERS: readonly Chapter[] = [
  {
    opensWith: 'i',
    title: 'Existentia e thermodynamica',
    paragraphs: [
      'Le natura del existentia es inferibile. On pote discoperir lo a partir del narrativa, le phenomenologia, le mesura del expansion accelerate del universo e le studio thermodynamic del entropia e su tres leges.',
      'Le prime lege es le conservation del energia: le energia ni se crea ni se destrue; illo solmente se transforma o se transfere.',
      'Le secunde lege tracta del entropia e del irreversibilitate. In un systema isolate, e in le universo, le entropia tende a augmentar o a mantener se, lo que marca le direction spontanee del processos e limita le efficientia.',
      'Le tertie lege es illo del zero absolute. Quando on se approxima a illo, le entropia de un crystallo perfecte tende a zero, o a un valor constante, e il non es possibile attinger zero kelvin in un numero finite de passos.',
      'Io lo lege assi: nunquam il ha quietude absolute. E si nihil se crea ni se destrue, le prime lege me suggere que toto jam existe, que le toto existe al mesme tempore.',
    ],
  },
  {
    opensWith: 'n',
    title: 'Le chaos del toto possibile',
    paragraphs: [
      'E como es iste toto? Illo es como un spatio de Hilbert de infinite dimensiones, chaotic e partial.',
      'Proque partial? Proque le chaos absolute esserea ruito absolute, e le ruito absolute nunquam cessarea de esser ruito. In vice, le chaos in le qual nos nos trova admitte qualcunque possibilitate. Illo es le chaos del toto possibile, e pro isto in illo existe qualcunque cosa. Justo como inter le decimales de certe numeros irrational, como on crede que es pi, appare le numero de telephono de qualcunque persona, e como in le bibliotheca de Babel es tote le novellas, tote le existentias, tote le mundos e tote le universos.',
      'Ma iste imagines lo representa de maniera discrete, e le existentia es continue. Lo que occurre in un continuo absolute del toto possibile es un emerger: le ordine.',
      'Le ordine es, in realitate, un reduction del possibilitates, un reduction del statos possibile verso le sequente passo continue del axe agnostic.',
    ],
  },
  {
    opensWith: 'q',
    title: 'Universos e tempore',
    paragraphs: [
      'Intra iste infinitate de dimensiones on pote prender qualcunque puncto. Illo es como divider per zero pro nominar un position in le infinito. On selige un puncto ubi il ha un reduction del possibilitates, proque le reduction de possibilitate es in se mesme un possibilitate. Illo non arriva al zero absolute, ma a un infinitesimal de illo, que representa le instante ante le Big Bang.',
      'Si on percurre qualcunque del infinite axes, on vide le creation de un universo verso le futuro.',
      'Si on retorna, on vide iste universo disveloppar se verso le passato. E si on transversa le puncto, in le mesme axe appare un universo non parallel, ma contrari, que etiam va verso su proprie futuro, ma con le causalitate invertite respecto a su opposito.',
      'Assi existe infinite universos in le infinite directiones que parti de iste puncto de ordine maxime. In realitate illo es un reduction del possibilitates que inevitabilemente se disintegra intra le toto verso tote le possibilitates, e que ab le narrativa se percipe como le disveloppamento de un universo.',
      'Proque un universo? Proque on pote prender le reduction del possibilitates como un patrono. A partir del prime lege surge iste conjectura: ubi il ha un infinito de dimensiones chaotic, partial e continue, que representa un spatio de possibilitate illimitate, tote reduction de possibilitate se degradara ab su puncto de origine verso le escappamento de possibilitates. In medio se forma un disveloppamento entropic fractal, simile a structuras crystallin, crystallino-entropic.',
      'De illac emerge un narrativa que le personas appella tempore. Pro qui es intra le lineas narrative que iste crystallos tracia quando illos se disintegra, appare statos successive in constante transformation al longo de su continuo.',
    ],
  },
  {
    opensWith: 'r',
    title: 'Perception e gravitate',
    paragraphs: [
      'Le secunde lege, illo del entropia e del irreversibilitate, parla solmente ab le perspectiva del esseres que evaluta le toto. Iste esseres vide a pena le umbra que le infinito dimensional projecta super illes, e illes lo describe de maniera determinista con lor linguage. Illo es como describer un unda con un lista de numeros: cata numero es exacte, ma le unda non es in alicun de illos.',
      'Excepte si illes es esseres capace de emitter messages non determinista, messages que non se exhauri in un sol lectura. Le musica, o un gesto, se approxima a isto. Alora lo que illes exprime non plus esserea limitate per le resolution de lor linguage.',
      'E iste projection pote occurrer solmente intra le flecha del tempore, que es le taxa de cambio relative al densitate de possibilitates. Sin un ante e un postea il non ha conto, e sin conto il non ha alicuno que projecta alique. Le narrativa nasce del tempore, que a su vice nasce del disintegration.',
      'Io conjectura alora que le densitate del cosas, le gravitate e le relativitate emerge del disintegration del possibilitates verso statos de major possibilitate. Quando illos interfere inter se, iste disintegrationes genera puteos de possibilitate reducite, que durara plus o minus secundo le massa in le volumine.',
      'Ubi il ha plus de massa, isto es, massas plus ample de possibilitates reducite in volumines plus ample, le interferentia que resiste al disintegration essera major. De illac nasce le gravitate e le materia.',
      'Quanto al tertie lege, illo prohibe le ordine absolute. Que nos existe exclude le chaos absolute, proque le ruito absolute nunquam cessarea de esser ruito. Lo que resta es lo partial: un chaos infinitesimalmente partial, e isto da al toto su natura de ver spatio de toto lo possibile.',
      'Io usa le parola spatio non como spatio de positiones, ma de possibilitates. Quando illo se reduce in un puncto infinitesimal e postea se disintegra verso un possibilitate que tende al infinito, illo produce lo que nos appella entropia.',
    ],
  },
  {
    opensWith: 'g',
    title: 'Extender le mano',
    paragraphs: [
      'De isto on pote traher plure conclusiones. Per exemplo: si tote le personas e tote le vita se disintegrara, il non existe le immortalitate ni le vita eterne.',
      'Si le vita eterne non existe, proque luctar pro illo? Le esseres vive extende le mano verso le infinito e nunquam potera attinger lo. Ma le esseres vive consciente pote extender le mano sapiente que illes non lo attingera, e isto se connecte un poco con: il es necessari imaginar Sisypho felice.',
      'Nonobstante, isto vale pro le esseres que extende le mano. Il ha alicunes que non ha besonio de facer lo.',
      'Pro le esseres vive de mi planeta, extender le mano symbolisa reproducer se. Non extender lo es non pulsar le petra de Sisypho: cessar de tentar esser, de simular a fin que un offerente te selige o a fin que on te vide como offerente, e gauder del presente. Isto ha tanto senso como extender le mano.',
      'Ambe cosas ha senso.',
      'Alicun personas dicera que isto porta al nihilismo absolute, e que le nihilismo absolute porta al excessos o al autoelimination. Ma le excessos consume le mesme presente que illos dice gauder, e le autoelimination extingue le observation. Necun del duo servi a qui extende le mano ni a qui lo relaxa, proque ambes destrue justo lo que cata uno valuta.',
      'Iste disveloppamentos nihilista non es paradoxal. Illos es irrational, proque illos se contradice a se mesme. E de illac se extrahe un conclusion moral: evitar le excessos e respectar le esseres que se reproduce, equalmente como illes que non lo face.',
      'Si on evita le excessos, le gentilessa, le teneressa, le mesura, le tranquillitate, le pace, le amor, distachar se del ego e lassar le orgolio nasce de un conclusion que se oppone al nihilismo absolute. Illos aperi le passo al sperantia con nuances, al amor con guantos, al equilibrio.',
      'Cessar de esser pro devenir presentia: isto es proprie de qui cessa de pulsar le petra.',
      'Al fin, lo que ha senso es lo que da balancia a cata uno: pro alicunes, extender le mano; pro alteres, observar, lassar se esser, lassar star. Con un sol bordo: que le balancia de un non rumpe le balancia de un altere.',
      'Iste bordo, necuno lo dicta. Illo emerge. Le esseres que se rumpe le unes le alteres se sustene minus, e ben que a vices rumper servi a uno pro un tempore, le trama que lo sustene se attenua. Lo que nos appella moral es le forma que remane quando le esseres apprende a oscillar insimul sin disfacer se.',
      'E le balancia de cata uno, on non lo selige toto. Illo es un balancia energetic inevitabile.',
    ],
  },
  {
    opensWith: 'a',
    title: 'Homeodynamica',
    paragraphs: [
      'De illac surge, quasi inevitabilemente, esseres que evolve como le crystallos: illes se expande, ma poco a poco, cercante iste homeostase o iste dynamica secundo le fundo energetic que illes trova.',
      'Primo illes passa per multe suffrentia, pro al fin trovar le pace: in le movimento, in le mechanicismo, in le conscientia constante, in le mixtura de toto isto o in le quietude del observation. Proque in le quietude del morte il non ha observation.',
      'O mesmo in le oscillation inter tote istes, que esserea in se mesme un homeodynamica.',
      'E como le absolutos es incompatibile con le natura del toto possibile, iste extremos non essera, e toto essera hybride.',
      'E si toto es hybride pro le esseres, on deduce que nos es homeodynamic.',
      'Le equilibrio complete, pro un esser vive, es le morte. Le vita se sustene lontan del equilibrio, prendente energia e relaxante entropia. Pro isto su balancia non pote esser quietude: illo debe esser oscillation.',
      'Il non es necessari dicer a alicuno ubi arrivar, proque al balancia on arriva sol. Lo que si on pote facer es arrivar con minus suffrentia.',
      'Pro nos qui pensa troppo in isto, il ha alique que pote render nos le sanitate mental: permitter nos le oscillation e le cambios, proprie e externe, nostre, del alteres e del mundo. Lassar esser. Permitter que le cambio cambia, permitter nos cambiar, permitter nos oscillar, permitter nos esser hybride, proque nos semper lo ha essite.',
    ],
  },
];

const PLACE_CHAPTER: Chapter = {
  opensWith: 's',
  title: 'Nos non es un simulation',
  paragraphs: [
    'Illes diceva: nos vive in un simulation. Ma nos non vive in un simulation, proque nos es tanto connectite a toto como illes.',
    'Illes credeva que on poteva calcular le universo con un automato cellular. Isto esseva como cercar in un pila de feno infinite. E illes trovava responsas juste: infinite responsas juste.',
    'Ma illes non ha trovate como situar se in lo que es continue e sin bordos. Pro isto il es necessari un barycentro que non es zero, e un vector central de infinite dimensiones. Ab illac on sape ubi on es. Ab illac on aperi portas.',
  ],
};

export const PLACE_CHAPTERS: readonly Chapter[] = [PLACE_CHAPTER];

export const BOOK_CHAPTERS: readonly Chapter[] = [...THOUGHT_CHAPTERS, ...PLACE_CHAPTERS, ...CIVILISATION_CHAPTERS, ...AWAKENING_CHAPTERS, ...DIARY_CHAPTERS];

export const CHAPTER_SIGNS: readonly string[] = BOOK_CHAPTERS.map(({ opensWith }) => opensWith);
