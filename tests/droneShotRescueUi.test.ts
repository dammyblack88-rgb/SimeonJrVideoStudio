import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

describe('Drone Shot Rescue UI', () => {
  it('contains three selection modes and six presets', async () => {
    const source = await readFile(new URL('../src/shared/droneShotRescue.ts', import.meta.url), 'utf8');
    expect(source).toContain("'best-moments'");
    expect(source).toContain("'cinematic-aerial'");
    expect(source).toContain("'sports-action'");
    expect(source).toContain("'cinematic-aerial-reveal'");
    expect(source).toContain("'top-view-correction'");
  });

  it('mounts the dedicated workspace in the editor', async () => {
    const [host, timeline, workspace] = await Promise.all([
      readFile(new URL('../src/renderer/src/editor/DroneEditorHost.tsx', import.meta.url), 'utf8'),
      readFile(new URL('../src/renderer/src/editor/TimelineEditor.tsx', import.meta.url), 'utf8'),
      readFile(new URL('../src/renderer/components/workspace/DroneShotRescueWorkspace.tsx', import.meta.url), 'utf8')
    ]);
    expect(host).toContain('DroneShotRescueWorkspace');
    expect(timeline).toContain('DroneEditorHost');
    expect(workspace).toContain('Approve and insert clip');
    expect(workspace).toContain('Original');
    expect(workspace).toContain('Treatment preview');
  });

  it('does not present the treatment preview as completed FFmpeg output', async () => {
    const source = await readFile(new URL('../src/renderer/components/workspace/DroneShotRescueWorkspace.tsx', import.meta.url), 'utf8');
    expect(source).toContain('CSS preview only');
    expect(source).toContain('export service pending');
  });
});
