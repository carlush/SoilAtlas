import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { soilDb } from '@/db/soilDb';
import { ensureSeedData, restoreSamarskyDemo } from '@/db/seedSamarsky';
import { ensureWebGuestSession } from '@/services/authStore';
import { savePlotCoordinates } from '@/services/geolocation';
import { isNativePlatform } from '@/services/supabaseClient';
import { notifyAppToast } from '@/services/appNotifications';
import { syncWithSupabase, triggerBackgroundSupabaseSync } from '@/services/supabaseSync';
import { formatDetailedError } from '@/utils/errorFormat';
import type {
  AppSettings,
  CropRotationEntry,
  Plot,
  SoilSample,
  UserProfile,
} from '@/types/soil';

export function useSoilStore() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await ensureSeedData();
      if (!isNativePlatform()) {
        await ensureWebGuestSession();
      } else {
        await syncWithSupabase().catch((err) => {
          notifyAppToast(
            'err',
            `Синхронизация при запуске: ${formatDetailedError(err)}`,
          );
        });
      }
      if (mounted) setReady(true);
    })().catch((err) => {
      console.error('Failed to initialize local SoilAtlas IndexedDB:', err);
      notifyAppToast(
        'err',
        `Ошибка инициализации локальной базы IndexedDB: ${formatDetailedError(err)}`,
      );
      if (mounted) setReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const plots = useLiveQuery(
    () => soilDb.plots.orderBy('updatedAt').reverse().toArray(),
    [],
    [] as Plot[],
  );
  const settings = useLiveQuery(
    () => soilDb.settings.get('default'),
    [],
    undefined as AppSettings | undefined,
  );

  const activeUserId = settings?.activeUserId;
  const activeUser = useLiveQuery(
    async (): Promise<UserProfile | null | undefined> => {
      if (!settings) return undefined;
      if (!settings.activeUserId) return null;
      return (await soilDb.users.get(settings.activeUserId)) ?? null;
    },
    [settings?.activeUserId, settings === undefined],
    undefined as UserProfile | null | undefined,
  );

  const activePlotId = settings?.activePlotId || plots[0]?.id || '';
  const activePlot = plots.find((p) => p.id === activePlotId) ?? plots[0] ?? null;

  const samples = useLiveQuery(
    () =>
      activePlotId
        ? soilDb.samples.where('plotId').equals(activePlotId).sortBy('sampleNumber')
        : Promise.resolve([] as SoilSample[]),
    [activePlotId],
    [] as SoilSample[],
  );

  const cropRotations = useLiveQuery(
    () =>
      activePlotId
        ? soilDb.cropRotations
            .where('plotId')
            .equals(activePlotId)
            .toArray()
            .then((rows) =>
              rows.sort((a, b) => b.year - a.year || b.updatedAt.localeCompare(a.updatedAt)),
            )
        : Promise.resolve([] as CropRotationEntry[]),
    [activePlotId],
    [] as CropRotationEntry[],
  );

  const setActivePlotId = useCallback(async (plotId: string) => {
    await soilDb.settings.update('default', { activePlotId: plotId });
  }, []);

  const createPlot = useCallback(
    async (
      input: Pick<Plot, 'name' | 'locationLabel' | 'areaHa' | 'regionKey' | 'description'> & {
        centerLat?: number;
        centerLon?: number;
      },
    ) => {
      const { centerLat, centerLon, ...plotFields } = input;
      const now = new Date().toISOString();
      const id = `plot-${Date.now()}`;
      const curSettings = await soilDb.settings.get('default');
      const plot: Plot = {
        id,
        userId: curSettings?.activeUserId,
        ...plotFields,
        createdAt: now,
        updatedAt: now,
      };
      await soilDb.plots.put(plot);
      if (typeof centerLat === 'number' && typeof centerLon === 'number') {
        savePlotCoordinates(id, centerLat, centerLon);
      }
      await soilDb.settings.update('default', { activePlotId: id });
      triggerBackgroundSupabaseSync();
      return plot;
    },
    [],
  );

  const resetDemo = useCallback(async () => {
    const curSettings = await soilDb.settings.get('default');
    await restoreSamarskyDemo(curSettings?.activeUserId);
    triggerBackgroundSupabaseSync();
  }, []);

  return {
    ready,
    plots,
    activePlot,
    activePlotId,
    samples,
    cropRotations,
    settings,
    activeUser,
    activeUserId,
    setActivePlotId,
    createPlot,
    resetDemo,
  };
}
