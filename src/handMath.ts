export interface Landmark {
  x: number;
  y: number;
  z: number;
}

interface DenseLayer {
  kernel: number[][];
  bias: number[];
}

export interface DigitModel {
  feature_version: number;
  classes: number[];
  layers: DenseLayer[];
}

// Keep this feature contract in sync with Cosmic Climb's HandTracking/features.py.
export function landmarkFeatures(landmarks: Landmark[], width: number, height: number): number[] {
  if (landmarks.length !== 21 || width <= 0 || height <= 0) {
    throw new Error('Expected 21 landmarks and positive image dimensions');
  }
  const factor = Math.max(width, height);
  const points = landmarks.map(({ x, y, z }) => [x * width / factor, y * height / factor, z * width / factor]);
  const wrist = [...points[0]];
  const centered = points.map((point) => point.map((value, i) => value - wrist[i]));
  const scale = Math.hypot(...centered[9]);
  if (!Number.isFinite(scale) || scale < 1e-6 || centered.some((point) => point.some((value) => !Number.isFinite(value)))) {
    throw new Error('Invalid or degenerate hand landmarks');
  }
  return centered.reduce<number[]>((all, point) => all.concat(point.map((value) => value / scale)), []);
}

// Keras exports three dense layers; the last layer's softmax is calculated here.
export function predict(model: DigitModel, features: number[]): { digit: number; score: number } {
  if (model.feature_version !== 1 || features.length !== 63 || model.layers.length !== 3) {
    throw new Error('Incompatible classifier model');
  }
  let values = features;
  model.layers.forEach(({ kernel, bias }, layerIndex) => {
    if (kernel.length !== values.length || kernel.some((row) => row.length !== bias.length)) {
      throw new Error('Invalid classifier weights');
    }
    values = bias.map((offset, output) => {
      let sum = offset;
      for (let input = 0; input < values.length; input++) sum += values[input] * kernel[input][output];
      return layerIndex < model.layers.length - 1 ? Math.max(0, sum) : sum;
    });
  });
  if (values.length !== model.classes.length || values.some((value) => !Number.isFinite(value))) {
    throw new Error('Invalid classifier output');
  }
  const max = Math.max(...values);
  const scores = values.map((value) => Math.exp(value - max));
  const total = scores.reduce((sum, score) => sum + score, 0);
  const index = scores.indexOf(Math.max(...scores));
  return { digit: model.classes[index], score: scores[index] / total };
}
