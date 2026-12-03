import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { soilDb } from '@/db/soilDb';
import { DEMO_PLOT_ID, ensureSeedData, restoreSamarskyDemo } from '@/db/seedSamarsky';
import type { AppSettings, Plot, SoilSample } from '@/types/soil';

export function useSoilStore() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    ensureSeedData()
      .then(() => {
        if (mounted) setReady(true);
      })
      .catch((err) => {
        console.error('Failed to initialize local SoilAtlas IndexedDB:', err);
        if (mounted) setReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const plots = useLiveQuery(() => soilDb.plots.orderBy('updatedAt').reverse().toArray(), [], [] as Plot[]);
  const settings = useLiveQuery(() => soilDb.settings.get('default'), [], undefined as AppSettings | undefined);

  const activePlotId = settings?.activePlotId || plots[0]?.id || DEMO_PLOT_ID;
  const activePlot = plots.find((p) => p.id === activePlotId) ?? plots[0] ?? null;

  const samples = useLiveQuery(
    () =>
      activePlotId
        ? soilDb.samples.where('plotId').equals(activePlotId).sortBy('sampleNumber')
        : Promise.resolve([] as SoilSample[]),
    [activePlotId],
    [] as SoilSample[],
  );

  const setActivePlotId = useCallback(async (plotId: string) => {
    await soilDb.settings.update('default', { activePlotId: plotId });
  }, []);

  const createPlot = useCallback(
    async (input: Pick<Plot, 'name' | 'locationLabel' | 'areaHa' | 'regionKey' | 'description'>) => {
      const now = new Date().toISOString();
      const id = `plot-${Date.now()}`;
      const plot: Plot = {
        id,
        ...input,
        createdAt: now,
        updatedAt: now,
      };
      await soilDb.plots.put(plot);
      await soilDb.settings.update('default', { activePlotId: id });
      return plot;
    },
    [],
  );

  const resetDemo = useCallback(async () => {
    await restoreSamarskyDemo();
  }, []);

  return {
    ready,
    plots,
    activePlot,
    activePlotId,
    samples,
    settings,
    setActivePlotId,
    createPlot,
    resetDemo,
  };
}
