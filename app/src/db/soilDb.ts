import Dexie, { type Table } from 'dexie';
import type {
  AiReportRecord,
  AppSettings,
  CropRotationEntry,
  Plot,
  SoilSample,
  UserProfile,
} from '@/types/soil';

export class SoilAtlasDatabase extends Dexie {
  plots!: Table<Plot, string>;
  samples!: Table<SoilSample, string>;
  cropRotations!: Table<CropRotationEntry, string>;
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

    this.version(3)
      .stores({
        plots: 'id, userId, name, regionKey, updatedAt',
        samples: 'id, plotId, userId, sampleNumber, collectedAt, updatedAt, syncStatus',
        aiReports: 'id, plotId, userId, sampleId, createdAt',
        settings: 'id',
        users: 'id, &email, mode, createdAt',
      })
      .upgrade(async (tx) => {
        const settingsTable = tx.table<AppSettings, string>('settings');
        const current = await settingsTable.get('default');
        if (current) {
          await settingsTable.update('default', {
            navLayout: current.navLayout ?? 'auto',
            compactMode: current.compactMode ?? false,
            defaultAreaUnit: current.defaultAreaUnit ?? 'sotka',
            showMascotButton: current.showMascotButton ?? true,
          });
        }
      });

    this.version(4)
      .stores({
        plots: 'id, userId, name, regionKey, updatedAt',
        samples: 'id, plotId, userId, sampleNumber, collectedAt, updatedAt, syncStatus',
        aiReports: 'id, plotId, userId, sampleId, createdAt',
        settings: 'id',
        users: 'id, &email, mode, createdAt',
      })
      .upgrade(async (tx) => {
        const settingsTable = tx.table<AppSettings, string>('settings');
        const current = await settingsTable.get('default');
        if (current) {
          const shouldSwitchToCloud =
            !current.aiModeManualOffline &&
            (current.aiProvider !== 'offline' || !current.aiApiKey?.trim());
          await settingsTable.update('default', {
            aiProvider: shouldSwitchToCloud ? 'gemini' : current.aiProvider,
            aiModel: 'gemini-4-hydrogen',
            aiApiKey: '',
            aiBaseUrl: '',
          });
        }
      });

    this.version(5)
      .stores({
        plots: 'id, userId, name, regionKey, updatedAt',
        samples: 'id, plotId, userId, sampleNumber, collectedAt, updatedAt, syncStatus',
        aiReports: 'id, plotId, userId, sampleId, createdAt',
        settings: 'id',
        users: 'id, &email, mode, createdAt',
      })
      .upgrade(async (tx) => {
        const settingsTable = tx.table<AppSettings, string>('settings');
        const current = await settingsTable.get('default');
        if (current && !current.aiMode) {
          const isManualOffline =
            current.aiProvider === 'offline' && Boolean(current.aiModeManualOffline);
          await settingsTable.update('default', {
            aiMode: isManualOffline ? 'light' : 'medium',
          });
        }
      });

    this.version(6).stores({
      plots: 'id, userId, name, regionKey, updatedAt',
      samples: 'id, plotId, userId, sampleNumber, collectedAt, updatedAt, syncStatus',
      cropRotations: 'id, plotId, userId, year, updatedAt, syncStatus',
      aiReports: 'id, plotId, userId, sampleId, createdAt',
      settings: 'id',
      users: 'id, &email, mode, createdAt',
    });
  }
}

export const soilDb = new SoilAtlasDatabase();
