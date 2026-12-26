declare module '*.bin' {
  const bytes: Uint8Array;
  export default bytes;
}

declare module '*.mp3' {
  const bytes: Uint8Array<ArrayBuffer>;
  export default bytes;
}

declare module '*.txt' {
  const text: string;
  export default text;
}

declare module '*.webp' {
  const address: string;
  export default address;
}

declare module '*?thread' {
  const source: string;
  export default source;
}
