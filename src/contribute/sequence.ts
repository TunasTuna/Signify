import schema from '../../docs/data/sequence.schema.json';
import vocabulary from '../../docs/data/vocabulary.json';
import pkg from '../../package.json';

export const signs = vocabulary.enum;
export const wordLimit = schema.$defs.proposedWord.maxLength;
const wordPattern = new RegExp(schema.$defs.proposedWord.pattern);

// Reuse the listed spelling when someone types a preset. Never export raw input.
export function wordLabel(input: string) {
  if (input.length > wordLimit || /[^a-zA-Z0-9-]/.test(input)) return '';
  const label = input.toUpperCase();
  return wordPattern.test(label) ? label : '';
}

export const terms = schema.properties.consent.properties;
export const levels = schema.properties.signer_experience.enum;
export const poseIndices = [11, 12, 13, 14, 15, 16, 23, 24] as const;

export type Point = { x: number; y: number; z: number };
type Joint = Point & { visibility: number };
export type Frame = {
  t_ms: number;
  left_hand: Point[] | null;
  right_hand: Point[] | null;
  pose: Joint[] | null;
};
export type Session = { id: string; agreedAt: string; experience: string };
type Hands = {
  landmarks: Point[][];
  handedness: { categoryName: string; score: number }[][];
};

// Whitelist every field. Never retain the SDK result or the full pose.
function point({ x, y, z }: Point): Point {
  return { x, y, z };
}

export function sample(t_ms: number, hands: Hands, body: Joint[] | undefined, mirrored = false): Frame {
  const frame: Frame = { t_ms, left_hand: null, right_hand: null, pose: null };
  const scores = { left_hand: -1, right_hand: -1 };
  hands.landmarks.forEach((points, i) => {
    const label = hands.handedness[i]?.[0];
    if (!label || !['Left', 'Right'].includes(label.categoryName) || points.length !== 21) return;
    const slot = (label.categoryName === 'Left') !== mirrored ? 'left_hand' : 'right_hand';
    if (label.score > scores[slot]) {
      frame[slot] = points.map(point);
      scores[slot] = label.score;
    }
  });
  if (body && body.length >= 25) {
    frame.pose = poseIndices.map((index, i) => {
      const joint = body[mirrored ? poseIndices[i ^ 1] : index];
      return { ...point(joint), visibility: joint.visibility };
    });
  }
  return frame;
}

function seen(f: Frame) {
  return !!(f.left_hand || f.right_hand || f.pose);
}

export function trim(frames: Frame[]) {
  const start = frames.findIndex(seen);
  if (start < 0) return [];
  let end = frames.length;
  while (!seen(frames[end - 1])) end--;
  return frames.slice(start, end).map(f => ({ ...f, t_ms: f.t_ms - frames[start].t_ms }));
}

function inRange(value: number, min: number, max: number) {
  return Number.isFinite(value) && value >= min && value <= max;
}

export function sequence(session: Session, sign: string, width: number, height: number, raw: Frame[]) {
  const frames = trim(raw);
  if (![width, height].every(n => Number.isInteger(n) && inRange(n, 1, 8192))) {
    throw Error('Unsupported camera resolution. Try a different camera.');
  }
  const listed = signs.includes(sign);
  if ((!listed && (!sign || wordLabel(sign) !== sign)) || (session.experience && !levels.includes(session.experience))) {
    throw Error('Check the word and experience level.');
  }
  if (!frames.some(f => f.left_hand || f.right_hand)) {
    throw Error('No hand detected. Check the lighting and keep your hands in view.');
  }
  if (frames.filter(f => !seen(f)).length * 4 > frames.length) {
    throw Error('Tracking dropped too often. Move into the frame and try again.');
  }
  const duration = frames.at(-1)!.t_ms;
  const fps = 1000 * (frames.length - 1) / duration;
  if (frames.length < 3 || frames.length > 300 || duration > 10000 || !inRange(fps, 2, 60)
      || frames.some((f, i) => !Number.isInteger(f.t_ms) || (i && f.t_ms <= frames[i - 1].t_ms))) {
    throw Error('Too few steady samples. Close other camera apps and try again.');
  }
  for (const f of frames) {
    for (const p of [...(f.left_hand ?? []), ...(f.right_hand ?? []), ...(f.pose ?? [])]) {
      if (!inRange(p.x, -.5, 1.5) || !inRange(p.y, -.5, 1.5) || !inRange(p.z, -5, 5)) {
        throw Error('Movement outside tracking range. Step back and try again.');
      }
    }
    if (f.pose?.some(p => !inRange(p.visibility, 0, 1))) throw Error('Pose tracking failed. Try again.');
  }
  return {
    format_version: 1, sign, sign_status: listed ? 'approved' : 'proposed', contributor_id: session.id,
    consent: { text_version: terms.text_version.const, license_id: terms.license_id.const, agreed_at: session.agreedAt },
    ...(session.experience ? { signer_experience: session.experience } : {}),
    capture: { fps: Number(fps.toFixed(2)), package: '@mediapipe/tasks-vision',
      version: pkg.dependencies['@mediapipe/tasks-vision'], mirrored: false, width, height },
    frames,
  };
}

export type Take = ReturnType<typeof sequence>;

export function exportTake(take: Take) {
  const json = JSON.stringify(take);
  if (new TextEncoder().encode(json).length > 2_000_000) throw Error('Take too large. Record again.');
  return json;
}

export const staticLetters = Array.from('ABCDEFGHIKLMNOPQRSTUVWXY');

// Separate wrapper prevents a letter from entering the word training loader.
export function exportLetter(take: Take, letter: string) {
  if (!staticLetters.includes(letter) || take.sign !== 'LETTER-' + letter || take.sign_status !== 'proposed') {
    throw Error('Invalid letter prompt');
  }
  const json = JSON.stringify({ format: 'signify-letter-check-1', letter, take });
  if (new TextEncoder().encode(json).length > 2_000_000) throw Error('Take too large');
  return json;
}
