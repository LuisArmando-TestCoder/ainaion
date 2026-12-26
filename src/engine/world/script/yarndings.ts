/** @central The signs of the font Yarndings 20, by the Soft Type Project Authors under the SIL Open Font License (assets/yarndings/OFL.txt). Written by scripts/read-yarndings.mjs, not by hand. A sign is twenty rows of twenty stitches from the top, each row a hexadecimal number whose highest bit is the leftmost stitch. */
export interface KnittedSign {
  readonly across: number;
  readonly rows: string;
}

export const YARNDINGS: Readonly<Record<string, KnittedSign>> = {
  "a": { across: 19, rows: '00000 07bc0 0fbe0 0ffe0 0db20 74a5c fe0fe e60ce f151e f8e3e 21f08 f8e3e f151e e60ce fe0fe 74a5c 0db60 0ffe0 0fbe0 07bc0' },
  "b": { across: 17, rows: '01c00 03e00 07f00 07f00 07f00 3bee0 7ddf0 fe3f8 fe3f8 fe3f8 7ddf0 3bee0 07f00 07f00 07f00 33e60 39ce0 1c9c0 0ff80 07f00' },
  "c": { across: 17, rows: '06300 0f780 0f780 0f780 77770 faaf8 fddf8 7bef0 07f00 7bef0 fddf8 faaf8 77770 0f780 0f780 0f780 66b30 71c70 3ffe0 1ffc0' },
  "d": { across: 16, rows: '00000 03c00 07e00 37ec0 7bde0 ffff0 ffff0 ffff0 fe7f0 7c3e0 1c380 7c3e0 fe7f0 ffff0 ffff0 ffff0 7bde0 37ec0 07e00 03c00' },
  "e": { across: 19, rows: '00000 03180 07bc0 07bc0 07bc0 07bc0 7bbbc fdf7e ff1fe 7e0fc 02080 7e0fc ff1fe fdf7e 7bbbc 07bc0 07bc0 07bc0 07bc0 03180' },
  "f": { across: 12, rows: '06000 0f000 0f000 39c00 70e00 70e00 39c00 0f000 0f000 06000 00000 86100 c6300 e6700 f6f00 f6f00 f6f00 76e00 36c00 16800' },
  "g": { across: 18, rows: '00000 0ccc0 0ccc0 03f00 03f00 0f3c0 0f3c0 03f00 03f00 00c00 f0c3c f8c7c 7ccf8 3ccf0 03f00 03f00 00c00 00c00 0ffc0 0ffc0' },
  "h": { across: 13, rows: '00000 02000 07000 0f800 1fc00 3de00 3de00 75700 7af00 fdf80 edb80 f5780 faf80 ddd80 edb80 75700 3ae00 1dc00 0d800 05000' },
  "i": { across: 19, rows: '00000 02080 53194 23b88 53b94 0bba0 05b40 faabe 7d17c 3e4f8 00a00 3e4f8 7d17c faabe 05b40 0bba0 53b94 23b88 53194 02080' },
  "j": { across: 19, rows: '00000 04040 060c0 071c0 07bc0 07bc0 fbbbe 7db7c 3eaf8 1f1f0 00400 1f1f0 3eaf8 7db7c fbbbe 07bc0 07bc0 071c0 060c0 04040' },
  "k": { across: 18, rows: '00000 00c00 00c00 03f00 03f00 00c00 00c00 33f30 33f30 ffffc ffffc 33f30 33f30 00c00 00c00 03f00 03f00 00c00 00c00 00000' },
  "l": { across: 19, rows: '00000 00400 40e04 28428 10e10 28428 04440 02e80 01500 26ec8 fbfbe 26ec8 01500 02e80 04440 28428 10e10 28428 40e04 00400' },
  "m": { across: 17, rows: '00000 00000 04100 0e380 1f7c0 2f7a0 77770 fb6f8 7d5f0 3e3e0 00800 3e3e0 7d5f0 fb6f8 77770 2f7a0 1f7c0 0e380 04100 00000' },
  "n": { across: 20, rows: '00600 22644 756ae 38f1c 1c638 2e674 476e2 23fc4 11f88 fffff fffff 11f88 23fc4 476e2 2e674 1c638 38f1c 756ae 22644 00600' },
  "o": { across: 19, rows: '00000 00400 00e00 01f00 03f80 00400 00400 13f90 33f98 73b9c ff1fe 73b9c 33f98 13f90 00400 00400 03f80 01f00 00e00 00400' },
  "p": { across: 17, rows: '00000 00000 00800 01c00 03600 06b00 0dd80 1ebc0 37760 6beb0 dddd8 6beb0 37760 1ebc0 0dd80 06b00 03600 01c00 00800 00000' },
  "q": { across: 19, rows: '00000 04040 060c0 071c0 07bc0 07fc0 f843e 78e3c 39f38 1bbb0 0f1e0 1bbb0 39f38 78e3c f843e 07fc0 07bc0 071c0 060c0 04040' },
  "r": { across: 19, rows: '00000 00400 00e00 01f00 03b80 071c0 0e4e0 1ce70 39f38 73b9c e71ce 73b9c 39f38 1ce70 0e4e0 071c0 03b80 01f00 00e00 00400' },
  "s": { across: 15, rows: '00000 00000 83820 47c40 2fe80 17d00 2ba80 755c0 fabe0 fd7e0 fabe0 755c0 2ba80 17d00 2fe80 47c40 83820 00000 00000 00000' },
  "t": { across: 15, rows: '00000 00000 03800 07c00 0fe00 17d00 2ba80 755c0 fabe0 fd7e0 fabe0 755c0 2ba80 17d00 0fe00 07c00 03800 00000 00000 00000' },
  "u": { across: 15, rows: '00000 00000 00000 0fe00 3ff80 7ffc0 7ffc0 f39e0 f39e0 fffe0 fffe0 efee0 f7de0 783c0 7ffc0 3ff80 0fe00 00000 00000 00000' },
  "v": { across: 15, rows: '00000 00000 00000 0fe00 3ff80 7ffc0 7ffc0 f39e0 f39e0 fffe0 fffe0 f83e0 f7de0 6fec0 7ffc0 3ff80 0fe00 00000 00000 00000' },
  "w": { across: 15, rows: '00000 00000 00000 0fe00 3ff80 7ffc0 7ffc0 e7ce0 e38e0 f39e0 fffe0 fffe0 7ffc0 3c780 1ff00 0fe00 07c00 03800 00000 00000' },
  "x": { across: 18, rows: '00000 01e00 01e00 00c00 3fff0 3fff0 3fff0 f8c7c fad7c fad7c f8c7c ffffc 3fff0 3f3f0 3fff0 3fff0 01e00 01e00 00000 00000' },
  "y": { across: 19, rows: '00000 00000 3e0f8 7f1fc ffbfe ffffe ffffe ffffe ffffe ffffe 7fffc 3fff8 1fff0 0ffe0 07fc0 03f80 01f00 00e00 00400 00000' },
  "z": { across: 19, rows: '00000 00000 3e0f8 7f1fc e3b8e c1f06 c0e06 c0406 c0006 e000e 7001c 38038 1c070 0e0e0 071c0 03b80 01f00 00e00 00400 00000' },
  ".": { across: 8, rows: '00000 00000 00000 00000 00000 00000 3c000 7e000 ff000 ff000 ff000 ff000 7e000 3c000 00000 00000 00000 00000 00000 00000' },
  ",": { across: 12, rows: '00000 00000 00000 00000 fff00 fff00 fff00 fff00 fff00 fff00 fff00 fff00 fff00 fff00 fff00 fff00 00000 00000 00000 00000' },
  "!": { across: 14, rows: '00000 00000 00000 0fc00 3ff00 7ff80 7ff80 fffc0 fffc0 fffc0 fffc0 fffc0 fffc0 7ff80 7ff80 3ff00 0fc00 00000 00000 00000' },
  "?": { across: 14, rows: '00000 00000 00000 0fc00 3ff00 70380 60180 c00c0 c00c0 c00c0 c00c0 c00c0 c01c0 60180 70380 3ff00 0fc00 00000 00000 00000' },
  ":": { across: 12, rows: '00000 00000 00000 00000 fff00 fff00 fff00 fff00 f0f00 f0f00 f0f00 f0f00 fff00 fff00 fff00 fff00 00000 00000 00000 00000' },
  ";": { across: 12, rows: '00000 00000 00000 00000 fff00 fff00 c0300 c0300 c0300 c0300 c0300 c0300 c0300 c0300 fff00 fff00 00000 00000 00000 00000' },
  "-": { across: 3, rows: '00000 00000 e0000 e0000 e0000 e0000 e0000 e0000 e0000 e0000 e0000 e0000 e0000 e0000 e0000 e0000 e0000 e0000 00000 00000' },
  "'": { across: 18, rows: '00000 03f00 03f00 03300 03300 03300 03300 ff3fc ff3fc c000c c000c ff3fc ff3fc 03300 03300 03300 03300 03f00 03f00 00000' },
};
