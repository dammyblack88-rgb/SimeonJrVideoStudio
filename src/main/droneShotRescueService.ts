import { randomUUID } from 'node:crypto';
import { mkdir, rm, stat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';

import { discoverFfmpeg } from './ffmpegDiscovery';
import { localProcesses } from './localProcesses';
import { ReaProcessError, runReaProcess } from './reaVideoAnalysisProcess';
import { compileDroneFFmpegFilters, validateDroneTreatment } from '../shared/droneShotRescue';
import type { DroneRescueJob, DroneRescueStartInput } from '../shared/droneShotRescueJob';

type Source = { readonly kind: string; readonly path: string };

export class DroneShotRescueService {
  private readonly jobs = new Map<string, DroneRescueJob>();
  private readonly controllers = new Map<string, AbortController>();
  private readonly active = new Set<Promise<void>>();

  constructor(
    private readonly outputRoot: string,
    private readonly resolveSource: (input: { readonly projectId: string; readonly assetId: string }) => Promise<Source>,
    private readonly discover = discoverFfmpeg
  ) {}

  async runtime(): Promise<{ readonly available: boolean; readonly reason?: string }> {
    const result = await this.discover();
    return result.kind === 'unavailable'
      ? { available: false, reason: result.reason }
      : { available: true };
  }

  start(raw: unknown): DroneRescueJob {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid Drone Shot Rescue request.');
    const value = raw as Record<string, unknown>;
    if (!this.hasValidIds(value.projectId, value.assetId) ||
      !Number.isSafeInteger(value.sourceStartMs) || !Number.isSafeInteger(value.sourceEndMs) ||
      (value.sourceStartMs as number) < 0 || (value.sourceEndMs as number) <= (value.sourceStartMs as number) ||
      !value.treatment || typeof value.treatment !== 'object') {
      throw new Error('Choose a valid source range and treatment.');
    }
    const treatment = validateDroneTreatment(value.treatment as Parameters<typeof validateDroneTreatment>[0]);
    const input: DroneRescueStartInput = {
      projectId: value.projectId as string,
      assetId: value.assetId as string,
      sourceStartMs: value.sourceStartMs as number,
      sourceEndMs: value.sourceEndMs as number,
      treatment
    };
    const id = randomUUID();
    const controller = new AbortController();
    const job: DroneRescueJob = { ...input, id, status: 'running', progress: 0 };
    this.jobs.set(id, job);
    this.controllers.set(id, controller);
    const task = this.render(job, controller.signal);
    this.active.add(task);
    void task.finally(() => this.active.delete(task));
    return structuredClone(job);
  }

  get(id: string): DroneRescueJob {
    const job = this.jobs.get(id);
    if (!job) throw new Error('Unknown Drone Shot Rescue job.');
    return structuredClone(job);
  }

  cancel(id: string): DroneRescueJob {
    const job = this.jobs.get(id);
    if (!job) throw new Error('Unknown Drone Shot Rescue job.');
    const controller = this.controllers.get(id);
    if (controller) controller.abort();
    return this.get(id);
  }

  async dispose(): Promise<void> {
    for (const controller of this.controllers.values()) controller.abort();
    await Promise.allSettled(this.active);
  }

  private hasValidIds(projectId: unknown, assetId: unknown): boolean {
    return typeof projectId === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(projectId) &&
      typeof assetId === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(assetId);
  }

  private async render(job: DroneRescueJob, signal: AbortSignal): Promise<void> {
    let workDirectory = '';
    try {
      const runtime = await this.discover();
      if (runtime.kind === 'unavailable') throw new ReaProcessError('runtime-unavailable');
      const source = await this.resolveSource(job);
      if (source.kind !== 'video' || !isAbsolute(source.path) || !(await stat(source.path)).isFile()) {
        throw new ReaProcessError('invalid-media');
      }

      await mkdir(this.outputRoot, { recursive: true });
      workDirectory = join(this.outputRoot, `.drone-${job.id}`);
      await mkdir(workDirectory, { recursive: true });
      const transformPath = join(workDirectory, 'stabilization.trf');
      const outputName = `drone-rescue-${job.id}.mp4`;
      const outputPath = join(this.outputRoot, outputName);
      const durationSec = (job.sourceEndMs - job.sourceStartMs) / 1000;
      const startSec = job.sourceStartMs / 1000;

      this.jobs.set(job.id, { ...job, progress: 0.15 });
      if (job.treatment.stabilize) {
        await runReaProcess(runtime.executablePath, [
          '-nostdin', '-hide_banner', '-loglevel', 'error',
          '-i', source.path, '-ss', String(startSec), '-t', String(durationSec),
          '-vf', 'vidstabdetect=shakiness=5:accuracy=9:result=' + transformPath.replace(/\\/g, '/'),
          '-an', '-f', 'null', '-'
        ], signal);
        this.jobs.set(job.id, { ...job, progress: 0.55 });
      }

      const filters = compileDroneFFmpegFilters(job.treatment, job.treatment.stabilize ? transformPath : undefined);
      await runReaProcess(runtime.executablePath, [
        '-nostdin', '-hide_banner', '-loglevel', 'error',
        '-i', source.path, '-ss', String(startSec), '-t', String(durationSec),
        '-map', '0:v:0', '-map', '0:a?',
        '-vf', filters.join(','),
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart', '-y', outputPath
      ], signal);

      if (signal.aborted) throw new ReaProcessError('cancelled');
      const output = await stat(outputPath);
      if (!output.isFile() || output.size <= 0) throw new ReaProcessError('invalid-media');
      this.jobs.set(job.id, { ...job, status: 'completed', progress: 1, outputFileName: outputName });
    } catch (error) {
      const kind = signal.aborted ? 'cancelled'
        : error instanceof ReaProcessError ? error.kind : 'invalid-media';
      this.jobs.set(job.id, {
        ...job,
        status: kind === 'cancelled' ? 'cancelled' : 'failed',
        progress: kind === 'cancelled' ? job.progress : 0,
        ...(kind === 'cancelled' ? {} : { error: kind })
      });
    } finally {
      this.controllers.delete(job.id);
      if (workDirectory) await rm(workDirectory, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
