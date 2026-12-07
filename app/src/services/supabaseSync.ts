import { soilDb } from '@/db/soilDb';
import { notifyAppToast } from '@/services/appNotifications';
import { supabase } from '@/services/supabaseClient';
import { formatDetailedError } from '@/utils/errorFormat';
import type {
  AiReportRecord,
  AppSettings,
  ExperienceLevel,
  Plot,
  SoilSample,
  UserProfile,
} from '@/types/soil';

interface SupabaseProfileRow {
  id: string;
  email: string | null;
  full_name: string;
  organization: string;
  experience_level: ExperienceLevel;
  ai_provider?: AppSettings['aiProvider'];
  ai_model?: string;
  researcher_name?: string;
  institution_name?: string;
  created_at: string;
  updated_at: string;
}

interface SupabaseSiteRow {
  id: string;
  user_id: string;
  name: string;
  location_label: string;
  area_ha: number;
  region_key: string;
  description: string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

interface SupabaseSampleRow {
  id: string;
  user_id: string;
  site_id: string;
  sample_number: number;
  title: string;
  collected_at: string;
  latitude: number;
  longitude: number;
  altitude_m: number | null;
  gps_accuracy_m: number | null;
  ph: number;
  humus_pct: number;
  moisture_pct: number;
  moisture_state: SoilSample['moistureState'];
  granulometry: SoilSample['granulometry'];
  a1_thickness_cm: number;
  structure: SoilSample['structure'];
  effervescence: SoilSample['effervescence'];
  carbonates_depth_cm: number | null;
  has_podzol_dusting: boolean;
  is_floodplain: boolean;
  has_gleying: boolean;
  relief_position: string;
  vegetation: string;
  notes: string;
  munsell_code: string | null;
  photo_data_url: string | null;
  horizons: SoilSample['horizons'];
  usle: SoilSample['usle'];
  diagnosis: SoilSample['diagnosis'];
  updated_at: string;
}

interface SupabaseAiReportRow {
  id: string;
  user_id: string;
  site_id: string;
  sample_id: string | null;
  engine: AiReportRecord['engine'];
  experience_level: ExperienceLevel | null;
  prompt: string;
  response: string;
  photo_data_url: string | null;
  created_at: string;
}

function mapPlotToRow(plot: Plot, userId: string): SupabaseSiteRow {
  return {
    id: plot.id,
    user_id: userId,
    name: plot.name,
    location_label: plot.locationLabel,
    area_ha: plot.areaHa,
    region_key: plot.regionKey,
    description: plot.description,
    is_demo: Boolean(plot.isDemo),
    created_at: plot.createdAt,
    updated_at: plot.updatedAt,
  };
}

function mapRowToPlot(row: SupabaseSiteRow): Plot {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    locationLabel: row.location_label,
    areaHa: row.area_ha,
    regionKey: row.region_key,
    description: row.description,
    isDemo: row.is_demo,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSampleToRow(sample: SoilSample, userId: string): SupabaseSampleRow {
  return {
    id: sample.id,
    user_id: userId,
    site_id: sample.plotId,
    sample_number: sample.sampleNumber,
    title: sample.title,
    collected_at: sample.collectedAt,
    latitude: sample.latitude,
    longitude: sample.longitude,
    altitude_m: sample.altitudeM ?? null,
    gps_accuracy_m: sample.gpsAccuracyM ?? null,
    ph: sample.ph,
    humus_pct: sample.humusPct,
    moisture_pct: sample.moisturePct,
    moisture_state: sample.moistureState,
    granulometry: sample.granulometry,
    a1_thickness_cm: sample.a1ThicknessCm,
    structure: sample.structure,
    effervescence: sample.effervescence,
    carbonates_depth_cm: sample.carbonatesDepthCm,
    has_podzol_dusting: sample.hasPodzolDusting,
    is_floodplain: sample.isFloodplain,
    has_gleying: sample.hasGleying,
    relief_position: sample.reliefPosition,
    vegetation: sample.vegetation,
    notes: sample.notes,
    munsell_code: sample.munsellCode ?? null,
    photo_data_url: sample.photoDataUrl ?? null,
    horizons: sample.horizons,
    usle: sample.usle,
    diagnosis: sample.diagnosis,
    updated_at: sample.updatedAt,
  };
}

function mapRowToSample(row: SupabaseSampleRow): SoilSample {
  return {
    id: row.id,
    plotId: row.site_id,
    userId: row.user_id,
    sampleNumber: row.sample_number,
    title: row.title,
    collectedAt: row.collected_at,
    latitude: row.latitude,
    longitude: row.longitude,
    altitudeM: row.altitude_m ?? undefined,
    gpsAccuracyM: row.gps_accuracy_m ?? undefined,
    ph: row.ph,
    humusPct: row.humus_pct,
    moisturePct: row.moisture_pct,
    moistureState: row.moisture_state,
    granulometry: row.granulometry,
    a1ThicknessCm: row.a1_thickness_cm,
    structure: row.structure,
    effervescence: row.effervescence,
    carbonatesDepthCm: row.carbonates_depth_cm,
    hasPodzolDusting: row.has_podzol_dusting,
    isFloodplain: row.is_floodplain,
    hasGleying: row.has_gleying,
    reliefPosition: row.relief_position,
    vegetation: row.vegetation,
    notes: row.notes,
    munsellCode: row.munsell_code ?? undefined,
    photoDataUrl: row.photo_data_url ?? undefined,
    horizons: row.horizons ?? [],
    usle: row.usle,
    diagnosis: row.diagnosis,
    updatedAt: row.updated_at,
    syncStatus: 'synced',
  };
}

function mapReportToRow(report: AiReportRecord, userId: string): SupabaseAiReportRow {
  return {
    id: report.id,
    user_id: userId,
    site_id: report.plotId,
    sample_id: report.sampleId ?? null,
    engine: report.engine,
    experience_level: report.experienceLevel ?? null,
    prompt: report.prompt,
    response: report.response,
    photo_data_url: report.photoDataUrl ?? null,
    created_at: report.createdAt,
  };
}

function mapRowToReport(row: SupabaseAiReportRow): AiReportRecord {
  return {
    id: row.id,
    plotId: row.site_id,
    userId: row.user_id,
    sampleId: row.sample_id ?? undefined,
    engine: row.engine,
    experienceLevel: row.experience_level ?? undefined,
    prompt: row.prompt,
    response: row.response,
    photoDataUrl: row.photo_data_url ?? undefined,
    createdAt: row.created_at,
  };
}

let activeSyncPromise: Promise<{
  pushedPlots: number;
  pushedSamples: number;
  pulledPlots: number;
  pulledSamples: number;
} | null> | null = null;

async function getVerifiedSupabaseUserId(): Promise<string | null> {
  if (!supabase || !navigator.onLine) return null;
  const settings = await soilDb.settings.get('default');
  if (!settings?.activeUserId) return null;
  const localUser = await soilDb.users.get(settings.activeUserId);
  if (!localUser || localUser.mode !== 'supabase') return null;

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || data.user.id !== localUser.id) return null;
  return data.user.id;
}

/**
 * Offline-First two-way sync:
 * 1. Push any local unsynced plots, samples, AI reports, and profile fields to Supabase.
 * 2. Pull only the current authenticated user's records from Supabase (RLS-enforced).
 */
export async function syncWithSupabase(): Promise<{
  pushedPlots: number;
  pushedSamples: number;
  pulledPlots: number;
  pulledSamples: number;
} | null> {
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    if (!supabase || !navigator.onLine) return null;
    const userId = await getVerifiedSupabaseUserId();
    if (!userId) return null;

    try {
      const [localUser, localSettings, localPlots, localSamples, localReports] =
        await Promise.all([
          soilDb.users.get(userId),
          soilDb.settings.get('default'),
          soilDb.plots.toArray(),
          soilDb.samples.toArray(),
          soilDb.aiReports.toArray(),
        ]);

      const ownPlots = localPlots.filter((p) => !p.userId || p.userId === userId);
      const ownPlotIds = new Set(ownPlots.map((p) => p.id));
      const unsyncedSamples = localSamples.filter(
        (s) =>
          (!s.userId || s.userId === userId) &&
          s.syncStatus !== 'synced' &&
          ownPlotIds.has(s.plotId),
      );
      const ownReports = localReports.filter(
        (r) => (!r.userId || r.userId === userId) && ownPlotIds.has(r.plotId),
      );

      if (localUser) {
        const { error: profileUpsertErr } = await supabase.from('profiles').upsert(
          {
            id: userId,
            email: localUser.email,
            full_name: localUser.fullName,
            organization: localUser.organization,
            experience_level: localUser.experienceLevel,
            ai_provider: localSettings?.aiProvider ?? 'offline',
            ai_model: localSettings?.aiModel ?? 'gemini-2.5-flash',
            researcher_name: localSettings?.researcherName ?? localUser.fullName,
            institution_name: localSettings?.institutionName ?? localUser.organization,
          },
          { onConflict: 'id' },
        );
        if (profileUpsertErr) {
          throw new Error(`profiles: ${formatDetailedError(profileUpsertErr)}`);
        }
      }

      if (ownPlots.length > 0) {
        const { error: siteErr } = await supabase
          .from('sites')
          .upsert(
            ownPlots.map((p) => mapPlotToRow(p, userId)),
            { onConflict: 'id' },
          );
        if (siteErr) throw new Error(`sites: ${formatDetailedError(siteErr)}`);
      }

      if (unsyncedSamples.length > 0) {
        const { error: sampleErr } = await supabase
          .from('samples')
          .upsert(
            unsyncedSamples.map((s) => mapSampleToRow(s, userId)),
            { onConflict: 'id' },
          );
        if (sampleErr) throw new Error(`samples: ${formatDetailedError(sampleErr)}`);

        await soilDb.samples.bulkPut(
          unsyncedSamples.map((s) => ({ ...s, syncStatus: 'synced' })),
        );
      }

      if (ownReports.length > 0) {
        const { error: reportErr } = await supabase
          .from('ai_reports')
          .upsert(
            ownReports.map((r) => mapReportToRow(r, userId)),
            { onConflict: 'id' },
          );
        if (reportErr) throw new Error(`ai_reports: ${formatDetailedError(reportErr)}`);
      }

      const [profileRes, sitesRes, samplesRes, reportsRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        supabase
          .from('sites')
          .select('*')
          .eq('user_id', userId)
          .order('updated_at', { ascending: false }),
        supabase
          .from('samples')
          .select('*')
          .eq('user_id', userId)
          .order('sample_number', { ascending: true }),
        supabase
          .from('ai_reports')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false }),
      ]);

      if (profileRes.error) throw new Error(`profiles read: ${formatDetailedError(profileRes.error)}`);
      if (sitesRes.error) throw new Error(`sites read: ${formatDetailedError(sitesRes.error)}`);
      if (samplesRes.error) throw new Error(`samples read: ${formatDetailedError(samplesRes.error)}`);
      if (reportsRes.error) throw new Error(`ai_reports read: ${formatDetailedError(reportsRes.error)}`);

      // Re-verify active user did not sign out while network calls were running
      const stillActive = await getVerifiedSupabaseUserId();
      if (stillActive !== userId) return null;

      const pulledPlots = ((sitesRes.data ?? []) as SupabaseSiteRow[]).map(mapRowToPlot);
      const pulledSamples = ((samplesRes.data ?? []) as SupabaseSampleRow[]).map(
        mapRowToSample,
      );
      const pulledReports = ((reportsRes.data ?? []) as SupabaseAiReportRow[]).map(
        mapRowToReport,
      );
      const cloudProfile = profileRes.data as SupabaseProfileRow | null;

      await soilDb.transaction(
        'rw',
        [soilDb.plots, soilDb.samples, soilDb.aiReports, soilDb.users, soilDb.settings],
        async () => {
          if (pulledPlots.length > 0) {
            await soilDb.plots.bulkPut(pulledPlots);
          }
          if (pulledSamples.length > 0) {
            await soilDb.samples.bulkPut(pulledSamples);
          }
          if (pulledReports.length > 0) {
            await soilDb.aiReports.bulkPut(pulledReports);
          }

          const currentSettings = await soilDb.settings.get('default');
          const nextActivePlotId =
            currentSettings?.activePlotId &&
            pulledPlots.some((p) => p.id === currentSettings.activePlotId)
              ? currentSettings.activePlotId
              : pulledPlots[0]?.id ?? currentSettings?.activePlotId ?? '';

          if (cloudProfile && localUser) {
            const mergedUser: UserProfile = {
              ...localUser,
              fullName: cloudProfile.full_name || localUser.fullName,
              organization: cloudProfile.organization || localUser.organization,
              experienceLevel:
                cloudProfile.experience_level || localUser.experienceLevel,
            };
            await soilDb.users.put(mergedUser);
          }

          await soilDb.settings.update('default', {
            activePlotId: nextActivePlotId,
            showHints: (cloudProfile?.experience_level ?? localUser?.experienceLevel) !== 'pro',
            lastSyncAt: new Date().toISOString(),
            lastSyncError: '',
          });
        },
      );

      return {
        pushedPlots: ownPlots.length,
        pushedSamples: unsyncedSamples.length,
        pulledPlots: pulledPlots.length,
        pulledSamples: pulledSamples.length,
      };
    } catch (err) {
      const msg = formatDetailedError(err, 'Ошибка синхронизации с Supabase.');
      await soilDb.settings
        .update('default', { lastSyncError: msg })
        .catch(() => undefined);
      throw new Error(msg);
    }
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

export function triggerBackgroundSupabaseSync(): void {
  syncWithSupabase().catch((err) => {
    notifyAppToast(
      'err',
      `Фоновая синхронизация Supabase: ${formatDetailedError(err)}`,
    );
  });
}

export async function deleteSampleInSupabase(sampleId: string): Promise<void> {
  if (!supabase || !navigator.onLine) return;
  const userId = await getVerifiedSupabaseUserId();
  if (!userId) return;
  const { error } = await supabase
    .from('samples')
    .delete()
    .eq('id', sampleId)
    .eq('user_id', userId);
  if (error) {
    throw new Error(`samples delete: ${formatDetailedError(error)}`);
  }
}

export async function pushProfileSettingsToSupabase(patch: {
  experienceLevel?: ExperienceLevel;
  researcherName?: string;
  institutionName?: string;
  aiProvider?: AppSettings['aiProvider'];
  aiModel?: string;
}): Promise<void> {
  if (!supabase || !navigator.onLine) return;
  const userId = await getVerifiedSupabaseUserId();
  if (!userId) return;

  const updates: Record<string, unknown> = {};
  if (patch.experienceLevel !== undefined) {
    updates.experience_level = patch.experienceLevel;
  }
  if (patch.researcherName !== undefined) {
    updates.researcher_name = patch.researcherName;
    updates.full_name = patch.researcherName;
  }
  if (patch.institutionName !== undefined) {
    updates.institution_name = patch.institutionName;
    updates.organization = patch.institutionName;
  }
  if (patch.aiProvider !== undefined) updates.ai_provider = patch.aiProvider;
  if (patch.aiModel !== undefined) updates.ai_model = patch.aiModel;

  if (Object.keys(updates).length > 0) {
    await supabase.from('profiles').update(updates).eq('id', userId);
  }
}
