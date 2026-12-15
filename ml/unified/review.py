"""List high-confidence errors and animate local hand skeletons without a network."""
import argparse
import json
from pathlib import Path

import numpy as np

HTML = """<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<title>Signify · Private error review</title>
<style>body{font:18px system-ui;background:#162328;color:#eee;margin:2rem}
canvas{width:min(100%,800px);background:#091416;display:block}button{padding:.6rem;margin:.5rem}</style>
<h1>Private error review</h1>
<p>Compare the label, hand tracking and model output. Keep this file private.</p>
<button id="prev">Previous</button><button id="next">Next</button><button id="pause">Pause</button>
<p id="title"></p><canvas width="800" height="600"></canvas><script>
const samples=DATA, ctx=document.querySelector('canvas').getContext('2d')
let i=0, t=0, stopped=false
function step(delta){i=(i+delta+samples.length)%samples.length;t=0;draw()}
document.querySelector('#prev').onclick=()=>step(-1)
document.querySelector('#next').onclick=()=>step(1)
document.querySelector('#pause').onclick=e=>{stopped=!stopped;e.target.textContent=stopped?'Play':'Pause'}
function draw(){
 const {label,frames}=samples[i]
 document.querySelector('#title').textContent=label+' · '+(t+1)+'/25'
 ctx.clearRect(0,0,800,600)
 frames[t].forEach((hand,side)=>{
  if(hand.every(p=>!p[0]&&!p[1]))return
  ctx.strokeStyle=side?'#67e6c2':'#f4be75';ctx.lineWidth=4
  for(const finger of [1,5,9,13,17]){
   ctx.beginPath();ctx.moveTo(hand[0][0]*800,hand[0][1]*600)
   for(let j=finger;j<finger+4;j++)ctx.lineTo(hand[j][0]*800,hand[j][1]*600)
   ctx.stroke()
  }
 })
}
draw();setInterval(()=>{if(!stopped){t=(t+1)%25;draw()}},80)
</script>"""


def main():
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("--limit", type=int, default=30)
    args = p.parse_args()
    rows = json.loads((args.root / "errors.json").read_text())
    clips = np.load(args.root / "errors.npy", mmap_mode="r", allow_pickle=False)
    samples = []
    for r, frames in zip(rows[:args.limit], clips):
        label = "{source} {key} · label {actual} · closest {predicted} ({confidence:.2%})".format(**r)
        print(label)
        samples.append(dict(label=label, frames=frames[..., :2].astype(float).round(4).tolist()))
    if samples:
        safe = json.dumps(samples).replace("<", r"\u003c")
        (args.root / "review.html").write_text(HTML.replace("DATA", safe), encoding="utf8")


if __name__ == "__main__":
    main()
