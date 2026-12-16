import wordModel from './words/dynasl.json';

export const recognition = {
  windowSize: 5, majority: .6, graceMs: 300, confidence: .7, holdMs: 1000,
  intervalMs: 150, jitterMs: 20,
  frameMs: 60, pressLimitMs: 5000, afterMotionMs: 700, windowMs: 2000, preRollMs: 180, settleMs: 360, minMovementMs: 350,
  // Mean joint displacement in normalized screen units per second.
  motionOn: .22, motionOff: .11, stillSpeed: .04, minTravel: .02, minFrames: 8, minHandFrames: 6,
  minSeen: 13, maxSampleGap: 200, minScale: .001, restY: .88,
  wordConfidence: wordModel.threshold, cooldownMs: 450, pendingMs: 1500, spaceMs: 3200,
};
