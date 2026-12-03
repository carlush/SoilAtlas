import Dexie, { type Table } from 'dexie';
import type { AiReportRecord, AppSettings, Plot, SoilSample } from '@/types/soil';

export class SoilAtlasDatabase extends Dexie {
  plots!: Table<Plot, string>;
  samples!: Table<SoilSample, string>;
  aiReports!: Table<AiReportRecord, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('soilatlas_db_v1');

    this.version(1).stores({
      plots: 'id, name, regionKey, updatedAt',
      samples: 'id, plotId, sampleNumber, collectedAt, updatedAt, syncStatus',
      aiReports: 'id, plotId, sampleId, createdAt',
      settings: 'id',
    });
  }
}

export const soilDb = new SoilAtlasDatabase();
