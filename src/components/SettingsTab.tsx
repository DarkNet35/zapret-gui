import React, { useEffect, useState } from 'react';
import { ExternalLink, Download, RefreshCw } from 'lucide-react';
import type {
  GameFilterMode,
  HostsCheckResult,
  IpsetMode,
  UpdateCheckResult,
  YoutubeWSMode,
  ZapretSettings,
} from '../../shared/types';
import { Switch } from './Switch';

interface Props {
  settings: ZapretSettings | null;
  onRefresh: () => Promise<void>;
  notify: (ok: boolean, message: string) => void;
}

export const SettingsTab: React.FC<Props> = ({ settings, onRefresh, notify }) => {
  const [gfMode, setGfMode] = useState<GameFilterMode>('disabled');
  const [tcpRange, setTcpRange] = useState('1024-65535');
  const [udpRange, setUdpRange] = useState('1024-65535');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [hostsResult, setHostsResult] = useState<HostsCheckResult | null>(null);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);

  useEffect(() => {
    if (settings) {
      setGfMode(settings.gameFilter.mode);
      setTcpRange(settings.gameFilter.tcpRange);
      setUdpRange(settings.gameFilter.udpRange);
    }
  }, [settings]);

  if (!settings) {
    return (
      <div className="p-8 text-[13px]" style={{ color: 'var(--text-muted)' }}>
        Загрузка настроек…
      </div>
    );
  }

  const handleSaveGameFilter = async () => {
    setBusyKey('gf');
    const res = await window.zapretAPI.saveGameFilter({
      mode: gfMode,
      tcpRange,
      udpRange,
    });
    notify(res.ok, res.message);
    await onRefresh();
    setBusyKey(null);
  };

  const handleIpsetMode = async (mode: IpsetMode) => {
    setBusyKey('ipset');
    const res = await window.zapretAPI.setIpsetMode(mode);
    notify(res.ok, res.message);
    await onRefresh();
    setBusyKey(null);
  };

  const handleYoutubeWS = async (mode: YoutubeWSMode) => {
    setBusyKey('yt');
    const res = await window.zapretAPI.setYoutubeWS(mode);
    notify(res.ok, res.message);
    await onRefresh();
    setBusyKey(null);
  };

  const handleFakeChange = async (target: 'discord' | 'game', value: string) => {
    setBusyKey(`fake-${target}`);
    const res = await window.zapretAPI.replaceActiveFake(target, value);
    notify(res.ok, res.message);
    await onRefresh();
    setBusyKey(null);
  };

  const handleUpdateIpset = async () => {
    setBusyKey('ipset-upd');
    const res = await window.zapretAPI.updateIpsetList();
    notify(res.ok, res.message);
    await onRefresh();
    setBusyKey(null);
  };

  const handleCheckHosts = async () => {
    setBusyKey('hosts');
    const res = await window.zapretAPI.checkHostsUpdate();
    setHostsResult(res);
    notify(res.ok, res.message);
    setBusyKey(null);
  };

  const handleApplyHosts = async () => {
    if (!hostsResult?.downloadedContent) return;
    setBusyKey('hosts-apply');
    const res = await window.zapretAPI.applyHostsUpdate(hostsResult.downloadedContent);
    notify(res.ok, res.message);
    if (res.ok) {
      setHostsResult({ ...hostsResult, needsUpdate: false, message: 'Файл hosts успешно обновлён.' });
    }
    setBusyKey(null);
  };

  const handleCheckUpdates = async () => {
    setBusyKey('upd');
    const res = await window.zapretAPI.checkZapretUpdates();
    setUpdateResult(res);
    notify(res.ok, res.message);
    setBusyKey(null);
  };

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-3xl space-y-5 pb-6">
        <div>
          <h2 className="text-[20px] font-semibold text-white">Настройки обхода</h2>
          <p className="mt-0.5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
            После изменения параметров перезапустите стратегию или службу на главной странице
          </p>
        </div>

        {/* Group 1: Game Filter */}
        <section
          className="rounded-2xl border p-5 space-y-4"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold text-white">Game Filter</h3>
              <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                Обход для онлайн-игр и голосовых сервисов на портах выше 1023
              </p>
            </div>
            <div
              className="inline-flex rounded-xl p-1 border"
              style={{ background: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              {(
                [
                  { id: 'disabled', label: 'Выкл' },
                  { id: 'all', label: 'TCP + UDP' },
                  { id: 'tcp', label: 'TCP' },
                  { id: 'udp', label: 'UDP' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setGfMode(opt.id)}
                  className="rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer"
                  style={{
                    background: gfMode === opt.id ? 'var(--bg-hover)' : 'transparent',
                    color: gfMode === opt.id ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Диапазон портов TCP
              </label>
              <input
                value={tcpRange}
                onChange={(e) => setTcpRange(e.target.value)}
                className="w-full rounded-xl border px-3.5 py-2 font-mono-code text-[13px] text-white"
                style={{ background: 'var(--bg-input)', borderColor: 'var(--border-default)' }}
              />
            </div>
            <div>
              <label className="block text-[12px] mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Диапазон портов UDP
              </label>
              <input
                value={udpRange}
                onChange={(e) => setUdpRange(e.target.value)}
                className="w-full rounded-xl border px-3.5 py-2 font-mono-code text-[13px] text-white"
                style={{ background: 'var(--bg-input)', borderColor: 'var(--border-default)' }}
              />
            </div>
          </div>

          <button
            disabled={busyKey === 'gf'}
            onClick={handleSaveGameFilter}
            className="tactile rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-zinc-950 cursor-pointer disabled:opacity-40"
          >
            Сохранить Game Filter
          </button>
        </section>

        {/* Group 2: IPSet & YouTube WS */}
        <section
          className="rounded-2xl border divide-y"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="p-5 flex flex-wrap items-center justify-between gap-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="max-w-md">
              <h3 className="text-[15px] font-semibold text-white">IPSet Filter</h3>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Фильтрация по списку IP. Режим «Все IP» включайте только для тестирования игр.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-xl p-1 border"
                style={{ background: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                {(
                  [
                    { id: 'none', label: 'Выкл' },
                    { id: 'loaded', label: 'Список' },
                    { id: 'any', label: 'Все IP' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    disabled={busyKey === 'ipset'}
                    onClick={() => handleIpsetMode(opt.id)}
                    className="rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer"
                    style={{
                      background: settings.ipsetMode === opt.id ? 'var(--bg-hover)' : 'transparent',
                      color: settings.ipsetMode === opt.id ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                disabled={busyKey === 'ipset-upd'}
                onClick={handleUpdateIpset}
                className="tactile inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-medium text-white hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-default)' }}
              >
                <Download className="size-3.5" />
                {busyKey === 'ipset-upd' ? 'Загрузка…' : 'Обновить список'}
              </button>
            </div>
          </div>

          <div className="p-5 flex flex-wrap items-center justify-between gap-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <h3 className="text-[15px] font-semibold text-white">YouTube WS</h3>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Дополнительный профиль для стабильной загрузки видео
              </p>
            </div>
            <div
              className="inline-flex flex-wrap rounded-xl p-1 border"
              style={{ background: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              {(
                [
                  { id: 'disabled', label: 'Выкл' },
                  { id: 'ws-disorder', label: 'ws-disorder' },
                  { id: 'ws-disorder2', label: 'ws-disorder2' },
                  { id: 'ws-fake', label: 'ws-fake' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  disabled={busyKey === 'yt'}
                  onClick={() => handleYoutubeWS(opt.id)}
                  className="rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer"
                  style={{
                    background: settings.youtubeWS === opt.id ? 'var(--bg-hover)' : 'transparent',
                    color: settings.youtubeWS === opt.id ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Group 3: Active Fakes */}
        <section
          className="rounded-2xl border p-5 space-y-4"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h3 className="text-[15px] font-semibold text-white">Активные фейк-пакеты (UDP)</h3>
            <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Бинарные шаблоны для Discord Voice и GameFilter UDP из папки bin
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Discord UDP
              </label>
              <select
                value={
                  settings.activeFakes.available.includes(settings.activeFakes.discord)
                    ? settings.activeFakes.discord
                    : ''
                }
                disabled={busyKey === 'fake-discord'}
                onChange={(e) => handleFakeChange('discord', e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-[13px] text-white"
                style={{ background: 'var(--bg-input)', borderColor: 'var(--border-default)' }}
              >
                {!settings.activeFakes.available.includes(settings.activeFakes.discord) && (
                  <option value="">Выберите файл…</option>
                )}
                {settings.activeFakes.available.map((f) => (
                  <option key={f} value={f} style={{ background: '#111114' }}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                GameFilter UDP
              </label>
              <select
                value={
                  settings.activeFakes.available.includes(settings.activeFakes.game)
                    ? settings.activeFakes.game
                    : ''
                }
                disabled={busyKey === 'fake-game'}
                onChange={(e) => handleFakeChange('game', e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-[13px] text-white"
                style={{ background: 'var(--bg-input)', borderColor: 'var(--border-default)' }}
              >
                {!settings.activeFakes.available.includes(settings.activeFakes.game) && (
                  <option value="">Выберите файл…</option>
                )}
                {settings.activeFakes.available.map((f) => (
                  <option key={f} value={f} style={{ background: '#111114' }}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Group 4: Hosts & Updates */}
        <section
          className="rounded-2xl border p-5 space-y-4"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-[15px] font-semibold text-white">Файл Hosts и обновления</h3>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Помогает с голосовым чатом Discord и веб-версией Telegram
              </p>
            </div>
            <div className="flex items-center gap-2.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              <span>Автопроверка</span>
              <Switch
                checked={settings.autoUpdateCheck}
                onChange={async (checked) => {
                  const res = await window.zapretAPI.setAutoUpdateCheck(checked);
                  notify(res.ok, res.message);
                  await onRefresh();
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              disabled={busyKey === 'hosts'}
              onClick={handleCheckHosts}
              className="tactile rounded-xl border px-4 py-2 text-[13px] font-medium text-white hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-default)' }}
            >
              Проверить файл Hosts
            </button>
            <button
              disabled={busyKey === 'upd'}
              onClick={handleCheckUpdates}
              className="tactile inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-[13px] font-medium text-white hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-default)' }}
            >
              <RefreshCw className="size-3.5" />
              Проверить обновления Zapret
            </button>
          </div>

          {hostsResult && (
            <div
              className="rounded-xl border p-3.5 text-[13px]"
              style={{ background: 'var(--bg-input)', borderColor: 'var(--border-default)' }}
            >
              <div style={{ color: hostsResult.needsUpdate ? 'var(--amber)' : 'var(--green)' }}>
                {hostsResult.message}
              </div>
              {hostsResult.needsUpdate && hostsResult.downloadedContent && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    disabled={busyKey === 'hosts-apply'}
                    onClick={handleApplyHosts}
                    className="tactile rounded-lg bg-white px-3.5 py-1.5 text-[12px] font-semibold text-zinc-950 cursor-pointer"
                  >
                    Применить автоматически (с бэкапом)
                  </button>
                  <button
                    onClick={() => window.zapretAPI.openHostsTools(hostsResult.downloadedContent)}
                    className="tactile rounded-lg border px-3.5 py-1.5 text-[12px] text-white cursor-pointer"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-default)' }}
                  >
                    Открыть вручную
                  </button>
                </div>
              )}
            </div>
          )}

          {updateResult && (
            <div
              className="flex items-center justify-between rounded-xl border p-3.5 text-[13px]"
              style={{ background: 'var(--bg-input)', borderColor: 'var(--border-default)' }}
            >
              <span style={{ color: 'var(--text-secondary)' }}>{updateResult.message}</span>
              {updateResult.hasUpdate && updateResult.releaseUrl && (
                <button
                  onClick={() => window.zapretAPI.openExternal(updateResult.releaseUrl!)}
                  className="inline-flex items-center gap-1 font-medium text-white hover:underline cursor-pointer"
                >
                  Открыть релиз <ExternalLink className="size-3.5" />
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
