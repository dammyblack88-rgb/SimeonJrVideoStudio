import type { DroneRescueTreatment } from './droneShotRescue';

export const DRONE_RESCUE_CHANNELS = {
  runtime: 'drone-rescue:runtime',
  start: 'drone-rescue:start',
  get: 'drone-rescue:get',
  cancel: 'drone-rescue:cancel'
} as const;

export type DroneRescueStartInput = {
  readonly projectId: string;
  readonly assetId: string;
  readonly sourceStartMs: number;
  readonly sourceEndMs: number;
  readonly treatment: DroneRescueTreatment;
};

export type DroneRescueRuntime = {
  readonly available: boolean;
  readonly reason?: string;
};

export type DroneRescueJob = DroneRescueStartInput & {
  readonly id: string;
  readonly status: 'running' | 'completed' | 'failed' | 'cancelled';
  readonly progress: number;
  readonly outputFileName?: string;
  readonly error?: 'runtime-unavailable' | 'invalid-media' | 'resource-limit' | 'cancelled';
};
