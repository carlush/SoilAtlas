import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  LogOut,
  RefreshCw,
  Share2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { FieldError } from '@/components/ui/FieldError';
import { notifyAppToast } from '@/services/appNotifications';
import {
  acceptPlotInvite,
  createPlotInvite,
  fetchPlotCollaborationState,
  removePlotMember,
  revokePlotInvite,
  sanitizeCollaborationError,
  updatePlotMemberRole,
  type PlotCollaborationState,
} from '@/services/plotCollaboration';
import {
  PLOT_ROLE_META,
  isPlotOwner,
  type Plot,
  type PlotMemberRole,
  type UserProfile,
} from '@/types/soil';

interface PlotSharingPanelProps {
  plot: Plot;
  activeUser: UserProfile;
  onSelectPlot?: (plotId: string) => void;
  onOpenSettings?: () => void;
}

export const PlotSharingPanel: React.FC<PlotSharingPanelProps> = ({
  plot,
  activeUser,
  onSelectPlot,
  onOpenSettings,
}) => {
  const owner = isPlotOwner(plot);
  const currentRole: PlotMemberRole = plot.sharedRole ?? 'owner';
  const isCloudUser = activeUser.mode === 'supabase';

  const [state, setState] = useState<PlotCollaborationState>({
    members: [],
    invites: [],
    migrationMissing: false,
    offlineOrUnauthenticated: !isCloudUser,
  });
  const [loading, setLoading] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [inviteRole, setInviteRole] = useState<'viewer' | 'editor'>('viewer');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const next = await fetchPlotCollaborationState(plot.id, owner);
      setState(next);
    } catch (err) {
      setState({
        members: [],
        invites: [],
        migrationMissing: false,
        offlineOrUnauthenticated: false,
        statusMessage: sanitizeCollaborationError(err),
      });
    } finally {
      setLoading(false);
    }
  }, [plot.id, owner, isCloudUser]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      notifyAppToast('ok', `Код ${code} скопирован в буфер обмена.`);
      window.setTimeout(() => setCopiedCode(null), 2200);
    } catch {
      notifyAppToast('ok', `Код приглашения: ${code}`);
    }
  };

  const handleCreateInvite = async () => {
    if (!owner || creatingInvite) return;
    setShareError(null);
    setCreatingInvite(true);
    try {
      const created = await createPlotInvite(plot.id, inviteRole);
      notifyAppToast(
        'ok',
        `Создан код ${created.code} (${PLOT_ROLE_META[created.role].label}).`,
      );
      await handleCopyCode(created.code);
      await loadState();
    } catch (err) {
      setShareError(sanitizeCollaborationError(err));
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    try {
      await revokePlotInvite(inviteId);
      notifyAppToast('warn', 'Код приглашения отозван.');
      await loadState();
    } catch (err) {
      notifyAppToast('err', sanitizeCollaborationError(err));
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (joining) return;
    setJoinError(null);
    setJoining(true);
    try {
      const result = await acceptPlotInvite(joinCode);
      setJoinCode('');
      setJoinOpen(false);
      notifyAppToast(
        'ok',
        `Вы подключились к участку «${result.siteName}» (${PLOT_ROLE_META[result.role].label}).`,
      );
      onSelectPlot?.(result.siteId);
    } catch (err) {
      setJoinError(sanitizeCollaborationError(err));
    } finally {
      setJoining(false);
    }
  };

  const handleChangeMemberRole = async (
    targetUserId: string,
    role: 'editor' | 'viewer',
  ) => {
    setBusyMemberId(targetUserId);
    try {
      await updatePlotMemberRole(plot.id, targetUserId, role);
      notifyAppToast('ok', `Роль участника изменена: ${PLOT_ROLE_META[role].label}.`);
      await loadState();
    } catch (err) {
      notifyAppToast('err', sanitizeCollaborationError(err));
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRemoveMember = async (targetUserId: string, isSelf: boolean) => {
    setBusyMemberId(targetUserId);
    try {
      await removePlotMember(plot.id, targetUserId);
      notifyAppToast(
        'warn',
        isSelf ? 'Вы покинули общий участок.' : 'Участник исключён из участка.',
      );
      await loadState();
    } catch (err) {
      notifyAppToast('err', sanitizeCollaborationError(err));
    } finally {
      setBusyMemberId(null);
    }
  };

  return (
    <section
      id="plot-sharing-section"
      className="atlas-surface min-w-0 p-4 sm:p-6 print:hidden"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="specimen-line text-pine">
              СОВМЕСТНЫЙ ДОСТУП К УЧАСТКУ
            </span>
            {plot.sharedRole ? (
              <StatusBadge
                label={`Общий · ${PLOT_ROLE_META[currentRole].label}`}
                tone={currentRole === 'editor' ? 'ok' : 'warn'}
              />
            ) : (
              <StatusBadge label="Личный · Владелец" tone="neutral" />
            )}
          </div>
          <h2 className="mt-1 text-lg font-bold text-ink-primary sm:text-xl">
            Команда и приглашения по коду
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            {plot.sharedRole
              ? `${PLOT_ROLE_META[currentRole].shortDesc}${plot.ownerEmail ? ` · Владелец: ${plot.ownerEmail}` : ''}`
              : 'Делитесь участком с агрономами, студентами или коллегами с правами «Просмотр» или «Редактирование».'}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setJoinOpen((prev) => !prev);
              setJoinError(null);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3 text-xs font-semibold text-ink-primary hover:border-pine"
          >
            <KeyRound size={14} strokeWidth={1.9} className="text-pine" />
            <span>Присоединиться по коду</span>
          </button>

          {owner && (
            <button
              type="button"
              onClick={() => {
                setShareOpen((prev) => !prev);
                setShareError(null);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument bg-pine px-3.5 text-xs font-semibold text-ink-onPine"
            >
              <Share2 size={14} strokeWidth={1.95} />
              <span>Поделиться участком</span>
            </button>
          )}
        </div>
      </div>

      {/* Share / Generate Invite Code Drawer */}
      {shareOpen && owner && (
        <div className="mt-4 rounded-instrument border border-pine/45 bg-recessed p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-pine">
              СОЗДАНИЕ КОДА ПРИГЛАШЕНИЯ
            </span>
            <button
              type="button"
              onClick={() => setShareOpen(false)}
              aria-label="Закрыть панель приглашения"
              className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-hairline text-ink-muted hover:text-ink-primary"
            >
              <X size={13} />
            </button>
          </div>

          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label
                htmlFor="invite-role-select"
                className="block font-mono text-[10px] uppercase text-ink-muted"
              >
                Права доступа для нового участника
              </label>
              <select
                id="invite-role-select"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'viewer' | 'editor')}
                className="mt-1 min-h-[40px] w-full rounded-instrument border border-hairline bg-card px-3 text-xs font-semibold text-ink-primary focus:border-pine focus:outline-none"
              >
                <option value="viewer">Просмотр (только чтение карт, проб и паспорта)</option>
                <option value="editor">Редактирование (добавление проб и севооборота)</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleCreateInvite}
              disabled={creatingInvite}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine disabled:opacity-60"
            >
              <UserPlus size={14} />
              <span>{creatingInvite ? 'Генерация...' : 'Сгенерировать код'}</span>
            </button>
          </div>

          {shareError && (
            <div className="mt-2">
              <FieldError message={shareError} />
            </div>
          )}

          {state.invites.length > 0 && (
            <div className="mt-3 space-y-2 border-t border-hairline pt-3">
              <div className="font-mono text-[10px] uppercase text-ink-muted">
                АКТИВНЫЕ ИНВАЙТ-КОДЫ ({state.invites.length})
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {state.invites.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-2 rounded-instrument border border-hairline bg-card px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="tabular-mono font-mono text-sm font-bold tracking-wider text-pine">
                        {inv.code}
                      </div>
                      <div className="font-mono text-[10px] text-ink-muted">
                        Роль: {PLOT_ROLE_META[inv.role].label}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(inv.code)}
                        aria-label={`Скопировать код ${inv.code}`}
                        className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[5px] border border-hairline bg-paper text-ink-primary hover:border-pine"
                      >
                        {copiedCode === inv.code ? (
                          <Check size={14} className="text-pine" />
                        ) : (
                          <Copy size={14} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRevokeInvite(inv.id)}
                        aria-label={`Отозвать код ${inv.code}`}
                        className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[5px] border border-hairline bg-paper text-ink-muted hover:border-status-danger hover:text-status-danger"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Join Plot by Invite Code Form */}
      {joinOpen && (
        <form
          noValidate
          onSubmit={handleJoinByCode}
          className="mt-4 rounded-instrument border border-hairline bg-recessed p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-primary">
              ПРИСОЕДИНИТЬСЯ К ЧУЖОМУ УЧАСТКУ ПО КОДУ
            </span>
            <button
              type="button"
              onClick={() => setJoinOpen(false)}
              aria-label="Закрыть форму ввода кода"
              className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-hairline text-ink-muted hover:text-ink-primary"
            >
              <X size={13} />
            </button>
          </div>

          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => {
                setJoinCode(e.target.value.toUpperCase());
                setJoinError(null);
              }}
              placeholder="Введите 8-значный инвайт-код, напр.: K7M2P9QR"
              aria-label="Код приглашения участка"
              maxLength={12}
              className="tabular-mono min-h-[42px] flex-1 rounded-instrument border border-hairline bg-card px-3 font-mono text-sm font-bold uppercase tracking-wider text-ink-primary placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-ink-muted focus:border-pine focus:outline-none"
            />
            <button
              type="submit"
              disabled={joining || !joinCode.trim()}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine disabled:opacity-55"
            >
              <KeyRound size={14} />
              <span>{joining ? 'Подключение...' : 'Подключиться'}</span>
            </button>
          </div>

          {joinError && (
            <div className="mt-2">
              <FieldError message={joinError} />
            </div>
          )}
        </form>
      )}

      {/* Status / Cloud Requirement Notice or Members List */}
      <div className="mt-4">
        {state.statusMessage ? (
          <div className="flex flex-col gap-2.5 rounded-instrument border border-hairline bg-recessed p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-ink-secondary">
              {state.statusMessage}
            </p>
            {!isCloudUser && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-instrument border border-pine bg-card px-3 text-xs font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
              >
                Войти в облако
              </button>
            )}
          </div>
        ) : (
          <div className="atlas-recessed p-4">
            <div className="flex items-center justify-between gap-2 border-b border-hairline pb-2">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                <Users size={13} className="text-pine" />
                <span>УЧАСТНИКИ ({state.members.length || 1})</span>
              </div>
              <button
                type="button"
                onClick={() => loadState()}
                disabled={loading}
                aria-label="Обновить список участников"
                className="inline-flex min-h-[28px] items-center gap-1 rounded-[4px] border border-hairline bg-card px-2 text-[10px] font-medium text-ink-secondary hover:border-pine"
              >
                <RefreshCw size={11} className={loading ? 'animate-spin' : ''} />
                <span>Обновить</span>
              </button>
            </div>

            {state.members.length === 0 ? (
              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-ink-secondary">
                <span>
                  {activeUser.fullName} ({activeUser.email || 'облачный профиль'})
                </span>
                <StatusBadge label="Владелец" tone="neutral" />
              </div>
            ) : (
              <div className="mt-2.5 space-y-2">
                {state.members.map((member) => {
                  const isSelf = member.userId === activeUser.id;
                  const canManageMember = owner && member.role !== 'owner' && !isSelf;
                  const busy = busyMemberId === member.userId;

                  return (
                    <div
                      key={member.id}
                      className="flex flex-col gap-2 rounded-instrument border border-hairline bg-card px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-ink-primary">
                            {member.displayName || member.memberEmail || 'Участник'}
                          </span>
                          {isSelf && <StatusBadge label="Вы" tone="neutral" />}
                        </div>
                        {member.memberEmail && (
                          <div className="truncate font-mono text-[10px] text-ink-muted">
                            {member.memberEmail}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {canManageMember ? (
                          <>
                            <select
                              value={member.role}
                              disabled={busy}
                              aria-label={`Роль участника ${member.displayName || member.memberEmail}`}
                              onChange={(e) =>
                                handleChangeMemberRole(
                                  member.userId,
                                  e.target.value as 'editor' | 'viewer',
                                )
                              }
                              className="min-h-[32px] rounded-[5px] border border-hairline bg-paper px-2 text-[11px] font-semibold text-ink-primary focus:border-pine focus:outline-none"
                            >
                              <option value="editor">Редактор</option>
                              <option value="viewer">Наблюдатель</option>
                            </select>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRemoveMember(member.userId, false)}
                              aria-label={`Исключить участника ${member.displayName || member.memberEmail}`}
                              className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[5px] border border-hairline bg-paper text-ink-muted hover:border-status-danger hover:text-status-danger"
                            >
                              <Trash2 size={13} />
                            </button>
                          </>
                        ) : (
                          <>
                            <StatusBadge
                              label={PLOT_ROLE_META[member.role].label}
                              tone={
                                member.role === 'owner'
                                  ? 'neutral'
                                  : member.role === 'editor'
                                    ? 'ok'
                                    : 'warn'
                              }
                            />
                            {isSelf && member.role !== 'owner' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRemoveMember(member.userId, true)}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-[5px] border border-hairline bg-paper px-2 text-[11px] font-medium text-status-danger hover:border-status-danger"
                              >
                                <LogOut size={12} />
                                <span>Выйти</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
