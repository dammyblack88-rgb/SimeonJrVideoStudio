import { useId, useRef, useState } from 'react';

import { DroneShotRescueWorkspace } from '../../components/workspace/DroneShotRescueWorkspace';
import type { TimelineEditorController } from './useTimelineEditor';

export function DroneEditorHost({ editor, locked }: { readonly editor: TimelineEditorController; readonly locked: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const project = editor.project;
  const trackId = project?.timeline.tracks.find(track => track.kind === 'video')?.id ?? '';
  const live = useRef({ open, locked, projectId: project?.id, trackId, atMs: editor.playheadMs });
  live.current = { open, locked, projectId: project?.id, trackId, atMs: editor.playheadMs };
  if (!project) return null;

  return (
    <section className="drone-editor-host" data-open={open && !locked} aria-label="Drone Shot Rescue" tabIndex={open && !locked ? 0 : -1} id="drone-editor-host">
      <button type="button" disabled={locked} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(value => !value)}>
        Drone Shot Rescue
      </button>
      {open && !locked && (
        <div id={panelId}>
          {!trackId && <p role="status">Add a video track before inserting a rescued clip.</p>}
          <DroneShotRescueWorkspace
            projectId={project.id}
            assets={project.assets}
            trackId={trackId}
            atMs={editor.playheadMs}
            onApproveTreatment={(operations, source) => {
              const current = live.current;
              if (!current.open || current.locked || current.projectId !== project.id || current.trackId !== trackId ||
                current.atMs !== editor.playheadMs) return;
              editor.applyEditingOperations(operations);
            }}
          />
        </div>
      )}
    </section>
  );
}
