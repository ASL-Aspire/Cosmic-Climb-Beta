import { expect, test } from 'vitest';
import { MIN_SCORE, newGate, observe, setQuestion } from './holdGate';

const digit = (value: number) => ({ digit: value, score: MIN_SCORE });

test('requires a continuous three-second hold and blocks the submitted digit across questions', () => {
  const gate = newGate();
  setQuestion(gate, 1);
  expect(observe(gate, digit(2), 0).progress).toBe(0);
  for (const t of [500, 1000, 1500, 2000, 2500]) expect(observe(gate, digit(2), t).answer).toBeNull();
  expect(observe(gate, digit(2), 3000).answer).toEqual({ questionId: 1, answer: 2 });
  setQuestion(gate, 2);
  expect(observe(gate, digit(2), 3500).answer).toBeNull();
  expect(observe(gate, null, 3600).progress).toBe(0);
  expect(observe(gate, digit(2), 3700).progress).toBe(0);
});

test('changing digit rearms, while a weak score or a long frame gap resets the hold', () => {
  const gate = newGate();
  setQuestion(gate, 4);
  observe(gate, digit(3), 0);
  observe(gate, digit(3), 1000);
  expect(observe(gate, { digit: 3, score: MIN_SCORE - 0.01 }, 1500).progress).toBe(0);
  expect(observe(gate, digit(3), 2000).progress).toBe(0);
  expect(observe(gate, digit(3), 4000).progress).toBe(0);
  observe(gate, digit(3), 5000);
  observe(gate, digit(3), 6000);
  expect(observe(gate, digit(3), 7000).answer?.answer).toBe(3);
  expect(observe(gate, digit(4), 7100).progress).toBe(0);
  for (const t of [8100, 9100]) observe(gate, digit(4), t);
  expect(observe(gate, digit(4), 10100).answer?.answer).toBe(4);
});
