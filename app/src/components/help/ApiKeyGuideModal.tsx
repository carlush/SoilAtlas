import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { useRegisterBackLayer } from '@/services/backNavigation';
import type { AppSettings } from '@/types/soil';

export interface ApiProviderPreset {
  provider: AppSettings['aiProvider'];
  baseUrl?: string;
  model: string;
}

interface ApiKeyGuideModalProps {
  open: boolean;
  onClose: () => void;
  onApplyPreset?: (preset: ApiProviderPreset) => void;
}

export const ApiKeyGuideModal: React.FC<ApiKeyGuideModalProps> = ({
  open,
  onClose,
  onApplyPreset,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useRegisterBackLayer(open, onClose, 'api-key-guide');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
  };

  const applyPreset = (preset: ApiProviderPreset) => {
    if (!onApplyPreset) return;
    onApplyPreset(preset);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-guide-title"
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-sheet border border-hairline bg-card">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-hairline px-5 py-4">
          <div>
            <div className="specimen-line flex items-center gap-1.5">
              <KeyRound size={12} strokeWidth={1.75} className="text-pine" />
              <span>СПРАВКА ПО ПОДКЛЮЧЕНИЮ ИИ</span>
            </div>
            <h2
              id="api-guide-title"
              className="mt-1 text-lg font-bold text-ink-primary sm:text-xl"
            >
              Как подключить ИИ и работать без VPN
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть гайд"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-instrument border border-hairline bg-recessed text-ink-secondary hover:border-pine hover:text-ink-primary"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="space-y-3.5 overflow-y-auto px-5 py-4 text-xs">
          {/* Option 1: Offline TF.js */}
          <section className="rounded-instrument border border-pine/40 bg-recessed p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] bg-pine font-mono text-[11px] font-bold text-ink-onPine">
                  01
                </span>
                <h3 className="text-sm font-bold text-ink-primary">
                  Без ключа и без VPN (рекомендуется для старта)
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-pine/40 bg-card px-2 py-0.5 font-mono text-[10px] font-semibold text-pine">
                <WifiOff size={11} strokeWidth={2} />
                <span>ПОЛНЫЙ ОФЛАЙН</span>
              </span>
            </div>
            <p className="mt-2 leading-relaxed text-ink-secondary">
              Ничего вводить не нужно. Встроенная нейросеть{' '}
              <strong className="text-ink-primary">TensorFlow.js</strong> (анализ фото
              почвы), все научные формулы и локальный почвовед-эксперт работают{' '}
              <strong className="text-ink-primary">полностью офлайн</strong> прямо на
              устройстве.
            </p>
            {onApplyPreset && (
              <div className="mt-2.5">
                <button
                  type="button"
                  onClick={() =>
                    applyPreset({
                      provider: 'offline',
                      model: 'gemini-2.5-flash',
                    })
                  }
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-instrument border border-pine/50 bg-card px-3 text-[11px] font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
                >
                  <Check size={13} strokeWidth={2} />
                  <span>Выбрать офлайн-режим</span>
                </button>
              </div>
            )}
          </section>

          {/* Option 2: Cloud AI without VPN in RF */}
          <section className="rounded-instrument border border-hairline bg-recessed p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] border border-hairline bg-card font-mono text-[11px] font-bold text-ink-primary">
                  02
                </span>
                <h3 className="text-sm font-bold text-ink-primary">
                  Облачный ИИ в РФ без VPN (OpenAI-совместимые и OpenRouter)
                </h3>
              </div>
            </div>

            <div className="mt-3 space-y-2.5">
              {/* Russian Proxy services */}
              <div className="rounded-instrument border border-hairline bg-card p-3">
                <div className="font-semibold text-ink-primary">
                  Российские прокси-сервисы (работают без VPN):
                </div>
                <p className="mt-1 leading-relaxed text-ink-secondary">
                  Зарегистрируйтесь в{' '}
                  <a
                    href="https://proxyapi.ru"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-pine underline"
                  >
                    <span>ProxyAPI</span>
                    <ExternalLink size={11} />
                  </a>{' '}
                  или{' '}
                  <a
                    href="https://vsegpt.ru"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-pine underline"
                  >
                    <span>VseGPT</span>
                    <ExternalLink size={11} />
                  </a>
                  , создайте API-ключ, в приложении выберите провайдер{' '}
                  <strong className="text-ink-primary">OpenAI-совместимый</strong>,
                  вставьте ключ, укажите Base URL и модель{' '}
                  <code className="font-mono text-ink-primary">gpt-4o-mini</code> или{' '}
                  <code className="font-mono text-ink-primary">
                    google/gemini-2.5-flash
                  </code>
                  .
                </p>

                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-[5px] border border-hairline bg-recessed p-2">
                    <div className="flex items-center justify-between gap-1 font-mono text-[10px] text-ink-muted">
                      <span>PROXYAPI BASE URL</span>
                      <button
                        type="button"
                        onClick={() =>
                          copyText('proxyapi', 'https://api.proxyapi.ru/openai/v1')
                        }
                        className="inline-flex items-center gap-1 text-pine"
                      >
                        {copiedId === 'proxyapi' ? <Check size={11} /> : <Copy size={11} />}
                        <span>{copiedId === 'proxyapi' ? 'Скопировано' : 'Копировать'}</span>
                      </button>
                    </div>
                    <div className="mt-1 truncate font-mono text-[11px] text-ink-primary">
                      https://api.proxyapi.ru/openai/v1
                    </div>
                    {onApplyPreset && (
                      <button
                        type="button"
                        onClick={() =>
                          applyPreset({
                            provider: 'custom',
                            baseUrl: 'https://api.proxyapi.ru/openai/v1',
                            model: 'gpt-4o-mini',
                          })
                        }
                        className="mt-2 w-full rounded-[4px] border border-hairline bg-card px-2 py-1 text-[11px] font-semibold text-ink-primary hover:border-pine"
                      >
                        Подставить ProxyAPI
                      </button>
                    )}
                  </div>

                  <div className="rounded-[5px] border border-hairline bg-recessed p-2">
                    <div className="flex items-center justify-between gap-1 font-mono text-[10px] text-ink-muted">
                      <span>VSEGPT BASE URL</span>
                      <button
                        type="button"
                        onClick={() => copyText('vsegpt', 'https://api.vsegpt.ru/v1')}
                        className="inline-flex items-center gap-1 text-pine"
                      >
                        {copiedId === 'vsegpt' ? <Check size={11} /> : <Copy size={11} />}
                        <span>{copiedId === 'vsegpt' ? 'Скопировано' : 'Копировать'}</span>
                      </button>
                    </div>
                    <div className="mt-1 truncate font-mono text-[11px] text-ink-primary">
                      https://api.vsegpt.ru/v1
                    </div>
                    {onApplyPreset && (
                      <button
                        type="button"
                        onClick={() =>
                          applyPreset({
                            provider: 'custom',
                            baseUrl: 'https://api.vsegpt.ru/v1',
                            model: 'google/gemini-2.5-flash',
                          })
                        }
                        className="mt-2 w-full rounded-[4px] border border-hairline bg-card px-2 py-1 text-[11px] font-semibold text-ink-primary hover:border-pine"
                      >
                        Подставить VseGPT
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* OpenRouter */}
              <div className="rounded-instrument border border-hairline bg-card p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-ink-primary">OpenRouter:</div>
                  <a
                    href="https://openrouter.ai/keys"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-pine underline"
                  >
                    <span>openrouter.ai/keys</span>
                    <ExternalLink size={11} />
                  </a>
                </div>
                <p className="mt-1 leading-relaxed text-ink-secondary">
                  Создайте ключ (<code className="font-mono text-ink-primary">sk-or-v1-...</code>),
                  выберите провайдер <strong className="text-ink-primary">OpenRouter</strong> и
                  вставьте ключ — модель{' '}
                  <code className="font-mono text-ink-primary">
                    google/gemini-2.5-flash
                  </code>{' '}
                  подставится автоматически.
                </p>
                {onApplyPreset && (
                  <button
                    type="button"
                    onClick={() =>
                      applyPreset({
                        provider: 'openrouter',
                        baseUrl: 'https://openrouter.ai/api/v1',
                        model: 'google/gemini-2.5-flash',
                      })
                    }
                    className="mt-2 inline-flex min-h-[32px] items-center rounded-[4px] border border-hairline bg-recessed px-3 text-[11px] font-semibold text-ink-primary hover:border-pine"
                  >
                    Подставить OpenRouter
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Option 3: Google Gemini directly */}
          <section className="rounded-instrument border border-hairline bg-recessed p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] border border-hairline bg-card font-mono text-[11px] font-bold text-ink-primary">
                  03
                </span>
                <h3 className="text-sm font-bold text-ink-primary">
                  Google Gemini напрямую (бесплатный лимит, нужен VPN)
                </h3>
              </div>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-pine underline"
              >
                <span>aistudio.google.com/apikey</span>
                <ExternalLink size={11} />
              </a>
            </div>
            <p className="mt-2 leading-relaxed text-ink-secondary">
              Откройте AI Studio, нажмите <strong className="text-ink-primary">«Create API key»</strong>,
              скопируйте ключ (<code className="font-mono text-ink-primary">AIza...</code>),
              выберите провайдер <strong className="text-ink-primary">Google Gemini</strong> и
              сохраните настройки.
            </p>
            {onApplyPreset && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() =>
                    applyPreset({
                      provider: 'gemini',
                      model: 'gemini-2.5-flash',
                    })
                  }
                  className="inline-flex min-h-[32px] items-center rounded-[4px] border border-hairline bg-card px-3 text-[11px] font-semibold text-ink-primary hover:border-pine"
                >
                  Выбрать Google Gemini
                </button>
              </div>
            )}
          </section>

          {/* Security Note */}
          <div className="flex items-start gap-2.5 rounded-instrument border border-hairline bg-paper p-3 text-ink-secondary">
            <ShieldCheck size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-pine" />
            <p className="text-[11px] leading-relaxed">
              <strong className="text-ink-primary">Безопасность:</strong> ключ хранится{' '}
              <strong className="text-ink-primary">только локально</strong> на вашем
              устройстве в базе браузера/приложения и не передаётся третьим лицам.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-hairline bg-recessed px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
          >
            Понятно
          </button>
        </div>
      </div>
    </div>
  );
};
