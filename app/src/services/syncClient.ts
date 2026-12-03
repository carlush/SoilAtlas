import { soilDb } from '@/db/soilDb';
import type { Plot, SoilSample } from '@/types/soil';

export interface SyncResponse {
  syncedAt: string;
  plots: Plot[];
  samples: SoilSample[];
}

export async function syncWithServer(serverUrl: string): Promise<{
  pushedPlots: number;
  pushedSamples: number;
  pulledSamples: number;
}> {
  const cleanBase = serverUrl.trim().replace(/\/+$/, '');
  if (!cleanBase) {
    throw new Error('Укажите URL сервера синхронизации.');
  }

  const [localPlots, localSamples] = await Promise.all([
    soilDb.plots.toArray(),
    soilDb.samples.toArray(),
  ]);

  const res = await fetch(`${cleanBase}/api/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      plots: localPlots,
      samples: localSamples.map((s) => ({ ...s, syncStatus: 'synced' })),
    }),
  });

  if (!res.ok) {
    throw new Error(`Сервер синхронизации ответил со статусом ${res.status}`);
  }

  const payload = (await res.json()) as SyncResponse;

  await soilDb.transaction('rw', soilDb.plots, soilDb.samples, soilDb.settings, async () => {
    if (Array.isArray(payload.plots) && payload.plots.length > 0) {
      await soilDb.plots.bulkPut(payload.plots);
    }
    if (Array.isArray(payload.samples) && payload.samples.length > 0) {
      await soilDb.samples.bulkPut(
        payload.samples.map((s) => ({ ...s, syncStatus: 'synced' })),
      );
    }
    await soilDb.settings.update('default', {
      lastSyncAt: payload.syncedAt || new Date().toISOString(),
    });
  });

  return {
    pushedPlots: localPlots.length,
    pushedSamples: localSamples.length,
    pulledSamples: payload.samples?.length ?? 0,
  };
}
