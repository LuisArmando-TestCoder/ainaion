/** @central Turns the internet address a line comes from into the colour of whoever speaks on it. The address is digested with a secret key and then forgotten: it is neither kept nor written down nor told to anyone. With COLOUR_SECRET set the same address keeps its colour for good, without it until the relay starts again. Behind the door of a host the address stands first in `x-forwarded-for`; whoever writes a false one there only chooses another colour. */
import { createHmac, randomBytes } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import { colourFrom } from '../src/engine/net/person-colour.ts';

interface Line {
  readonly headers: IncomingHttpHeaders;
  readonly socket: { readonly remoteAddress?: string | undefined };
}

const secret = process.env.COLOUR_SECRET || randomBytes(32);

export function colourOfLine({ headers, socket }: Line): number {
  const [forwarded = ''] = String(headers['x-forwarded-for'] ?? '').split(',');
  const address = forwarded.trim() || socket.remoteAddress || '';
  return colourFrom(createHmac('sha256', secret).update(address).digest());
}
