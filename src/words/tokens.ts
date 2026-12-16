import { recognition as c } from '../config';

export type Token = { sign: string; at: number; kind: 'letter' | 'word' };
export type Entry = Token & { before: string; after: string };

export function join(before: string, last: Entry | undefined, token: Token): Entry {
  const gap = last && last.after === before && (last.kind === 'word' || token.at - last.at > c.spaceMs);
  const space = /\S$/.test(before) && (token.kind === 'word' || gap);
  return { ...token, before, after: before + (space ? ' ' : '') + token.sign };
}
