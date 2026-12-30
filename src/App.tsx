import React, { useCallback, useEffect, useState } from 'react';
import { Minus, Square, X, ShieldAlert, FolderOpen } from 'lucide-react';
import type {
  AppStatus,
  LogEntry,
  StrategyInfo,
  StrategyTestResult,
  TestProgressEvent,
  ZapretSettings,
} from '../shared/types';
import { DashboardTab } from './components/DashboardTab';
import { SettingsTab } from './components/SettingsTab';
import { TesterTab } from './components/TesterTab';
import { ListsTab } from './components/ListsTab';
import { DiagnosticsTab } from './components/DiagnosticsTab';

type TabId = 'dashboard' | 'tester' | 'settings' | 'lists' | 'diagnostics';

interface StatusNotice {
  id: number;
  ok: boolean;
  message: string;
}

const NAV_TABS: { id: TabId; label: string }[] = [
  { id: 'dashboard', label: 'Главная' },
  { id: 'tester', label: 'Автоподбор' },
  { id: 'settings', label: 'Настройки' },
  { id: 'lists', label: 'Списки' },
  { id: 'diagnostics', label: 'Диагностика' },
];

export default function App() {
  const [tab, setTab] = useState<TabId>('dashboard');
  const [status, setStatus] = useState<AppStatus | null>(null);
  const [strategies, setStrategies] = useState<StrategyInfo[]>([]);
  const [selectedStrategy, setSelectedStrategy] = useState<string>('');
  const [settings, setSettings] = useState<ZapretSettings | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<StatusNotice | null>(null);

  const [testProgress, setTestProgress] = useState<TestProgressEvent | null>(null);
  const [testResults, setTestResults] = useState<StrategyTestResult[]>([]);

  const notify = useCallback((ok: boolean, message: string) => {
    const id = Date.now();
    setNotice({ id, ok, message });
    setTimeout(() => {
      setNotice((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }, []);

  const refreshAll = useCallback(async () => {
    const [st, strats, sets] = await Promise.all([
      window.zapretAPI.getStatus(),
      window.zapretAPI.getStrategies(),
      window.zapretAPI.getSettings(),
    ]);
    setStatus(st);
    setStrategies(strats);
    setSettings(sets);
    setSelectedStrategy((prev) => {
      if (prev && strats.some((s) => s.fileName === prev)) return prev;
      if (st.serviceStrategy) {
        const match = strats.find((s) => s.name === st.serviceStrategy);
        if (match) return match.fileName;
      }
      return strats[0]?.fileName ?? '';
    });
  }, []);

  useEffect(() => {
    void refreshAll();

    const offLog = window.zapretAPI.onLog((entry) => {
      setLogs((prev) => [...prev.slice(-250), entry]);
    });
    const offStatus = window.zapretAPI.onStatusChanged((st) => {
      setStatus(st);
    });
    const offTest = window.zapretAPI.onTestProgress((ev) => {
      setTestProgress(ev);
      if (ev.phase === 'starting') {
        setTestResults([]);
      } else if (ev.result) {
        setTestResults((prev) => {
          const filtered = prev.filter((x) => x.strategy !== ev.result!.strategy);
          return [...filtered, ev.result!];
        });
      }
    });

    return () => {
      offLog();
      offStatus();
      offTest();
    };
  }, [refreshAll]);

  const handleStart = async (fileName: string) => {
    setBusy(true);
    const res = await window.zapretAPI.startStrategy(fileName);
    notify(res.ok, res.message);
    await refreshAll();
    setBusy(false);
  };

  const handleStop = async () => {
    setBusy(true);
    const res = await window.zapretAPI.stopStrategy();
    notify(res.ok, res.message);
    await refreshAll();
    setBusy(false);
  };

  const handleInstallService = async (fileName: string) => {
    setBusy(true);
    const res = await window.zapretAPI.installService(fileName);
    notify(res.ok, res.message);
    await refreshAll();
    setBusy(false);
  };

  const handleRemoveService = async () => {
    setBusy(true);
    const res = await window.zapretAPI.removeService();
    notify(res.ok, res.message);
    await refreshAll();
    setBusy(false);
  };

  const handleStartTests = async (fileNames: string[]) => {
    setTestResults([]);
    const res = await window.zapretAPI.startTests(fileNames);
    if (!res.ok) notify(false, res.message);
  };

  const handleCancelTests = async () => {
    const res = await window.zapretAPI.cancelTests();
    notify(res.ok, res.message);
  };

  const handleApplyTestedStrategy = async (fileName: string, asService: boolean) => {
    setSelectedStrategy(fileName);
    setTab('dashboard');
    if (asService) {
      await handleInstallService(fileName);
    } else {
      await handleStart(fileName);
    }
  };

  return (
    <div
      className="flex h-dvh w-screen flex-col select-none"
      style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      {/* Modern Frameless Top Bar with Pill Navigation */}
      <header
        className="titlebar-drag flex h-13 shrink-0 items-center justify-between border-b pl-5 pr-2"
        style={{ background: 'var(--bg-app)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <span
            className="size-2.5 rounded-full"
            style={{
              background: status?.winwsRunning ? 'var(--green)' : 'rgba(255,255,255,0.25)',
            }}
          />
          <span className="text-[15px] font-semibold tracking-tight text-white">Zapret.GUI</span>
          <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            {status?.localVersion ?? '2.0.0'}
          </span>
        </div>

        {/* Centered Pill Nav */}
        <nav
          className="titlebar-no-drag flex items-center gap-1 rounded-xl p-1 border"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {NAV_TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className="tactile rounded-lg px-3.5 py-1 text-[13px] font-medium cursor-pointer"
                style={{
                  background: active ? 'var(--bg-hover)' : 'transparent',
                  color: active ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Admin prompt + Window buttons */}
        <div className="titlebar-no-drag flex items-center gap-1.5">
          {status && !status.isAdmin && (
            <button
              onClick={() => window.zapretAPI.relaunchAsAdmin()}
              className="tactile mr-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium cursor-pointer"
              style={{
                background: 'var(--amber-soft)',
                color: '#fcd34d',
              }}
            >
              <ShieldAlert className="size-3.5" />
              От админа
            </button>
          )}

          <button
            aria-label="Свернуть"
            onClick={() => window.zapretAPI.windowMinimize()}
            className="flex size-8 items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Minus className="size-4" />
          </button>
          <button
            aria-label="Развернуть"
            onClick={() => window.zapretAPI.windowMaximize()}
            className="flex size-8 items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Square className="size-3.5" />
          </button>
          <button
            aria-label="Закрыть"
            onClick={() => window.zapretAPI.windowClose()}
            className="flex size-8 items-center justify-center rounded-lg hover:bg-[#dc2626] hover:text-white cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="size-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative flex-1 min-h-0 overflow-hidden">
        {tab === 'dashboard' && (
          <DashboardTab
            status={status}
            settings={settings}
            strategies={strategies}
            selectedStrategy={selectedStrategy}
            onSelectStrategy={setSelectedStrategy}
            onStart={handleStart}
            onStop={handleStop}
            onInstallService={handleInstallService}
            onRemoveService={handleRemoveService}
            onNavigateSettings={() => setTab('settings')}
            onNavigateTester={() => setTab('tester')}
            busy={busy}
            logs={logs}
            onClearLogs={() => setLogs([])}
          />
        )}
        {tab === 'tester' && (
          <TesterTab
            strategies={strategies}
            progress={testProgress}
            results={testResults}
            onStartTests={handleStartTests}
            onCancelTests={handleCancelTests}
            onApplyStrategy={handleApplyTestedStrategy}
            notify={notify}
          />
        )}
        {tab === 'settings' && (
          <SettingsTab settings={settings} onRefresh={refreshAll} notify={notify} />
        )}
        {tab === 'lists' && <ListsTab notify={notify} />}
        {tab === 'diagnostics' && <DiagnosticsTab notify={notify} />}

        {/* Clean Floating Pill Toast */}
        {notice && (
          <div
            className="fixed bottom-12 left-1/2 -translate-x-1/2 z-50 rounded-full border px-4 py-2 text-[13px] font-medium shadow-xl"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: notice.ok ? 'rgba(16,185,129,0.4)' : 'rgba(239,68,68,0.4)',
              color: notice.ok ? '#a7f3d0' : '#fca5a5',
            }}
          >
            {notice.message}
          </div>
        )}
      </main>

      {/* Minimal Bottom Bar */}
      <footer
        className="flex h-8 shrink-0 items-center justify-between border-t px-5 text-[12px]"
        style={{
          background: 'var(--bg-app)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-muted)',
        }}
      >
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="size-1.5 rounded-full"
              style={{
                background: status?.winwsRunning ? 'var(--green)' : 'rgba(255,255,255,0.2)',
              }}
            />
            {status?.winwsRunning
              ? `Работает: ${status.activeStrategy ?? 'winws2'}`
              : 'Остановлено'}
          </span>
          <span>Драйвер: {status?.winDivertState === 'RUNNING' ? 'активен' : 'выключен'}</span>
        </div>

        <div className="flex items-center gap-4">
          <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-white">
            <input
              type="checkbox"
              checked={status?.minimizeToTray ?? true}
              onChange={async (e) => {
                await window.zapretAPI.setMinimizeToTray(e.target.checked);
                await refreshAll();
              }}
              className="accent-white"
            />
            Сворачивать в трей
          </label>
          <button
            onClick={() => window.zapretAPI.openFolder()}
            className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
          >
            <FolderOpen className="size-3.5" />
            Папка zapret
          </button>
        </div>
      </footer>
    </div>
  );
}
