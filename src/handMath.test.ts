import { expect, test } from 'vitest';
import { landmarkFeatures, predict } from './handMath';

test('normalizes image coordinates for a non-square camera frame', () => {
  const landmarks = Array.from({ length: 21 }, (_, i) => ({ x: 0.1 + i * 0.01, y: 0.2, z: 0 }));
  const features = landmarkFeatures(landmarks, 640, 480);
  expect(features).toHaveLength(63);
  expect(features[0]).toBe(0);
  expect(features[9 * 3]).toBeCloseTo(1);
  expect(features[18 * 3]).toBeCloseTo(2);
  expect(() => landmarkFeatures(Array(21).fill({ x: 0, y: 0, z: 0 }), 640, 480)).toThrow('degenerate');
});
//comment
test('evaluates the exported dense layers and stable softmax', () => {
  const input = Array(63).fill(0);
  input[1] = 2;
  const model = {
    feature_version: 1,
    classes: [0, 1],
    layers: [
      { kernel: input.map((_, i) => [i === 1 ? 1 : 0]), bias: [0] },
      { kernel: [[2]], bias: [0] },
      { kernel: [[0, 1]], bias: [0, 0] },
    ],
  };
  const output = predict(model, input);
  expect(output.digit).toBe(1);
  expect(output.score).toBeCloseTo(Math.exp(4) / (1 + Math.exp(4)));
});
