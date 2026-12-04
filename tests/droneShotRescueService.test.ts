import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { DroneShotRescueService } from '../src/main/droneShotRescueService';
import { DRONE_RESCUE_CHANNELS } from '../src/shared/droneShotRescueJob';

const cleanup: string[] = [];

afterEach(async () => {
  await Promise.all(cleanup.splice(0).map(path => rm(path, { recursive: true, force: true })));
});

describe('Drone Shot Rescue service', () => {
  it('declares bounded start/get/cancel IPC channels', () => {
    expect(DRONE_RESCUE_CHANNELS).toEqual({
      runtime: 'drone-rescue:runtime',
      start: 'drone-rescue:start',
      get: 'drone-rescue:get',
      cancel: 'drone-rescue:cancel'
    });
  });

  it('reports unavailable FFmpeg honestly', async () => {
    const root = await mkdtemp(join(tmpdir(), 'drone-rescue-test-'));
    cleanup.push(root);
    const service = new DroneShotRescueService(root, async () => {
      throw new Error('unused');
    }, async () => ({ kind: 'unavailable', reason: 'FFmpeg was not found.' }));

    await expect(service.runtime()).resolves.toEqual({
      available: false,
      reason: 'FFmpeg was not found.'
    });
  });

  it('rejects invalid source ranges and treatment values', () => {
    const service = new DroneShotRescueService('/tmp/drone-rescue-test', async () => {
      throw new Error('unused');
    });

    expect(() => service.start({
      projectId: 'project-1',
      assetId: 'asset-1',
      sourceStartMs: 5000,
      sourceEndMs: 4000,
      treatment: { stabilize: false, rotationDegrees: 0, scale: 1, crop: null, speed: 1, perspective: null }
    })).toThrow('valid source range');

    expect(() => service.start({
      projectId: 'project-1',
      assetId: 'asset-1',
      sourceStartMs: 0,
      sourceEndMs: 4000,
      treatment: { stabilize: false, rotationDegrees: 361, scale: 1, crop: null, speed: 1, perspective: null }
    })).toThrow('Rotation');
  });
});
