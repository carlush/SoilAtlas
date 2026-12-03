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

  const settings = await soilDb.settings.get('default');
  const activeUser = settings?.activeUserId
    ? await soilDb.users.get(settings.activeUserId)
    : undefined;

  if (!activeUser?.jwtToken) {
    throw new Error(
      'Для синхронизации с сервером войдите в серверный аккаунт (гостевой/локальный режим работает без сервера).',
    );
  }

  const [localPlots, localSamples] = await Promise.all([
    soilDb.plots.toArray(),
    soilDb.samples.toArray(),
  ]);

  const res = await fetch(`${cleanBase}/api/sync`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${activeUser.jwtToken}`,
    },
    body: JSON.stringify({
      plots: localPlots,
      samples: localSamples.map((s) => ({ ...s, syncStatus: 'synced' })),
    }),
  });

  if (res.status === 401) {
    throw new Error('Сессия сервера истекла — выполните вход заново.');
  }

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
