import { soilDb } from '@/db/soilDb';
import { notifyAppToast } from '@/services/appNotifications';
import { supabase } from '@/services/supabaseClient';
import { formatDetailedError } from '@/utils/errorFormat';
import {
  canEditPlot,
  type AiReportRecord,
  type AppSettings,
  type CropRotationEntry,
  type CropSeason,
  type ExperienceLevel,
  type Plot,
  type PlotMemberRole,
  type SoilSample,
  type UserProfile,
} from '@/types/soil';

function isSchemaTableMissingError(err: unknown): boolean {
  const msg = formatDetailedError(err, '').toLowerCase();
  return (
    msg.includes('42p01') ||
    msg.includes('pgrst205') ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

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

interface SupabaseCropRotationRow {
  id: string;
  user_id: string;
  site_id: string;
  year: number;
  season: CropSeason;
  zone_label: string;
  crop_key: string;
  crop_name: string;
  yield_notes: string;
  updated_at: string;
}

interface SupabasePlotMemberSummaryRow {
  site_id: string;
  user_id: string;
  member_email: string;
  role: PlotMemberRole;
}

function mapPlotToRow(plot: Plot, userId: string): SupabaseSiteRow {
  return {
    id: plot.id,
    user_id: plot.userId || userId,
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

function mapRowToPlot(
  row: SupabaseSiteRow,
  currentUserId: string,
  roleOverride?: PlotMemberRole,
  ownerEmail?: string,
): Plot {
  const isOwner = row.user_id === currentUserId;
  const resolvedRole: PlotMemberRole = isOwner
    ? 'owner'
    : roleOverride ?? 'viewer';
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    locationLabel: row.location_label,
    areaHa: row.area_ha,
    regionKey: row.region_key,
    description: row.description,
    isDemo: row.is_demo,
    sharedRole: resolvedRole === 'owner' ? undefined : resolvedRole,
    ownerEmail: isOwner ? undefined : ownerEmail,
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

function mapRotationToRow(
  entry: CropRotationEntry,
  userId: string,
): SupabaseCropRotationRow {
  return {
    id: entry.id,
    user_id: entry.userId || userId,
    site_id: entry.plotId,
    year: entry.year,
    season: entry.season,
    zone_label: entry.zoneLabel ?? '',
    crop_key: entry.cropKey,
    crop_name: entry.cropName,
    yield_notes: entry.yieldNotes ?? '',
    updated_at: entry.updatedAt,
  };
}

function mapRowToRotation(row: SupabaseCropRotationRow): CropRotationEntry {
  return {
    id: row.id,
    plotId: row.site_id,
    userId: row.user_id,
    year: row.year,
    season: row.season || 'full',
    zoneLabel: row.zone_label || undefined,
    cropKey: row.crop_key,
    cropName: row.crop_name,
    yieldNotes: row.yield_notes || undefined,
    updatedAt: row.updated_at,
    syncStatus: 'synced',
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
      const [localUser, localSettings, localPlots, localSamples, localReports, localRotations] =
        await Promise.all([
          soilDb.users.get(userId),
          soilDb.settings.get('default'),
          soilDb.plots.toArray(),
          soilDb.samples.toArray(),
          soilDb.aiReports.toArray(),
          soilDb.cropRotations.toArray(),
        ]);

      const ownPlots = localPlots.filter(
        (p) => (!p.userId || p.userId === userId) && (!p.sharedRole || p.sharedRole === 'owner'),
      );
      const editablePlots = localPlots.filter(
        (p) =>
          canEditPlot(p) &&
          (!p.userId || p.userId === userId || p.sharedRole === 'editor'),
      );
      const editablePlotIds = new Set(editablePlots.map((p) => p.id));
      const unsyncedSamples = localSamples.filter(
        (s) =>
          s.syncStatus !== 'synced' &&
          editablePlotIds.has(s.plotId),
      );
      const unsyncedRotations = localRotations.filter(
        (r) =>
          r.syncStatus !== 'synced' &&
          editablePlotIds.has(r.plotId),
      );
      const ownReports = localReports.filter(
        (r) => (!r.userId || r.userId === userId) && editablePlotIds.has(r.plotId),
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
            unsyncedSamples.map((s) => mapSampleToRow(s, s.userId || userId)),
            { onConflict: 'id' },
          );
        if (sampleErr) throw new Error(`samples: ${formatDetailedError(sampleErr)}`);

        await soilDb.samples.bulkPut(
          unsyncedSamples.map((s) => ({ ...s, syncStatus: 'synced' })),
        );
      }

      if (unsyncedRotations.length > 0) {
        const { error: rotationErr } = await supabase
          .from('crop_rotations')
          .upsert(
            unsyncedRotations.map((r) => mapRotationToRow(r, r.userId || userId)),
            { onConflict: 'id' },
          );
        if (rotationErr) {
          if (isSchemaTableMissingError(rotationErr)) {
            console.warn('[SoilAtlas Sync] Таблица crop_rotations не развёрнута в облаке — пропущено.');
          } else {
            throw new Error(`crop_rotations: ${formatDetailedError(rotationErr)}`);
          }
        } else {
          await soilDb.cropRotations.bulkPut(
            unsyncedRotations.map((r) => ({ ...r, syncStatus: 'synced' })),
          );
        }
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

      const [profileRes, sitesRes, samplesRes, reportsRes, rotationsRes, membersRes] =
        await Promise.all([
          supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
          supabase
            .from('sites')
            .select('*')
            .order('updated_at', { ascending: false }),
          supabase
            .from('samples')
            .select('*')
            .order('sample_number', { ascending: true }),
          supabase
            .from('ai_reports')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false }),
          supabase
            .from('crop_rotations')
            .select('*')
            .order('year', { ascending: false }),
          supabase
            .from('plot_members')
            .select('site_id, user_id, member_email, role'),
        ]);

      if (profileRes.error) throw new Error(`profiles read: ${formatDetailedError(profileRes.error)}`);
      if (sitesRes.error) throw new Error(`sites read: ${formatDetailedError(sitesRes.error)}`);
      if (samplesRes.error) throw new Error(`samples read: ${formatDetailedError(samplesRes.error)}`);
      if (reportsRes.error) throw new Error(`ai_reports read: ${formatDetailedError(reportsRes.error)}`);
      if (rotationsRes.error && !isSchemaTableMissingError(rotationsRes.error)) {
        throw new Error(`crop_rotations read: ${formatDetailedError(rotationsRes.error)}`);
      }

      // Re-verify active user did not sign out while network calls were running
      const stillActive = await getVerifiedSupabaseUserId();
      if (stillActive !== userId) return null;

      const memberRows =
        membersRes.error || !membersRes.data
          ? []
          : (membersRes.data as SupabasePlotMemberSummaryRow[]);
      const myRoleByPlot = new Map<string, PlotMemberRole>();
      const ownerEmailByPlot = new Map<string, string>();
      memberRows.forEach((m) => {
        if (m.user_id === userId) {
          myRoleByPlot.set(m.site_id, m.role);
        }
        if (m.role === 'owner' && m.member_email) {
          ownerEmailByPlot.set(m.site_id, m.member_email);
        }
      });

      const pulledPlots = ((sitesRes.data ?? []) as SupabaseSiteRow[]).map((row) =>
        mapRowToPlot(
          row,
          userId,
          myRoleByPlot.get(row.id),
          ownerEmailByPlot.get(row.id),
        ),
      );
      const pulledSamples = ((samplesRes.data ?? []) as SupabaseSampleRow[]).map(
        mapRowToSample,
      );
      const pulledReports = ((reportsRes.data ?? []) as SupabaseAiReportRow[]).map(
        mapRowToReport,
      );
      const pulledRotations =
        rotationsRes.error || !rotationsRes.data
          ? []
          : (rotationsRes.data as SupabaseCropRotationRow[]).map(mapRowToRotation);
      const cloudProfile = profileRes.data as SupabaseProfileRow | null;
      const pulledPlotIds = new Set(pulledPlots.map((p) => p.id));

      await soilDb.transaction(
        'rw',
        [
          soilDb.plots,
          soilDb.samples,
          soilDb.cropRotations,
          soilDb.aiReports,
          soilDb.users,
          soilDb.settings,
        ],
        async () => {
          // Prune previously shared plots that user was removed from
          const existingPlots = await soilDb.plots.toArray();
          const revokedForeignIds = existingPlots
            .filter((p) => p.userId && p.userId !== userId && !pulledPlotIds.has(p.id))
            .map((p) => p.id);
          if (revokedForeignIds.length > 0) {
            await soilDb.plots.bulkDelete(revokedForeignIds);
            const [allSamples, allRots] = await Promise.all([
              soilDb.samples.toArray(),
              soilDb.cropRotations.toArray(),
            ]);
            const staleSampleIds = allSamples
              .filter((s) => revokedForeignIds.includes(s.plotId))
              .map((s) => s.id);
            const staleRotIds = allRots
              .filter((r) => revokedForeignIds.includes(r.plotId))
              .map((r) => r.id);
            if (staleSampleIds.length > 0) await soilDb.samples.bulkDelete(staleSampleIds);
            if (staleRotIds.length > 0) await soilDb.cropRotations.bulkDelete(staleRotIds);
          }

          if (pulledPlots.length > 0) {
            await soilDb.plots.bulkPut(pulledPlots);
          }
          if (pulledSamples.length > 0) {
            await soilDb.samples.bulkPut(pulledSamples);
          }
          if (pulledRotations.length > 0) {
            await soilDb.cropRotations.bulkPut(pulledRotations);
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
      const msg = formatDetailedError(err, 'Ошибка синхронизации с облаком.')
        .replace(/Supabase\s*/gi, 'облако ');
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
      `Фоновая синхронизация облака: ${formatDetailedError(err).replace(/Supabase\s*/gi, 'облако ')}`,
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
    .eq('id', sampleId);
  if (error) {
    throw new Error(`samples delete: ${formatDetailedError(error)}`);
  }
}

export async function deleteRotationInSupabase(rotationId: string): Promise<void> {
  if (!supabase || !navigator.onLine) return;
  const userId = await getVerifiedSupabaseUserId();
  if (!userId) return;
  const { error } = await supabase
    .from('crop_rotations')
    .delete()
    .eq('id', rotationId);
  if (error && !isSchemaTableMissingError(error)) {
    throw new Error(`crop_rotations delete: ${formatDetailedError(error)}`);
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
