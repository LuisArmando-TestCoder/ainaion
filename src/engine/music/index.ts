/** @central The public entry of engine/music: the notes, what a song is and who conducts the songs it is handed. It writes music and never touches sound; src/app/audio/music plays it. Code outside the engine imports this layer only through here. */
export * from './tuning.ts';
export * from './meter.ts';
export * from './emotions.ts';
export * from './flow.ts';
export * from './raga.ts';
export * from './singer.ts';
export * from './led.ts';
export * from './song.ts';
export * from './mood.ts';
export * from './phrases.ts';
export * from './score.ts';
export * from './conductor.ts';
