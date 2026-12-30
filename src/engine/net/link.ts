export interface Ears {
  readonly opened: () => void;
  readonly heard: (bytes: Uint8Array) => void;
  readonly closed: () => void;
}

export interface Link {
  readonly isClear: () => boolean;
  readonly say: (bytes: Uint8Array<ArrayBuffer>) => void;
  readonly close: () => void;
}

export type Dial = (ears: Ears) => Link;
