import { describe, expect, it } from 'vitest';

import {
  applyDronePreset,
  compileDroneFFmpegFilters,
  rankDroneSegments,
  validateDroneTreatment
} from '../src/shared/droneShotRescue';

describe('Drone Shot Rescue', () => {
  it('provides six bounded editing presets without claiming aerial reconstruction', () => {
    expect(applyDronePreset('cinematic-aerial-reveal').stabilize).toBe(true);
    expect(applyDronePreset('top-view-correction').perspective).toBeNull();
    expect(applyDronePreset('sports-field-flyover').speed).toBe(1.15);
  });

  it('builds real FFmpeg filters for stabilisation, crop, rotation, scale and speed', () => {
    const filters = compileDroneFFmpegFilters({
      stabilize: true,
      rotationDegrees: 12,
      scale: 1.08,
      crop: { x: 100, y: 50, width: 1720, height: 980 },
      speed: 0.75,
      perspective: null
    }, 'C:\\project\\stabilization.trf');

    expect(filters.some(filter => filter.startsWith('vidstabtransform='))).toBe(true);
    expect(filters).toContain('crop=w=1720:h=980:x=100:y=50');
    expect(filters.some(filter => filter.startsWith('rotate='))).toBe(true);
    expect(filters.some(filter => filter.startsWith('scale='))).toBe(true);
    expect(filters).toContain('setpts=(PTS-STARTPTS)/0.75');
  });

  it('rejects unsafe treatment values', () => {
    expect(() => validateDroneTreatment({
      stabilize: false,
      rotationDegrees: 361,
      scale: 1,
      crop: null,
      speed: 1,
      perspective: null
    })).toThrow('Rotation');
  });

  it('ranks overlapping segments and excludes duplicate local measurements', () => {
    const segments = [
      { id: 'a', sourceStartMs: 0, sourceEndMs: 4000, stability: 0.9, sharpness: 0.8, exposure: 0.9, composition: 0.8, subjectVisibility: 0.7, cameraMovement: 0.4, sportsActivity: 0.1 },
      { id: 'a-overlap', sourceStartMs: 1000, sourceEndMs: 5000, stability: 0.9, sharpness: 0.8, exposure: 0.9, composition: 0.8, subjectVisibility: 0.7, cameraMovement: 0.4, sportsActivity: 0.1 },
      { id: 'sports', sourceStartMs: 10000, sourceEndMs: 14000, stability: 0.7, sharpness: 0.9, exposure: 0.8, composition: 0.7, subjectVisibility: 0.9, cameraMovement: 0.9, sportsActivity: 1 }
    ];
    const ranked = rankDroneSegments(segments, 'sports-action', { limit: 5 });
    expect(ranked.map(segment => segment.id)).toContain('sports');
    expect(ranked.some(segment => segment.id === 'a-overlap')).toBe(false);
    expect(ranked.every(segment => segment.evidence === 'local-measurements')).toBe(true);
  });

  it('does not place segments outside their original source timestamps', () => {
    expect(() => rankDroneSegments([
      { id: 'bad', sourceStartMs: 5000, sourceEndMs: 4000, stability: 1, sharpness: 1, exposure: 1, composition: 1, subjectVisibility: 1, cameraMovement: 1, sportsActivity: 1 }
    ], 'best-moments')).toThrow('Invalid source segment');
  });
});
