import letters from './letters.bin?url&inline';
import words from './dynasl.bin?url&inline';
import { letter } from './letters';
import { suggest } from './predict';
import type { Models } from './recognizer';

function decode(url: string) {
  return new Float32Array(Uint8Array.from(atob(url.split(',')[1]), ch => ch.charCodeAt(0)).buffer);
}

const alphabet = decode(letters);
const vocabulary = decode(words);

export function specialists(leftHanded: boolean): Models {
  return {
    letter: points => letter(points, alphabet),
    word(frames) {
      try { return suggest(frames, leftHanded, vocabulary); }
      catch { return null; }
    },
  };
}
