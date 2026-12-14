import { useEffect, useState } from 'react';
import type { Point, Take } from './sequence';

const torso = [[0, 1, 7, 6, 0, 2, 4], [1, 3, 5]];
const fingers = [[0,1,2,3,4], [0,5,6,7,8], [5,9,10,11,12], [9,13,14,15,16], [13,17,18,19,20], [17,0]];

function Lines({ points, pose = false }: { points: Point[]; pose?: boolean }) {
  return <g stroke={pose ? '#abcaff' : '#93f6dd'} fill="none" strokeWidth={3} strokeLinejoin="round">
    {(pose ? torso : fingers).map((chain, i) =>
      <polyline key={i} points={chain.map(j => [1 - points[j].x, points[j].y].join(',')).join(' ')}
        vectorEffect="non-scaling-stroke" />)}
    {points.map(({ x, y }, i) => <circle key={i} cx={1 - x} cy={y} r=".005" fill="white" stroke="none" />)}
  </g>;
}

export function Replay({ take }: { take: Take }) {
  const [index, setIndex] = useState(0);
  const [playing, play] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const frames = take.frames;
  const current = frames[index];
  useEffect(() => {
    if (!playing) return;
    const next = frames[index + 1];
    if (!next) { play(false); return; }
    const timer = setTimeout(() => setIndex(index + 1), next.t_ms - current.t_ms);
    return () => clearTimeout(timer);
  }, [playing, index, frames, current]);
  return <>
    <svg viewBox="0 0 1 1" preserveAspectRatio="none" role="img" aria-label="Mirrored landmark replay">
      {current.pose && <Lines points={current.pose} pose />}
      {current.left_hand && <Lines points={current.left_hand} />}
      {current.right_hand && <Lines points={current.right_hand} />}
    </svg>
    <div className="playback">
      <button onClick={() => { if (!playing && index === frames.length - 1) setIndex(0); play(!playing); }}>
        {playing ? 'Pause' : 'Replay'}
      </button>
      <input type="range" min="0" max={frames.length - 1} value={index} aria-label="Review frame"
        onChange={e => { play(false); setIndex(Number(e.target.value)); }} />
    </div>
  </>;
}
