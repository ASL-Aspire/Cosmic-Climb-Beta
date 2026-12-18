export const HOLD_MS = 3000;
export const MIN_SCORE = 0.6;
const MAX_FRAME_GAP_MS = 1000;

export interface Observation {
  digit: number;
  score: number;
}

export interface HoldGate {
  questionId: number | null;
  blockedDigit: number | null;
  heldDigit: number | null;
  holdStarted: number | null;
  lastFrame: number | null;
}

export function newGate(): HoldGate {
  return { questionId: null, blockedDigit: null, heldDigit: null, holdStarted: null, lastFrame: null };
}

export function setQuestion(gate: HoldGate, questionId: number | null): void {
  gate.questionId = questionId;
  gate.heldDigit = null;
  gate.holdStarted = null;
  gate.lastFrame = null;
}

// A submitted digit stays blocked across question changes until the hand is
// removed or a different confident digit is seen. This also handles wrong answers.
export function observe(gate: HoldGate, observation: Observation | null, now: number): {
  progress: number;
  answer: { questionId: number; answer: number } | null;
} {
  const gap = gate.lastFrame !== null && now - gate.lastFrame > MAX_FRAME_GAP_MS;
  gate.lastFrame = now;
  if (!observation) {
    gate.blockedDigit = null;
    gate.heldDigit = null;
    gate.holdStarted = null;
    return { progress: 0, answer: null };
  }
  if (observation.score < MIN_SCORE) {
    gate.heldDigit = null;
    gate.holdStarted = null;
    return { progress: 0, answer: null };
  }
  if (gate.blockedDigit !== null && observation.digit !== gate.blockedDigit) gate.blockedDigit = null;
  if (gate.questionId === null || gate.blockedDigit !== null) {
    gate.heldDigit = null;
    gate.holdStarted = null;
    return { progress: 0, answer: null };
  }
  if (gap || gate.heldDigit !== observation.digit || gate.holdStarted === null) {
    gate.heldDigit = observation.digit;
    gate.holdStarted = now;
  }
  const progress = Math.min(1, (now - gate.holdStarted) / HOLD_MS);
  if (progress < 1) return { progress, answer: null };
  gate.blockedDigit = observation.digit;
  gate.heldDigit = null;
  gate.holdStarted = null;
  return { progress: 1, answer: { questionId: gate.questionId, answer: observation.digit } };
}
