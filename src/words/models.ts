import letters from './letters.bin?url&inline';
import words from './dynasl.bin?url&inline';
import { letter } from './letters';
import { recognition } from '../config';
import { candidates } from './predict';
import type { Models } from './recognizer';

function decode(url: string) {
  return new Float32Array(Uint8Array.from(atob(url.split(',')[1]), ch => ch.charCodeAt(0)).buffer);
}

const alphabet = decode(letters);
const vocabulary = decode(words);

export function specialists(leftHanded: boolean, review: (words: ReturnType<typeof candidates>) => void): Models {
  return {
    letter: points => letter(points, alphabet),
    word(frames) {
      try {
        const options = candidates(frames, leftHanded, vocabulary);
        review(options);
        return options[0].score >= recognition.wordConfidence ? options[0].word : null;
      }
      catch { return null; }
    },
  };
}
