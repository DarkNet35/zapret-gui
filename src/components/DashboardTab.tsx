import React, { useMemo, useState } from 'react';
import {
  Power,
  Search,
  Check,
  Play,
  Terminal,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { AppStatus, LogEntry, StrategyInfo, ZapretSettings } from '../../shared/types';
import { Switch } from './Switch';

interface Props {
  status: AppStatus | null;
  settings: ZapretSettings | null;
  strategies: StrategyInfo[];
  selectedStrategy: string;
  onSelectStrategy: (fileName: string) => void;
  onStart: (fileName: string) => Promise<void>;
  onStop: () => Promise<void>;
  onInstallService: (fileName: string) => Promise<void>;
  onRemoveService: () => Promise<void>;
  onNavigateSettings: () => void;
  onNavigateTester: () => void;
  busy: boolean;
  logs: LogEntry[];
  onClearLogs: () => void;
}

export const DashboardTab: React.FC<Props> = ({
  status,
  settings,
  strategies,
  selectedStrategy,
  onSelectStrategy,
  onStart,
  onStop,
  onInstallService,
  onRemoveService,
  onNavigateSettings,
  onNavigateTester,
  busy,
  logs,
  onClearLogs,
}) => {
  const [search, setSearch] = useState('');
  const [logsOpen, setLogsOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return strategies;
    return strategies.filter((s) => s.name.toLowerCase().includes(q));
  }, [strategies, search]);

  const isRunning = Boolean(status?.winwsRunning);
  const serviceRunning = status?.serviceState === 'RUNNING';
  const serviceInstalled = status?.serviceState !== 'NOT_INSTALLED';
  const selectedName = selectedStrategy.replace(/\.bat$/i, '');

  const handlePrimaryToggle = async () => {
    if (isRunning) {
      if (serviceRunning) {
        await onRemoveService();
      } else {
        await onStop();
      }
    } else if (selectedStrategy) {
      await onStart(selectedStrategy);
    }
  };

  const handleAutostartSwitch = async (enable: boolean) => {
    if (enable) {
      if (selectedStrategy) await onInstallService(selectedStrategy);
    } else {
      await onRemoveService();
    }
  };

  return (
    <div className="flex h-full w-full min-h-0 gap-5 p-5">
      {/* Left Column: Modern Connection Panel */}
      <div className="flex w-[340px] shrink-0 flex-col gap-4">
        {/* Main Power Card */}
        <div
          className="flex flex-col items-center rounded-2xl border p-6 text-center"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Tactile Power Circle */}
          <button
            disabled={busy || (!isRunning && !selectedStrategy)}
            onClick={handlePrimaryToggle}
            aria-label={isRunning ? 'Отключить обход' : 'Включить обход'}
            className="tactile flex size-24 items-center justify-center rounded-full border-2 cursor-pointer disabled:opacity-40"
            style={{
              background: isRunning ? 'var(--green-soft)' : 'var(--bg-elevated)',
              borderColor: isRunning ? 'var(--green)' : 'var(--border-strong)',
              color: isRunning ? 'var(--green)' : 'var(--text-primary)',
            }}
          >
            <Power className="size-9" strokeWidth={2} />
          </button>

          <h1 className="mt-5 text-[22px] font-semibold tracking-tight text-white">
            {isRunning ? 'Обход включён' : 'Обход выключен'}
          </h1>

          <p className="mt-1 text-[13px] truncate max-w-full" style={{ color: 'var(--text-secondary)' }}>
            {isRunning && status?.activeStrategy
              ? status.activeStrategy
              : selectedName || 'Выберите стратегию справа'}
          </p>

          <button
            disabled={busy || (!isRunning && !selectedStrategy)}
            onClick={handlePrimaryToggle}
            className="tactile mt-5 w-full rounded-xl py-2.5 text-[14px] font-semibold cursor-pointer disabled:opacity-40"
            style={
              isRunning
                ? {
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-default)',
                  }
                : {
                    background: 'var(--accent-white)',
                    color: '#09090b',
                  }
            }
          >
            {busy
              ? 'Подождите…'
              : isRunning
              ? serviceRunning
                ? 'Отключить службу'
                : 'Отключить'
              : 'Подключить'}
          </button>

          {!isRunning && (
            <button
              onClick={onNavigateTester}
              className="tactile mt-2.5 inline-flex items-center gap-1.5 text-[12px] font-medium hover:text-white cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Sparkles className="size-3.5" />
              Не знаете какую выбрать? Автоподбор
            </button>
          )}
        </div>

        {/* Autostart & Quick Params */}
        <div
          className="flex flex-col divide-y rounded-2xl border"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <div className="text-[13px] font-medium text-white">Автозапуск Windows</div>
              <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                {serviceInstalled
                  ? `Служба: ${status?.serviceStrategy ?? 'установлена'}`
                  : 'Работает в фоне после перезагрузки'}
              </div>
            </div>
            <Switch
              checked={serviceInstalled}
              disabled={busy || (!serviceInstalled && !selectedStrategy)}
              onChange={handleAutostartSwitch}
              ariaLabel="Автозапуск Windows"
            />
          </div>

          {serviceInstalled && selectedName && status?.serviceStrategy !== selectedName && (
            <div className="px-4 py-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                disabled={busy}
                onClick={() => onInstallService(selectedStrategy)}
                className="tactile w-full rounded-lg py-1.5 text-[12px] font-medium cursor-pointer"
                style={{
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                }}
              >
                Переключить службу на «{selectedName}»
              </button>
            </div>
          )}

          <button
            onClick={onNavigateSettings}
            className="flex items-center justify-between px-4 py-3 text-left hover:bg-[var(--bg-elevated)] transition-colors rounded-b-2xl cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="space-y-1">
              <div className="text-[13px] font-medium text-white">Параметры фильтров</div>
              <div className="flex flex-wrap gap-1.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                <span className="rounded-md px-2 py-0.5" style={{ background: 'var(--bg-elevated)' }}>
                  Игры: {settings?.gameFilter.mode === 'disabled' ? 'выкл' : settings?.gameFilter.mode}
                </span>
                <span className="rounded-md px-2 py-0.5" style={{ background: 'var(--bg-elevated)' }}>
                  IPSet: {settings?.ipsetMode ?? '—'}
                </span>
                <span className="rounded-md px-2 py-0.5" style={{ background: 'var(--bg-elevated)' }}>
                  YT: {settings?.youtubeWS ?? '—'}
                </span>
              </div>
            </div>
          </button>
        </div>

        {(serviceInstalled || status?.winDivertState === 'RUNNING') && (
          <button
            disabled={busy}
            onClick={onRemoveService}
            className="tactile inline-flex items-center justify-center gap-2 rounded-xl border py-2 text-[12px] font-medium hover:bg-[var(--red-soft)] cursor-pointer disabled:opacity-40"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Trash2 className="size-3.5" />
            Полностью удалить службы и драйвер
          </button>
        )}
      </div>

      {/* Right Column: Clean Strategy Selector + Optional Log Drawer */}
      <div className="flex flex-1 flex-col min-w-0 min-h-0 gap-3">
        <div
          className="flex flex-1 flex-col min-h-0 rounded-2xl border overflow-hidden"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Header & Search */}
          <div
            className="flex items-center justify-between gap-4 border-b px-5 py-3.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h2 className="text-[15px] font-semibold text-white">Стратегии обхода</h2>
              <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                Выберите профиль или дважды кликните для быстрого запуска
              </p>
            </div>

            <div
              className="flex items-center gap-2 rounded-xl border px-3 py-1.5 w-60"
              style={{
                background: 'var(--bg-input)',
                borderColor: 'var(--border-default)',
              }}
            >
              <Search className="size-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск…"
                className="w-full bg-transparent text-[13px] text-white outline-none placeholder:text-[var(--text-muted)]"
              />
              {search && (
                <button
                  aria-label="Очистить"
                  onClick={() => setSearch('')}
                  className="text-[var(--text-muted)] hover:text-white cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Strategy List */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
            {filtered.map((s) => {
              const selected = s.fileName === selectedStrategy;
              const active = status?.activeStrategy === s.name && isRunning;
              return (
                <div
                  key={s.fileName}
                  onClick={() => onSelectStrategy(s.fileName)}
                  onDoubleClick={() => {
                    if (!busy && !serviceRunning) void onStart(s.fileName);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectStrategy(s.fileName);
                    }
                  }}
                  className="group flex items-center justify-between rounded-xl px-3.5 py-2.5 transition-colors cursor-pointer"
                  style={{
                    background: active
                      ? 'var(--green-soft)'
                      : selected
                      ? 'var(--bg-elevated)'
                      : 'transparent',
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors"
                      style={{
                        borderColor: active
                          ? 'var(--green)'
                          : selected
                          ? '#ffffff'
                          : 'var(--border-strong)',
                        background: active
                          ? 'var(--green)'
                          : selected
                          ? '#ffffff'
                          : 'transparent',
                        color: '#09090b',
                      }}
                    >
                      {(selected || active) && <Check className="size-3" strokeWidth={3} />}
                    </div>
                    <span
                      className="truncate text-[14px]"
                      style={{
                        color: active || selected ? '#ffffff' : 'var(--text-secondary)',
                        fontWeight: active || selected ? 500 : 400,
                      }}
                    >
                      {s.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {active ? (
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                        style={{ background: 'rgba(16,185,129,0.2)', color: 'var(--green)' }}
                      >
                        Активна
                      </span>
                    ) : (
                      !serviceRunning && (
                        <button
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectStrategy(s.fileName);
                            void onStart(s.fileName);
                          }}
                          className="tactile opacity-0 group-hover:opacity-100 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-medium cursor-pointer"
                          style={{
                            background: 'var(--bg-hover)',
                            color: '#ffffff',
                          }}
                        >
                          <Play className="size-3 fill-current" />
                          Запустить
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Collapsible Clean Log Bar */}
        <div
          className="rounded-2xl border overflow-hidden"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between px-4 py-2.5">
            <button
              onClick={() => setLogsOpen(!logsOpen)}
              className="flex items-center gap-2 text-[12px] font-medium text-[var(--text-secondary)] hover:text-white cursor-pointer"
            >
              <Terminal className="size-3.5" />
              Журнал событий ({logs.length})
              {logsOpen ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
            </button>
            {logs.length > 0 && (
              <button
                onClick={onClearLogs}
                className="text-[12px] text-[var(--text-muted)] hover:text-white cursor-pointer"
              >
                Очистить
              </button>
            )}
          </div>
          {logsOpen && (
            <div
              className="h-32 overflow-y-auto border-t px-4 py-2.5 font-mono-code text-[12px] space-y-1"
              style={{ background: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              {logs.length === 0 ? (
                <div style={{ color: 'var(--text-muted)' }}>Пока нет записей</div>
              ) : (
                logs.map((l, idx) => (
                  <div key={idx} className="flex gap-3">
                    <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {l.timestamp}
                    </span>
                    <span
                      style={{
                        color:
                          l.level === 'error'
                            ? 'var(--red)'
                            : l.level === 'warn'
                            ? 'var(--amber)'
                            : l.level === 'success'
                            ? 'var(--green)'
                            : 'var(--text-secondary)',
                      }}
                    >
                      {l.message}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
