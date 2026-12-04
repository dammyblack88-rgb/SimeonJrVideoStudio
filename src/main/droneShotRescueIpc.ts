import type { BrowserWindow, IpcMain, IpcMainInvokeEvent } from 'electron';

import { fail, ok } from './ipcResponses';
import { DRONE_RESCUE_CHANNELS } from '../shared/droneShotRescueJob';
import type { DroneShotRescueService } from './droneShotRescueService';

export function registerDroneShotRescueIpc({ service, ipcMain, getOwnWindow }: {
  service: Pick<DroneShotRescueService, 'runtime' | 'start' | 'get' | 'cancel'>;
  ipcMain: Pick<IpcMain, 'handle'>;
  getOwnWindow: () => BrowserWindow | null;
}) {
  for (const action of ['runtime', 'start', 'get', 'cancel'] as const) {
    ipcMain.handle(DRONE_RESCUE_CHANNELS[action], async (event: IpcMainInvokeEvent, payload: unknown) => {
      try {
        const own = getOwnWindow();
        if (!own || own.isDestroyed() || own.webContents.isDestroyed() || event.sender !== own.webContents ||
          !event.senderFrame || event.senderFrame !== own.webContents.mainFrame) {
          return fail('PERMISSION_DENIED', 'Drone Shot Rescue access denied.');
        }
      } catch {
        return fail('PERMISSION_DENIED', 'Drone Shot Rescue access denied.');
      }
      try {
        if (action === 'runtime') return ok(await service.runtime());
        if (action === 'start') return ok(service.start(payload));
        if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
          Object.keys(payload).length !== 1 || !('jobId' in payload) || typeof payload.jobId !== 'string') {
          return fail('INVALID_INPUT', 'Choose a Drone Shot Rescue job.');
        }
        return ok(service[action](payload.jobId));
      } catch (error) {
        return fail('INVALID_INPUT', error instanceof Error ? error.message : 'Drone Shot Rescue request failed.');
      }
    });
  }
}
