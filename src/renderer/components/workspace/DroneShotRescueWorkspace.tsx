import { useEffect, useState, type CSSProperties, type ReactElement } from 'react';

import { Button, Input } from '../ui';
import {
  DRONE_RESCUE_PRESET_IDS,
  DRONE_RESCUE_SELECTION_MODES,
  applyDronePreset,
  validateDroneTreatment,
  type DroneRescuePresetId,
  type DroneRescueSelectionMode,
  type DroneRescueTreatment
} from '../../../shared/droneShotRescue';
import type { MediaAsset } from '../../../shared/timelineTypes';
import type { DroneRescueJob } from '../../../shared/droneShotRescueJob';
import { SourceMediaPreview } from '../../src/editor/SourceMediaPreview';
import './drone-shot-rescue.css';

export type DroneShotRescueWorkspaceProps = {
  readonly projectId: string;
  readonly assets: readonly MediaAsset[];
  readonly trackId: string;
  readonly atMs: number;
  readonly onApproveTreatment: (operations: readonly unknown[], source: { readonly assetId: string; readonly startMs: number; readonly endMs: number }) => void;
};

const PRESET_LABELS: Readonly<Record<DroneRescuePresetId, string>> = {
  'cinematic-aerial-reveal': 'Cinematic Aerial Reveal',
  'smooth-overhead': 'Smooth Overhead',
  'sports-field-flyover': 'Sports Field Flyover',
  'slow-cinematic-orbit': 'Slow Cinematic Orbit',
  'wide-establishing-shot': 'Wide Establishing Shot',
  'top-view-correction': 'Top-View Correction'
};

const MODE_LABELS: Readonly<Record<DroneRescueSelectionMode, string>> = {
  'best-moments': 'BEST MOMENTS',
  'cinematic-aerial': 'CINEMATIC AERIAL',
  'sports-action': 'SPORTS ACTION'
};

export function DroneShotRescueWorkspace({
  projectId,
  assets,
  trackId,
  atMs,
  onApproveTreatment
}: DroneShotRescueWorkspaceProps): ReactElement {
  const videos = assets.filter(asset => asset.kind === 'video');
  const [assetId, setAssetId] = useState('');
  const [presetId, setPresetId] = useState<DroneRescuePresetId>('cinematic-aerial-reveal');
  const [mode, setMode] = useState<DroneRescueSelectionMode>('best-moments');
  const [startSec, setStartSec] = useState('0');
  const [endSec, setEndSec] = useState('0');
  const [error, setError] = useState('');
  const [job, setJob] = useState<DroneRescueJob>();
  const [startingRender, setStartingRender] = useState(false);
  const [treatment, setTreatment] = useState<DroneRescueTreatment>(() => applyDronePreset('cinematic-aerial-reveal'));

  const asset = videos.find(item => item.id === assetId) ?? null;
  const durationSec = asset?.metadata?.durationMs ? asset.metadata.durationMs / 1000 : 0;

  useEffect(() => {
    setStartSec('0');
    setEndSec(durationSec > 0 ? String(Number(durationSec.toFixed(3))) : '0');
  }, [assetId, durationSec]);

  useEffect(() => {
    setTreatment(applyDronePreset(presetId));
  }, [presetId]);

  useEffect(() => {
    if (!job || job.status !== 'running') return;
    let active = true;
    const timer = window.setInterval(() => {
      void window.videoTool.droneRescueGet({ jobId: job.id }).then(result => {
        if (active && result.ok) setJob(result.value);
      }).catch(() => {
        if (active) setError('Drone treatment status is unavailable.');
      });
    }, 500);
    return () => { active = false; window.clearInterval(timer); };
  }, [job?.id, job?.status]);

  const startRender = async (): Promise<void> => {
    if (!asset) return;
    const startMs = Math.round(Number(startSec) * 1000);
    const endMs = Math.round(Number(endSec) * 1000);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < 0 || endMs <= startMs ||
      endMs > (asset.metadata?.durationMs ?? 0)) {
      setError('Choose a valid source range inside the original recording.');
      return;
    }
    setStartingRender(true);
    setError('');
    try {
      const result = await window.videoTool.droneRescueStart({
        projectId,
        assetId: asset.id,
        sourceStartMs: startMs,
        sourceEndMs: endMs,
        treatment
      });
      if (result.ok) setJob(result.value);
      else setError(result.error.message);
    } catch {
      setError('The real FFmpeg treatment could not be started.');
    } finally {
      setStartingRender(false);
    }
  };

  const cancelRender = async (): Promise<void> => {
    if (!job || job.status !== 'running') return;
    try {
      const result = await window.videoTool.droneRescueCancel({ jobId: job.id });
      if (result.ok) setJob(result.value);
    } catch {
      setError('The Drone Shot Rescue cancellation request failed.');
    }
  };

  const updateTreatment = (changes: Partial<DroneRescueTreatment>): void => {
    try {
      setTreatment(validateDroneTreatment({ ...treatment, ...changes }));
      setError('');
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Invalid treatment.');
    }
  };

  const approve = (): void => {
    const startMs = Math.round(Number(startSec) * 1000);
    const endMs = Math.round(Number(endSec) * 1000);
    if (!asset || !trackId || !Number.isFinite(startMs) || !Number.isFinite(endMs) ||
      startMs < 0 || endMs <= startMs || endMs > (asset.metadata?.durationMs ?? 0)) {
      setError('Choose a valid source range inside the original recording.');
      return;
    }
    try {
      validateDroneTreatment(treatment);
      const clipId = `drone-${crypto.randomUUID()}`;
      onApproveTreatment([
        {
          action: 'clip.add',
          id: clipId,
          assetId: asset.id,
          trackId,
          startMs: atMs,
          sourceStartMs: startMs,
          sourceEndMs: endMs
        },
        {
          action: 'clip.effects',
          clipId,
          effects: { scale: treatment.scale, rotation: treatment.rotationDegrees, speed: treatment.speed }
        }
      ], { assetId: asset.id, startMs, endMs });
      setError('');
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Treatment could not be approved.');
    }
  };

  return (
    <section className="drone-rescue" aria-label="Drone Shot Rescue">
      <header className="drone-rescue__header">
        <div>
          <p className="section-kicker">Drone Shot Rescue</p>
          <h2>Rescue fake drone and overhead footage</h2>
        </div>
        <div className="drone-rescue__source-badge">Original source is preserved</div>
      </header>

      <p className="drone-rescue__scope">
        This workspace improves phone-recorded footage geometrically and cinematically. It does not
        invent missing aerial perspective or reconstruct information absent from the recording.
      </p>

      <div className="drone-rescue__controls">
        <label>
          Source recording
          <select value={assetId} onChange={event => setAssetId(event.target.value)}>
            <option value="">Choose imported video</option>
            {videos.map(item => <option key={item.id} value={item.id}>{item.displayName}</option>)}
          </select>
        </label>

        <label>
          Selection mode
          <select value={mode} onChange={event => setMode(event.target.value as DroneRescueSelectionMode)}>
            {DRONE_RESCUE_SELECTION_MODES.map(item => <option key={item} value={item}>{MODE_LABELS[item]}</option>)}
          </select>
        </label>

        <label>
          Treatment preset
          <select value={presetId} onChange={event => setPresetId(event.target.value as DroneRescuePresetId)}>
            {DRONE_RESCUE_PRESET_IDS.map(item => <option key={item} value={item}>{PRESET_LABELS[item]}</option>)}
          </select>
        </label>
      </div>

      {asset && <div className="drone-rescue__comparison">
        <div className="drone-rescue__preview">
          <h3>Original</h3>
          <SourceMediaPreview projectId={projectId} assets={[asset]} selectedAssetId={asset.id} active />
        </div>
        <div className="drone-rescue__preview drone-rescue__preview--treatment">
          <h3>Treatment preview</h3>
          <div
            className="drone-rescue__treatment-picture"
            style={{
              '--drone-scale': treatment.scale,
              '--drone-rotation': `${treatment.rotationDegrees}deg`
            } as CSSProperties}
          >
            <SourceMediaPreview projectId={projectId} assets={[asset]} selectedAssetId={asset.id} active={false} />
          </div>
          <p>CSS preview only — final output is FFmpeg render pending.</p>
        </div>
      </div>}

      <div className="drone-rescue__edit-grid">
        <fieldset>
          <legend>Source range</legend>
          <label>Start seconds<Input type="number" min="0" step="0.001" value={startSec} onChange={event => setStartSec(event.target.value)} /></label>
          <label>End seconds<Input type="number" min="0" step="0.001" value={endSec} onChange={event => setEndSec(event.target.value)} /></label>
        </fieldset>

        <fieldset>
          <legend>Picture treatment</legend>
          <label><input type="checkbox" checked={treatment.stabilize} onChange={event => updateTreatment({ stabilize: event.target.checked })} /> Stabilise (FFmpeg vidstab; export service pending)</label>
          <label>Rotation <Input type="number" min="0" max="360" step="1" value={treatment.rotationDegrees} onChange={event => updateTreatment({ rotationDegrees: Number(event.target.value) })} /></label>
          <label>Scale <Input type="number" min="0.25" max="4" step="0.01" value={treatment.scale} onChange={event => updateTreatment({ scale: Number(event.target.value) })} /></label>
          <label>Speed <Input type="number" min="0.25" max="4" step="0.05" value={treatment.speed} onChange={event => updateTreatment({ speed: Number(event.target.value) })} /></label>
        </fieldset>
      </div>

      {error && <p role="alert" className="drone-rescue__error">{error}</p>}
      {job && <p role="status">
        FFmpeg treatment: {job.status}
        {job.status === 'running' ? ` · ${Math.round(job.progress * 100)}%` : ''}
        {job.outputFileName ? ` · ${job.outputFileName}` : ''}
        {job.error ? ` · ${job.error}` : ''}
      </p>}
      <div className="drone-rescue__actions">
        <Button variant="ghost" disabled={!asset} onClick={() => setPresetId('cinematic-aerial-reveal')}>Reset</Button>
        <Button variant="default" disabled={!asset || startingRender || job?.status === 'running'} onClick={() => void startRender()}>
          Render real FFmpeg treatment
        </Button>
        {job?.status === 'running' && <Button variant="ghost" onClick={() => void cancelRender()}>Cancel render</Button>}
        <Button variant="primary" disabled={!asset || !trackId} onClick={approve}>Approve and insert clip</Button>
      </div>
    </section>
  );
}
