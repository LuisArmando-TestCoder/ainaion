/** @central The public entry of engine/music: the notes, the songs and who conducts them. It writes music and never touches sound; src/app/audio/music plays it. Code outside the engine imports this layer only through here. */
export * from './tuning.ts';
export * from './meter.ts';
export * from './emotions.ts';
export * from './flow.ts';
export * from './raga.ts';
export * from './singer.ts';
export * from './led.ts';
export * from './songs.ts';
export * from './mood.ts';
export * from './phrases.ts';
export * from './score.ts';
export * from './conductor.ts';
export * from './duet.ts';
export * from './old-pieces.ts';
