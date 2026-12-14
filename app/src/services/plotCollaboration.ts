import { isSupabaseConfigured, supabase } from '@/services/supabaseClient';
import { syncWithSupabase } from '@/services/supabaseSync';
import { formatDetailedError } from '@/utils/errorFormat';
import type { PlotInvite, PlotMember, PlotMemberRole } from '@/types/soil';

interface SupabasePlotMemberRow {
  id: string;
  site_id: string;
  user_id: string;
  member_email: string;
  display_name: string;
  role: PlotMemberRole;
  created_at: string;
}

interface SupabasePlotInviteRow {
  id: string;
  site_id: string;
  code: string;
  role: 'editor' | 'viewer';
  created_by: string;
  is_active: boolean;
  created_at: string;
  expires_at: string | null;
}

export interface PlotCollaborationState {
  members: PlotMember[];
  invites: PlotInvite[];
  migrationMissing: boolean;
  offlineOrUnauthenticated: boolean;
  statusMessage?: string;
}

export function isCollaborationSchemaMissing(err: unknown): boolean {
  const msg = formatDetailedError(err, '').toLowerCase();
  return (
    msg.includes('42p01') ||
    msg.includes('42883') ||
    msg.includes('pgrst202') ||
    msg.includes('pgrst205') ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    msg.includes('plot_members') ||
    msg.includes('plot_invites') ||
    msg.includes('create_plot_invite') ||
    msg.includes('accept_plot_invite')
  );
}

export function sanitizeCollaborationError(err: unknown): string {
  if (isCollaborationSchemaMissing(err)) {
    return 'Функция группового доступа пока не активирована на сервере: требуется применение SQL-миграции совместного доступа.';
  }
  const raw = formatDetailedError(err, 'Не удалось выполнить операцию доступа.');
  return raw
    .replace(/Supabase\s*/gi, 'облако ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function mapMemberRow(row: SupabasePlotMemberRow): PlotMember {
  return {
    id: row.id,
    plotId: row.site_id,
    userId: row.user_id,
    memberEmail: row.member_email || '',
    displayName: row.display_name || undefined,
    role: row.role,
    createdAt: row.created_at,
  };
}

function mapInviteRow(row: SupabasePlotInviteRow): PlotInvite {
  return {
    id: row.id,
    plotId: row.site_id,
    code: row.code,
    role: row.role,
    createdBy: row.created_by,
    isActive: row.is_active,
    createdAt: row.created_at,
    expiresAt: row.expires_at ?? undefined,
  };
}

async function ensureCloudAuthUserId(): Promise<string | null> {
  if (!supabase || !isSupabaseConfigured()) return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

export async function fetchPlotCollaborationState(
  plotId: string,
  isOwner: boolean,
): Promise<PlotCollaborationState> {
  if (!supabase || !isSupabaseConfigured()) {
    return {
      members: [],
      invites: [],
      migrationMissing: false,
      offlineOrUnauthenticated: true,
      statusMessage: 'Совместный доступ работает после подключения облачного контура и входа в аккаунт.',
    };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      members: [],
      invites: [],
      migrationMissing: false,
      offlineOrUnauthenticated: true,
      statusMessage: 'Нет подключения к интернету — управление участниками доступно онлайн.',
    };
  }

  const userId = await ensureCloudAuthUserId();
  if (!userId) {
    return {
      members: [],
      invites: [],
      migrationMissing: false,
      offlineOrUnauthenticated: true,
      statusMessage: 'Войдите в облачный аккаунт в Настройках, чтобы делиться участком или подключаться по коду.',
    };
  }

  const [membersRes, invitesRes] = await Promise.all([
    supabase
      .from('plot_members')
      .select('*')
      .eq('site_id', plotId)
      .order('created_at', { ascending: true }),
    isOwner
      ? supabase
          .from('plot_invites')
          .select('*')
          .eq('site_id', plotId)
          .eq('is_active', true)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (membersRes.error || invitesRes.error) {
    const firstErr = membersRes.error ?? invitesRes.error;
    if (isCollaborationSchemaMissing(firstErr)) {
      return {
        members: [],
        invites: [],
        migrationMissing: true,
        offlineOrUnauthenticated: false,
        statusMessage:
          'Серверная схема группового доступа ещё не обновлена (ожидается SQL-миграция совместного доступа).',
      };
    }
    throw new Error(sanitizeCollaborationError(firstErr));
  }

  return {
    members: ((membersRes.data ?? []) as SupabasePlotMemberRow[]).map(mapMemberRow),
    invites: ((invitesRes.data ?? []) as SupabasePlotInviteRow[]).map(mapInviteRow),
    migrationMissing: false,
    offlineOrUnauthenticated: false,
  };
}

export async function createPlotInvite(
  plotId: string,
  role: 'editor' | 'viewer',
): Promise<PlotInvite> {
  if (!supabase || !isSupabaseConfigured()) {
    throw new Error('Для создания кода приглашения войдите в облачный аккаунт.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Нет подключения к интернету — невозможно создать код приглашения.');
  }

  // Ensure plot exists on cloud first
  await syncWithSupabase().catch(() => undefined);

  const { data, error } = await supabase.rpc('create_plot_invite', {
    p_site_id: plotId,
    p_role: role,
  });

  if (error) {
    throw new Error(sanitizeCollaborationError(error));
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    throw new Error('Не удалось получить созданный код приглашения.');
  }
  return mapInviteRow(row as SupabasePlotInviteRow);
}

export async function revokePlotInvite(inviteId: string): Promise<void> {
  if (!supabase || !isSupabaseConfigured()) return;
  const { error } = await supabase.rpc('revoke_plot_invite', {
    p_invite_id: inviteId,
  });
  if (error) {
    throw new Error(sanitizeCollaborationError(error));
  }
}

export async function acceptPlotInvite(code: string): Promise<{
  siteId: string;
  siteName: string;
  role: PlotMemberRole;
}> {
  if (!supabase || !isSupabaseConfigured()) {
    throw new Error('Войдите в облачный аккаунт в Настройках, чтобы присоединиться к участку.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Нет подключения к интернету — присоединение по коду недоступно офлайн.');
  }

  const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (normalized.length < 6) {
    throw new Error('Введите код приглашения длиной 6–8 символов.');
  }

  const { data, error } = await supabase.rpc('accept_plot_invite', {
    p_code: normalized,
  });

  if (error) {
    throw new Error(sanitizeCollaborationError(error));
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    | { site_id: string; site_name: string; role: PlotMemberRole }
    | undefined;
  if (!row?.site_id) {
    throw new Error('Код приглашения не найден или недействителен.');
  }

  await syncWithSupabase().catch(() => undefined);

  return {
    siteId: row.site_id,
    siteName: row.site_name || 'Общий участок',
    role: row.role,
  };
}

export async function updatePlotMemberRole(
  plotId: string,
  targetUserId: string,
  role: 'editor' | 'viewer',
): Promise<void> {
  if (!supabase || !isSupabaseConfigured()) {
    throw new Error('Войдите в облачный аккаунт для изменения ролей.');
  }
  const { error } = await supabase.rpc('update_plot_member_role', {
    p_site_id: plotId,
    p_target_user_id: targetUserId,
    p_role: role,
  });
  if (error) {
    throw new Error(sanitizeCollaborationError(error));
  }
}

export async function removePlotMember(
  plotId: string,
  targetUserId: string,
): Promise<void> {
  if (!supabase || !isSupabaseConfigured()) {
    throw new Error('Войдите в облачный аккаунт для управления участниками.');
  }
  const { error } = await supabase.rpc('remove_plot_member', {
    p_site_id: plotId,
    p_target_user_id: targetUserId,
  });
  if (error) {
    throw new Error(sanitizeCollaborationError(error));
  }
}
