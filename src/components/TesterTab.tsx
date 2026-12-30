import React, { useMemo, useState } from 'react';
import {
  Play,
  Square,
  Check,
  CheckSquare,
  Sparkles,
  Terminal,
  Trophy,
} from 'lucide-react';
import type {
  StrategyInfo,
  StrategyTestResult,
  TestProgressEvent,
} from '../../shared/types';

interface Props {
  strategies: StrategyInfo[];
  progress: TestProgressEvent | null;
  results: StrategyTestResult[];
  onStartTests: (fileNames: string[]) => Promise<void>;
  onCancelTests: () => Promise<void>;
  onApplyStrategy: (fileName: string, asService: boolean) => Promise<void>;
  notify: (ok: boolean, message: string) => void;
}

export const TesterTab: React.FC<Props> = ({
  strategies,
  progress,
  results,
  onStartTests,
  onCancelTests,
  onApplyStrategy,
  notify,
}) => {
  // Start with ZERO selected by default so the user explicitly chooses or clicks "Выбрать все"
  const [selected, setSelected] = useState<string[]>([]);

  const isRunning = progress?.phase === 'starting' || progress?.phase === 'testing';
  const allSelected = strategies.length > 0 && selected.length === strategies.length;

  const ranked = useMemo(() => {
    return [...results].sort((a, b) => {
      if (b.passed !== a.passed) return b.passed - a.passed;
      return (a.avgLatencyMs ?? 99999) - (b.avgLatencyMs ?? 99999);
    });
  }, [results]);

  const best = ranked.length > 0 && ranked[0].passed > 0 ? ranked[0] : null;

  const toggleItem = (fileName: string) => {
    if (isRunning) return;
    setSelected((prev) =>
      prev.includes(fileName) ? prev.filter((x) => x !== fileName) : [...prev, fileName]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelected([]);
    } else {
      setSelected(strategies.map((s) => s.fileName));
    }
  };

  const selectPopular = () => {
    setSelected(
      strategies
        .filter((s) =>
          [
            'general.bat',
            'general (ALT).bat',
            'general (ALT2).bat',
            'general (ALT3).bat',
            'general (ALT4).bat',
            'general (FAKE TLS AUTO).bat',
            'general (SIMPLE FAKE).bat',
          ].includes(s.fileName)
        )
        .map((s) => s.fileName)
    );
  };

  const handleRun = () => {
    if (selected.length > 0) {
      void onStartTests(selected);
    } else {
      const all = strategies.map((s) => s.fileName);
      setSelected(all);
      void onStartTests(all);
    }
  };

  const pct =
    progress && progress.totalStrategies > 0
      ? Math.round((progress.currentIndex / progress.totalStrategies) * 100)
      : 0;

  return (
    <div className="flex h-full w-full flex-col gap-4 p-5 min-h-0">
      {/* Top Action Card */}
      <div
        className="rounded-2xl border p-5"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-[18px] font-semibold text-white">Автоподбор рабочей стратегии</h2>
            <p className="mt-0.5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              Выберите нужные стратегии ниже или запустите проверку сразу для всех ({strategies.length})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              disabled={isRunning}
              onClick={toggleSelectAll}
              className="tactile inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-[13px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
              style={{
                background: 'var(--bg-elevated)',
                borderColor: 'var(--border-default)',
                color: '#ffffff',
              }}
            >
              <CheckSquare className="size-4" />
              {allSelected ? 'Снять выбор' : `Выбрать все (${strategies.length})`}
            </button>

            <button
              disabled={isRunning}
              onClick={selectPopular}
              className="tactile inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[13px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
              style={{
                background: 'transparent',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <Sparkles className="size-3.5" />
              Популярные (7)
            </button>

            {isRunning ? (
              <button
                onClick={onCancelTests}
                className="tactile inline-flex items-center gap-2 rounded-xl px-5 py-2 text-[13px] font-semibold cursor-pointer"
                style={{
                  background: 'var(--red-soft)',
                  color: '#fca5a5',
                  border: '1px solid rgba(239,68,68,0.35)',
                }}
              >
                <Square className="size-3.5 fill-current" />
                Остановить
              </button>
            ) : (
              <button
                onClick={handleRun}
                className="tactile inline-flex items-center gap-2 rounded-xl px-5 py-2 text-[13px] font-semibold cursor-pointer"
                style={{
                  background: 'var(--accent-white)',
                  color: '#09090b',
                }}
              >
                <Play className="size-3.5 fill-current" />
                {selected.length > 0
                  ? `Запустить тест (${selected.length})`
                  : `Протестировать все (${strategies.length})`}
              </button>
            )}

            <button
              onClick={async () => {
                const res = await window.zapretAPI.launchOriginalTestScript();
                notify(res.ok, res.message);
              }}
              title="Открыть оригинальный PowerShell-скрипт test zapret.ps1"
              className="tactile inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <Terminal className="size-3.5" />
              PS1
            </button>
          </div>
        </div>

        {/* Selectable Strategy Chips */}
        <div className="mt-4 flex flex-wrap gap-2 max-h-28 overflow-y-auto pr-1">
          {strategies.map((s) => {
            const isChecked = selected.includes(s.fileName);
            return (
              <button
                key={s.fileName}
                disabled={isRunning}
                onClick={() => toggleItem(s.fileName)}
                className="tactile inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] font-medium cursor-pointer disabled:opacity-50"
                style={{
                  background: isChecked ? 'rgba(255,255,255,0.12)' : 'var(--bg-input)',
                  borderColor: isChecked ? 'rgba(255,255,255,0.45)' : 'var(--border-subtle)',
                  color: isChecked ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <span
                  className="flex size-3.5 items-center justify-center rounded-[4px] border"
                  style={{
                    background: isChecked ? '#ffffff' : 'transparent',
                    borderColor: isChecked ? '#ffffff' : 'var(--border-strong)',
                    color: '#09090b',
                  }}
                >
                  {isChecked && <Check className="size-2.5" strokeWidth={3.5} />}
                </span>
                {s.name}
              </button>
            );
          })}
        </div>

        {/* Progress Bar */}
        {progress && (
          <div className="mt-4 pt-3.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between text-[12px] mb-2">
              <span className="text-white font-medium">
                {progress.phase === 'testing' && progress.currentStrategy
                  ? `Проверяется: ${progress.currentStrategy}`
                  : progress.phase === 'done'
                  ? 'Проверка завершена'
                  : progress.phase === 'cancelled'
                  ? 'Проверка остановлена'
                  : 'Подготовка…'}
              </span>
              <span className="tabular" style={{ color: 'var(--text-secondary)' }}>
                {progress.currentIndex} из {progress.totalStrategies} ({pct}%)
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: 'var(--bg-input)' }}>
              <div
                className="h-full rounded-full bg-white transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Best Result Highlight */}
      {best && !isRunning && (
        <div
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-3.5"
          style={{
            background: 'var(--green-soft)',
            borderColor: 'rgba(16, 185, 129, 0.35)',
          }}
        >
          <div className="flex items-center gap-3">
            <Trophy className="size-5 shrink-0" style={{ color: 'var(--green)' }} />
            <div>
              <div className="text-[14px] font-semibold text-white">
                Лучшая стратегия: {best.strategy}
              </div>
              <div className="text-[12px] tabular" style={{ color: '#a7f3d0' }}>
                Доступно {best.passed} из {best.total} сервисов
                {best.avgLatencyMs !== null ? ` · средний отклик ${best.avgLatencyMs} мс` : ''}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onApplyStrategy(`${best.strategy}.bat`, false)}
              className="tactile rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-zinc-950 cursor-pointer"
            >
              Включить
            </button>
            <button
              onClick={() => onApplyStrategy(`${best.strategy}.bat`, true)}
              className="tactile rounded-xl border px-4 py-2 text-[13px] font-medium text-white cursor-pointer"
              style={{
                background: 'rgba(9,9,11,0.45)',
                borderColor: 'rgba(255,255,255,0.2)',
              }}
            >
              В автозапуск
            </button>
          </div>
        </div>
      )}

      {/* Results Area */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1">
        {ranked.length === 0 ? (
          <div
            className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed p-8 text-center"
            style={{ borderColor: 'var(--border-default)' }}
          >
            <div className="text-[15px] font-medium text-white">Готово к проверке</div>
            <p className="mt-1 max-w-md text-[13px]" style={{ color: 'var(--text-muted)' }}>
              Отметьте интересующие стратегии выше или нажмите «Протестировать все» — приложение проверит Discord, YouTube, Google и Cloudflare и отсортирует результаты от лучшего к худшему.
            </p>
          </div>
        ) : (
          ranked.map((r, idx) => {
            const ratio = r.total > 0 ? r.passed / r.total : 0;
            return (
              <div
                key={r.strategy}
                className="rounded-2xl border p-4"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex size-7 items-center justify-center rounded-lg text-[12px] font-semibold tabular"
                      style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                    >
                      {idx + 1}
                    </span>
                    <span className="text-[14px] font-semibold text-white">{r.strategy}</span>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[12px] font-semibold tabular"
                      style={{
                        background:
                          ratio >= 0.85
                            ? 'var(--green-soft)'
                            : ratio >= 0.5
                            ? 'var(--amber-soft)'
                            : 'var(--red-soft)',
                        color:
                          ratio >= 0.85
                            ? 'var(--green)'
                            : ratio >= 0.5
                            ? 'var(--amber)'
                            : 'var(--red)',
                      }}
                    >
                      {r.passed} / {r.total}
                    </span>
                    {r.avgLatencyMs !== null && (
                      <span className="text-[12px] tabular" style={{ color: 'var(--text-muted)' }}>
                        {r.avgLatencyMs} мс
                      </span>
                    )}
                  </div>

                  {!isRunning && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onApplyStrategy(`${r.strategy}.bat`, false)}
                        className="tactile rounded-lg border px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-default)' }}
                      >
                        Включить
                      </button>
                      <button
                        onClick={() => onApplyStrategy(`${r.strategy}.bat`, true)}
                        className="tactile rounded-lg border px-3 py-1.5 text-[12px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      >
                        В службу
                      </button>
                    </div>
                  )}
                </div>

                {r.error ? (
                  <div className="mt-2 text-[12px]" style={{ color: 'var(--red)' }}>
                    {r.error}
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {r.results.map((t) => (
                      <span
                        key={t.name}
                        title={`${t.name}: ${t.statusText}${t.latencyMs ? ` (${t.latencyMs} мс)` : ''}`}
                        className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          background: t.ok ? 'var(--green-soft)' : 'var(--red-soft)',
                          color: t.ok ? '#6ee7b7' : '#fca5a5',
                        }}
                      >
                        {t.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
