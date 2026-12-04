export const DRONE_RESCUE_SELECTION_MODES = ['best-moments', 'cinematic-aerial', 'sports-action'] as const;
export type DroneRescueSelectionMode = (typeof DRONE_RESCUE_SELECTION_MODES)[number];

export const DRONE_RESCUE_PRESET_IDS = [
  'cinematic-aerial-reveal',
  'smooth-overhead',
  'sports-field-flyover',
  'slow-cinematic-orbit',
  'wide-establishing-shot',
  'top-view-correction'
] as const;
export type DroneRescuePresetId = (typeof DRONE_RESCUE_PRESET_IDS)[number];

export type DroneRescueTreatment = {
  readonly stabilize: boolean;
  readonly rotationDegrees: number;
  readonly scale: number;
  readonly crop: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } | null;
  readonly speed: number;
  readonly perspective: {
    readonly topLeft: readonly [number, number];
    readonly topRight: readonly [number, number];
    readonly bottomLeft: readonly [number, number];
    readonly bottomRight: readonly [number, number];
  } | null;
};

export const DRONE_RESCUE_PRESETS: Readonly<Record<DroneRescuePresetId, DroneRescueTreatment>> = Object.freeze({
  'cinematic-aerial-reveal': Object.freeze({ stabilize: true, rotationDegrees: 0, scale: 1.08, crop: null, speed: 0.85, perspective: null }),
  'smooth-overhead': Object.freeze({ stabilize: true, rotationDegrees: 0, scale: 1.03, crop: null, speed: 1, perspective: null }),
  'sports-field-flyover': Object.freeze({ stabilize: true, rotationDegrees: 0, scale: 1.06, crop: null, speed: 1.15, perspective: null }),
  'slow-cinematic-orbit': Object.freeze({ stabilize: true, rotationDegrees: 0, scale: 1.12, crop: null, speed: 0.75, perspective: null }),
  'wide-establishing-shot': Object.freeze({ stabilize: true, rotationDegrees: 0, scale: 1, crop: null, speed: 0.9, perspective: null }),
  'top-view-correction': Object.freeze({ stabilize: true, rotationDegrees: 0, scale: 1.04, crop: null, speed: 1, perspective: null })
});

export type DroneMeasuredSegment = {
  readonly id: string;
  readonly sourceStartMs: number;
  readonly sourceEndMs: number;
  readonly stability: number | null;
  readonly sharpness: number | null;
  readonly exposure: number | null;
  readonly composition: number | null;
  readonly subjectVisibility: number | null;
  readonly cameraMovement: number | null;
  readonly sportsActivity: number | null;
};

export type RankedDroneSegment = DroneMeasuredSegment & {
  readonly suitabilityScore: number;
  readonly duplicateOf: string | null;
  readonly evidence: 'local-measurements';
};

function bounded(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function measuredValue(value: number | null): number {
  return value === null ? 0 : bounded(value);
}

function segmentScore(segment: DroneMeasuredSegment, mode: DroneRescueSelectionMode): number {
  const sharpness = measuredValue(segment.sharpness);
  const stability = measuredValue(segment.stability);
  const exposure = measuredValue(segment.exposure);
  const composition = measuredValue(segment.composition);
  const subject = measuredValue(segment.subjectVisibility);
  const movement = measuredValue(segment.cameraMovement);
  const sports = measuredValue(segment.sportsActivity);
  if (mode === 'sports-action') {
    return bounded(sports * 0.38 + movement * 0.22 + subject * 0.16 + sharpness * 0.12 + stability * 0.08 + exposure * 0.04);
  }
  if (mode === 'cinematic-aerial') {
    return bounded(stability * 0.30 + composition * 0.20 + exposure * 0.18 + sharpness * 0.16 + movement * 0.16);
  }
  return bounded(stability * 0.20 + sharpness * 0.18 + exposure * 0.16 + composition * 0.16 + subject * 0.16 + movement * 0.14);
}

function fingerprint(segment: DroneMeasuredSegment): string {
  return [
    measuredValue(segment.sharpness).toFixed(2),
    measuredValue(segment.exposure).toFixed(2),
    measuredValue(segment.composition).toFixed(2),
    measuredValue(segment.subjectVisibility).toFixed(2)
  ].join(':');
}

export function rankDroneSegments(
  segments: readonly DroneMeasuredSegment[],
  mode: DroneRescueSelectionMode,
  options: { readonly limit?: number; readonly overlapToleranceMs?: number } = {}
): readonly RankedDroneSegment[] {
  const limit = options.limit ?? 12;
  const overlapToleranceMs = options.overlapToleranceMs ?? 250;
  if (!Number.isInteger(limit) || limit < 1 || limit > 60) throw new Error('Use a selection limit between 1 and 60.');
  if (!Number.isFinite(overlapToleranceMs) || overlapToleranceMs < 0) throw new Error('Invalid overlap tolerance.');

  const sorted = [...segments].sort((left, right) =>
    segmentScore(right, mode) - segmentScore(left, mode) ||
    left.sourceStartMs - right.sourceStartMs
  );
  const accepted: RankedDroneSegment[] = [];
  const fingerprints = new Set<string>();

  for (const segment of sorted) {
    if (!Number.isSafeInteger(segment.sourceStartMs) || !Number.isSafeInteger(segment.sourceEndMs) ||
      segment.sourceStartMs < 0 || segment.sourceEndMs <= segment.sourceStartMs) {
      throw new Error('Invalid source segment timestamps.');
    }
    const overlap = accepted.find(existing =>
      segment.sourceStartMs < existing.sourceEndMs - overlapToleranceMs &&
      segment.sourceEndMs > existing.sourceStartMs + overlapToleranceMs
    );
    if (overlap) continue;
    const key = fingerprint(segment);
    if (fingerprints.has(key)) continue;
    accepted.push({
      ...segment,
      suitabilityScore: Number(segmentScore(segment, mode).toFixed(4)),
      duplicateOf: null,
      evidence: 'local-measurements'
    });
    fingerprints.add(key);
    if (accepted.length >= limit) break;
  }
  return accepted;
}

export function applyDronePreset(presetId: DroneRescuePresetId): DroneRescueTreatment {
  if (!DRONE_RESCUE_PRESET_IDS.includes(presetId)) throw new Error('Choose a supported Drone Shot Rescue preset.');
  return structuredClone(DRONE_RESCUE_PRESETS[presetId]);
}

export function validateDroneTreatment(treatment: DroneRescueTreatment): DroneRescueTreatment {
  if (!Number.isFinite(treatment.rotationDegrees) || treatment.rotationDegrees < -360 || treatment.rotationDegrees > 360) {
    throw new Error('Rotation must be between -360 and 360 degrees.');
  }
  if (!Number.isFinite(treatment.scale) || treatment.scale < 0.25 || treatment.scale > 4) {
    throw new Error('Scale must be between 0.25 and 4.');
  }
  if (!Number.isFinite(treatment.speed) || treatment.speed < 0.25 || treatment.speed > 4) {
    throw new Error('Speed must be between 0.25 and 4.');
  }
  if (treatment.crop !== null) {
    const { x, y, width, height } = treatment.crop;
    if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || height <= 0) {
      throw new Error('Crop coordinates and dimensions must be finite and non-negative.');
    }
  }
  return structuredClone(treatment);
}

/** Pure FFmpeg filter chain. Stabilisation data and executable ownership stay in main. */
export function compileDroneFFmpegFilters(
  treatment: DroneRescueTreatment,
  transformFilePath?: string
): readonly string[] {
  const next = validateDroneTreatment(treatment);
  const filters: string[] = [];
  if (next.stabilize) {
    if (!transformFilePath) throw new Error('A measured stabilisation transform file is required.');
    filters.push(`vidstabtransform=input='${transformFilePath.replace(/'/g, '\\' + "'")}':smoothing=10:zoom=1`);
  }
  if (next.crop !== null) {
    const crop = next.crop;
    filters.push(`crop=w=${crop.width}:h=${crop.height}:x=${crop.x}:y=${crop.y}`);
  }
  if (next.rotationDegrees !== 0) {
    const radians = Number((next.rotationDegrees * Math.PI / 180).toFixed(8));
    filters.push(`rotate=${radians}:fillcolor=black@0`);
  }
  if (next.scale !== 1) {
    filters.push(`scale=w='iw*${next.scale}':h='ih*${next.scale}'`);
  }
  if (next.perspective !== null) {
    const perspective = next.perspective;
    const [tlx, tly] = perspective.topLeft;
    const [trx, try_] = perspective.topRight;
    const [blx, bly] = perspective.bottomLeft;
    const [brx, bry] = perspective.bottomRight;
    filters.push(`perspective=${tlx}*iw:${tly}*ih:${trx}*iw:${try_}*ih:${blx}*iw:${bly}*ih:${brx}*iw:${bry}*ih`);
  }
  if (next.speed !== 1) {
    filters.push(`setpts=(PTS-STARTPTS)/${next.speed}`);
  }
  return filters;
}
