import Dexie, { type Table } from 'dexie';
import type {
  AiReportRecord,
  AppSettings,
  Plot,
  SoilSample,
  UserProfile,
} from '@/types/soil';

export class SoilAtlasDatabase extends Dexie {
  plots!: Table<Plot, string>;
  samples!: Table<SoilSample, string>;
  aiReports!: Table<AiReportRecord, string>;
  settings!: Table<AppSettings, string>;
  users!: Table<UserProfile, string>;

  constructor() {
    super('soilatlas_db_v1');

    this.version(1).stores({
      plots: 'id, name, regionKey, updatedAt',
      samples: 'id, plotId, sampleNumber, collectedAt, updatedAt, syncStatus',
      aiReports: 'id, plotId, sampleId, createdAt',
      settings: 'id',
    });

    this.version(2).stores({
      plots: 'id, userId, name, regionKey, updatedAt',
      samples: 'id, plotId, userId, sampleNumber, collectedAt, updatedAt, syncStatus',
      aiReports: 'id, plotId, sampleId, createdAt',
      settings: 'id',
      users: 'id, &email, mode, createdAt',
    });
  }
}

export const soilDb = new SoilAtlasDatabase();
