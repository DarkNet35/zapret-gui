import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Trash2,
  Wrench,
  RotateCcw,
} from 'lucide-react';
import type { DiagnosticItem } from '../../shared/types';

interface Props {
  notify: (ok: boolean, message: string) => void;
}

export const DiagnosticsTab: React.FC<Props> = ({ notify }) => {
  const [items, setItems] = useState<DiagnosticItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const run = async () => {
    setLoading(true);
    const res = await window.zapretAPI.runDiagnostics();
    setItems(res);
    setLoading(false);
  };

  useEffect(() => {
    void run();
  }, []);

  const runAction = async (action: string) => {
    setBusyAction(action);
    let res = { ok: false, message: 'Неизвестное действие' };
    if (action === 'fix_timestamps') {
      res = await window.zapretAPI.fixTcpTimestamps();
    } else if (action === 'remove_conflicts') {
      res = await window.zapretAPI.removeConflictingServices();
    } else if (action === 'clear_discord_cache') {
      res = await window.zapretAPI.clearDiscordCache();
    } else if (action === 'force_clean_divert') {
      res = await window.zapretAPI.forceCleanDivert();
    } else if (action === 'reset_network') {
      res = await window.zapretAPI.resetNetworkStack();
    }
    notify(res.ok, res.message);
    setBusyAction(null);
    await run();
  };

  return (
    <div className="flex h-full w-full flex-col gap-4 p-5 min-h-0">
      {/* Header & Quick Repair */}
      <div
        className="rounded-2xl border p-5"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-[18px] font-semibold text-white">Диагностика системы</h2>
            <p className="mt-0.5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              Проверка служб, драйвера WinDivert и конфликтующих программ
            </p>
          </div>
          <button
            disabled={loading}
            onClick={run}
            className="tactile inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-zinc-950 cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Проверка…' : 'Проверить снова'}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            disabled={busyAction !== null}
            onClick={() => runAction('clear_discord_cache')}
            className="tactile inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-[12px] font-medium text-white hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-default)' }}
          >
            <Trash2 className="size-3.5" />
            Очистить кэш Discord
          </button>
          <button
            disabled={busyAction !== null}
            onClick={() => runAction('force_clean_divert')}
            className="tactile inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-[12px] font-medium text-white hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-default)' }}
          >
            <Wrench className="size-3.5" />
            Очистить драйвер WinDivert
          </button>
          <button
            disabled={busyAction !== null}
            onClick={() => runAction('reset_network')}
            className="tactile inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-[12px] font-medium cursor-pointer disabled:opacity-40"
            style={{
              background: 'var(--red-soft)',
              borderColor: 'rgba(239,68,68,0.35)',
              color: '#fca5a5',
            }}
          >
            <RotateCcw className="size-3.5" />
            Сбросить сетевой стек (winsock / IP / DNS)
          </button>
        </div>
      </div>

      {/* Diagnostic List */}
      <div
        className="flex-1 min-h-0 overflow-y-auto rounded-2xl border divide-y"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {items.map((item) => (
          <div
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-start gap-3.5 min-w-0">
              {item.status === 'ok' ? (
                <CheckCircle2 className="size-5 shrink-0 mt-0.5" style={{ color: 'var(--green)' }} />
              ) : item.status === 'warn' ? (
                <AlertTriangle className="size-5 shrink-0 mt-0.5" style={{ color: 'var(--amber)' }} />
              ) : (
                <XCircle className="size-5 shrink-0 mt-0.5" style={{ color: 'var(--red)' }} />
              )}
              <div>
                <div className="text-[14px] font-medium text-white">{item.title}</div>
                <div className="text-[12px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {item.details}
                </div>
              </div>
            </div>

            {item.action && item.actionLabel && (
              <button
                disabled={busyAction !== null}
                onClick={() => runAction(item.action!)}
                className="tactile shrink-0 rounded-xl bg-white px-3.5 py-1.5 text-[12px] font-semibold text-zinc-950 cursor-pointer disabled:opacity-40"
              >
                {item.actionLabel}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
