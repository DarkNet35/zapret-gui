import { spawn, execFile, ChildProcess } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import os from 'os';
import {
  ActionResult,
  ActiveFakesInfo,
  AppStatus,
  DiagnosticItem,
  GameFilterConfig,
  GameFilterMode,
  HostsCheckResult,
  IpsetMode,
  LogEntry,
  ServiceState,
  StrategyInfo,
  UpdateCheckResult,
  UserListKey,
  YoutubeWSMode,
  ZapretSettings,
} from '../shared/types';

const LOCAL_VERSION = '2.0.0';
const GITHUB_VERSION_URL =
  'https://raw.githubusercontent.com/Flowseal/zapret-discord-youtube/main/.service/version.txt';
const GITHUB_RELEASE_URL =
  'https://github.com/Flowseal/zapret-discord-youtube/releases/tag/';
const IPSET_UPDATE_URL =
  'https://raw.githubusercontent.com/Flowseal/zapret-discord-youtube/refs/heads/main/.service/ipset-service.txt';
const HOSTS_UPDATE_URL =
  'https://raw.githubusercontent.com/Flowseal/zapret-discord-youtube/refs/heads/main/.service/hosts';

function execFileAsync(
  file: string,
  args: string[],
  timeoutMs = 15000
): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const code =
          error && typeof (error as NodeJS.ErrnoException).code === 'number'
            ? ((error as unknown as { code: number }).code ?? 1)
            : error
            ? 1
            : 0;
        resolve({
          stdout: (stdout ?? '').toString(),
          stderr: (stderr ?? '').toString(),
          code,
        });
      }
    );
  });
}

function naturalSortKey(name: string): string {
  return name.replace(/(\d+)/g, (m) => m.padStart(8, '0')).toLowerCase();
}

function splitCommandArgs(argLine: string): string[] {
  const args: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < argLine.length; i++) {
    const ch = argLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && /\s/.test(ch)) {
      if (current.length > 0) {
        args.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) {
    args.push(current);
  }
  return args;
}

export function validatePortRange(input: string): string | null {
  const cleaned = input.replace(/\s+/g, '');
  if (!cleaned) return null;
  const parts = cleaned.split(',');
  for (const part of parts) {
    const m = /^([1-9][0-9]*)(?:-([1-9][0-9]*))?$/.exec(part);
    if (!m) return null;
    const start = Number(m[1]);
    const end = m[2] ? Number(m[2]) : start;
    if (start > 65535 || end > 65535 || start > end) return null;
  }
  return cleaned;
}

export class ZapretService {
  public readonly zapretDir: string;
  private winwsProc: ChildProcess | null = null;
  private activeStrategyName: string | null = null;
  private minimizeToTray = true;
  private onLogCb: (entry: LogEntry) => void;
  private onStatusCb: (status: AppStatus) => void;

  constructor(
    zapretDir: string,
    onLog: (entry: LogEntry) => void,
    onStatus: (status: AppStatus) => void
  ) {
    this.zapretDir = zapretDir;
    this.onLogCb = onLog;
    this.onStatusCb = onStatus;
    this.ensureUserLists();
  }

  public log(level: LogEntry['level'], message: string) {
    const now = new Date();
    const ts = now.toTimeString().slice(0, 8);
    this.onLogCb({ timestamp: ts, level, message });
  }

  public setMinimizeToTray(enabled: boolean) {
    this.minimizeToTray = enabled;
  }

  public getMinimizeToTray(): boolean {
    return this.minimizeToTray;
  }

  public get binDir(): string {
    return path.join(this.zapretDir, 'bin');
  }

  public get listsDir(): string {
    return path.join(this.zapretDir, 'lists');
  }

  public get luaDir(): string {
    return path.join(this.zapretDir, 'lua');
  }

  public get utilsDir(): string {
    return path.join(this.zapretDir, 'utils');
  }

  public ensureUserLists() {
    if (!fs.existsSync(this.listsDir)) {
      fs.mkdirSync(this.listsDir, { recursive: true });
    }
    const ipsetExcludeUser = path.join(this.listsDir, 'ipset-exclude-user.txt');
    if (!fs.existsSync(ipsetExcludeUser)) {
      fs.writeFileSync(ipsetExcludeUser, '203.0.113.113/32\r\n', 'utf8');
    }
    const listGeneralUser = path.join(this.listsDir, 'list-general-user.txt');
    if (!fs.existsSync(listGeneralUser)) {
      fs.writeFileSync(
        listGeneralUser,
        '# Never leave this file empty\r\ndomain.example.abc\r\n',
        'utf8'
      );
    }
    const listExcludeUser = path.join(this.listsDir, 'list-exclude-user.txt');
    if (!fs.existsSync(listExcludeUser)) {
      fs.writeFileSync(listExcludeUser, 'domain.example.abc\r\n', 'utf8');
    }
  }

  public async isAdmin(): Promise<boolean> {
    const res = await execFileAsync('net', ['session'], 4000);
    return res.code === 0;
  }

  public async getServiceState(serviceName: string): Promise<ServiceState> {
    const res = await execFileAsync('sc', ['query', serviceName], 5000);
    if (res.code !== 0) {
      if (res.stdout.includes('1060') || res.stderr.includes('1060')) {
        return 'NOT_INSTALLED';
      }
      return 'NOT_INSTALLED';
    }
    const match = /STATE\s*:\s*\d+\s+([A-Z_]+)/i.exec(res.stdout);
    if (!match) return 'UNKNOWN';
    const st = match[1].toUpperCase();
    if (st === 'RUNNING' || st === 'STOPPED' || st === 'STOP_PENDING') {
      return st;
    }
    return 'UNKNOWN';
  }

  public async getServiceStrategy(): Promise<string | null> {
    const res = await execFileAsync(
      'reg',
      [
        'query',
        'HKLM\\System\\CurrentControlSet\\Services\\zapret',
        '/v',
        'zapret-discord-youtube',
      ],
      4000
    );
    if (res.code !== 0) return null;
    const match = /zapret-discord-youtube\s+REG_SZ\s+(.+)/i.exec(res.stdout);
    return match ? match[1].trim() : null;
  }

  public async isWinwsRunning(): Promise<boolean> {
    const res = await execFileAsync(
      'tasklist',
      ['/FI', 'IMAGENAME eq winws2.exe', '/NH'],
      4000
    );
    return res.stdout.toLowerCase().includes('winws2.exe');
  }

  public async getStatus(): Promise<AppStatus> {
    const [isAdmin, winwsRunning, serviceState, serviceStrategy, winDivertState] =
      await Promise.all([
        this.isAdmin(),
        this.isWinwsRunning(),
        this.getServiceState('zapret'),
        this.getServiceStrategy(),
        this.getServiceState('WinDivert'),
      ]);

    const managedProcessRunning =
      this.winwsProc !== null && !this.winwsProc.killed && this.winwsProc.exitCode === null;

    let activeStrategy: string | null = null;
    if (managedProcessRunning && this.activeStrategyName) {
      activeStrategy = this.activeStrategyName;
    } else if (serviceState === 'RUNNING' && serviceStrategy) {
      activeStrategy = serviceStrategy;
    }

    return {
      isAdmin,
      zapretDir: this.zapretDir,
      localVersion: LOCAL_VERSION,
      winwsRunning,
      managedProcessRunning,
      activeStrategy,
      serviceState,
      serviceStrategy,
      winDivertState,
      minimizeToTray: this.minimizeToTray,
    };
  }

  public async emitStatus() {
    const st = await this.getStatus();
    this.onStatusCb(st);
  }

  public getStrategies(): StrategyInfo[] {
    if (!fs.existsSync(this.zapretDir)) return [];
    const files = fs
      .readdirSync(this.zapretDir)
      .filter((f) => f.toLowerCase().endsWith('.bat') && !f.toLowerCase().startsWith('service'))
      .sort((a, b) => naturalSortKey(a).localeCompare(naturalSortKey(b)));

    return files.map((fileName) => ({
      name: fileName.replace(/\.bat$/i, ''),
      fileName,
      filePath: path.join(this.zapretDir, fileName),
    }));
  }

  // --- Settings ---

  public getGameFilter(): GameFilterConfig {
    const filePath = path.join(this.utilsDir, 'game_filter.enabled');
    let mode: GameFilterMode = 'disabled';
    let tcpRange = '1024-65535';
    let udpRange = '1024-65535';

    if (fs.existsSync(filePath)) {
      const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) {
          const lower = line.toLowerCase();
          if (lower === 'all' || lower === 'tcp' || lower === 'udp') {
            mode = lower;
          }
        } else {
          const key = line.slice(0, eqIdx).trim().toLowerCase();
          const val = line.slice(eqIdx + 1).trim();
          if (key === 'mode') {
            if (val === 'all' || val === 'tcp' || val === 'udp' || val === 'disabled') {
              mode = val;
            }
          } else if (key === 'tcp') {
            const v = validatePortRange(val);
            if (v) tcpRange = v;
          } else if (key === 'udp') {
            const v = validatePortRange(val);
            if (v) udpRange = v;
          }
        }
      }
    }

    return { mode, tcpRange, udpRange };
  }

  public saveGameFilter(config: GameFilterConfig): ActionResult {
    const tcp = validatePortRange(config.tcpRange);
    const udp = validatePortRange(config.udpRange);
    if (!tcp || !udp) {
      return { ok: false, message: 'Некорректный диапазон портов (пример: 1024-65535)' };
    }
    const filePath = path.join(this.utilsDir, 'game_filter.enabled');
    fs.writeFileSync(
      filePath,
      `mode=${config.mode}\r\ntcp=${tcp}\r\nudp=${udp}\r\n`,
      'utf8'
    );
    this.log('info', `Game Filter обновлён: ${config.mode} (TCP: ${tcp}, UDP: ${udp})`);
    return {
      ok: true,
      message: 'Настройки Game Filter сохранены. Перезапустите стратегию или службу.',
    };
  }

  public getIpsetMode(): IpsetMode {
    const listFile = path.join(this.listsDir, 'ipset-all.txt');
    if (!fs.existsSync(listFile)) return 'any';
    const raw = fs.readFileSync(listFile, 'utf8').trim();
    if (!raw) return 'any';
    if (raw.includes('203.0.113.113/32')) return 'none';
    return 'loaded';
  }

  public setIpsetMode(targetMode: IpsetMode): ActionResult {
    const current = this.getIpsetMode();
    if (current === targetMode) {
      return { ok: true, message: `Режим IPSet уже установлен: ${targetMode}` };
    }

    const listFile = path.join(this.listsDir, 'ipset-all.txt');
    const backupFile = path.join(this.listsDir, 'ipset-all.txt.backup');

    if (current === 'loaded') {
      fs.copyFileSync(listFile, backupFile);
    }

    if (targetMode === 'none') {
      fs.writeFileSync(listFile, '203.0.113.113/32\r\n', 'utf8');
    } else if (targetMode === 'any') {
      fs.writeFileSync(listFile, '', 'utf8');
    } else if (targetMode === 'loaded') {
      if (!fs.existsSync(backupFile)) {
        return {
          ok: false,
          message: 'Нет резервной копии ipset-all.txt.backup. Сначала обновите список IPSet.',
        };
      }
      fs.copyFileSync(backupFile, listFile);
    }

    this.log('info', `IPSet Filter переключён: ${current} → ${targetMode}`);
    return { ok: true, message: `Режим IPSet изменён на "${targetMode}".` };
  }

  public getYoutubeWS(): YoutubeWSMode {
    const filePath = path.join(this.utilsDir, 'youtube_ws.enabled');
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, 'mode=ws-disorder\r\n', 'utf8');
      return 'ws-disorder';
    }
    const content = fs.readFileSync(filePath, 'utf8');
    const m = /^mode=([a-z0-9-]+)$/im.exec(content);
    const val = m ? m[1].toLowerCase() : 'ws-disorder';
    if (
      val === 'disabled' ||
      val === 'ws-fake' ||
      val === 'ws-disorder' ||
      val === 'ws-disorder2'
    ) {
      return val;
    }
    return 'ws-disorder';
  }

  public setYoutubeWS(mode: YoutubeWSMode): ActionResult {
    const filePath = path.join(this.utilsDir, 'youtube_ws.enabled');
    fs.writeFileSync(filePath, `mode=${mode}\r\n`, 'utf8');
    this.log('info', `YouTube WS установлен: ${mode}`);
    return {
      ok: true,
      message: `Режим YouTube WS сохранён (${mode}). Перезапустите стратегию.`,
    };
  }

  public getAutoUpdateCheck(): boolean {
    return fs.existsSync(path.join(this.utilsDir, 'check_updates.enabled'));
  }

  public setAutoUpdateCheck(enabled: boolean): ActionResult {
    const filePath = path.join(this.utilsDir, 'check_updates.enabled');
    if (enabled) {
      fs.writeFileSync(filePath, 'ENABLED\r\n', 'utf8');
    } else if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    this.log('info', `Автопроверка обновлений: ${enabled ? 'включена' : 'выключена'}`);
    return { ok: true, message: enabled ? 'Автопроверка включена' : 'Автопроверка выключена' };
  }

  private sha256File(filePath: string): string | null {
    if (!fs.existsSync(filePath)) return null;
    const buf = fs.readFileSync(filePath);
    return crypto.createHash('sha256').update(buf).digest('hex');
  }

  public getActiveFakes(): ActiveFakesInfo {
    const discordHash = this.sha256File(path.join(this.binDir, 'ACTIVE_DISCORD_UDP.bin'));
    const gameHash = this.sha256File(path.join(this.binDir, 'ACTIVE_GAME_UDP.bin'));

    const available: string[] = [];
    let discord = '(не найден)';
    let game = '(не найден)';

    if (fs.existsSync(this.binDir)) {
      const bins = fs
        .readdirSync(this.binDir)
        .filter((f) => f.toLowerCase().endsWith('.bin') && !f.toUpperCase().startsWith('ACTIVE_'))
        .sort();

      for (const f of bins) {
        const base = f.replace(/\.bin$/i, '');
        available.push(base);
        const h = this.sha256File(path.join(this.binDir, f));
        if (h && discordHash && h === discordHash) discord = base;
        if (h && gameHash && h === gameHash) game = base;
      }
    }

    return { discord, game, available };
  }

  public replaceActiveFake(target: 'discord' | 'game', sourceName: string): ActionResult {
    const src = path.join(this.binDir, `${sourceName}.bin`);
    if (!fs.existsSync(src)) {
      return { ok: false, message: `Файл ${sourceName}.bin не найден` };
    }
    const dst = path.join(
      this.binDir,
      target === 'discord' ? 'ACTIVE_DISCORD_UDP.bin' : 'ACTIVE_GAME_UDP.bin'
    );
    fs.copyFileSync(src, dst);
    this.log(
      'info',
      `Заменён активный фейк (${target === 'discord' ? 'Discord UDP' : 'GameFilter UDP'}) → ${sourceName}`
    );
    return { ok: true, message: `Активный фейк обновлён на ${sourceName}` };
  }

  public getSettings(): ZapretSettings {
    return {
      gameFilter: this.getGameFilter(),
      ipsetMode: this.getIpsetMode(),
      youtubeWS: this.getYoutubeWS(),
      autoUpdateCheck: this.getAutoUpdateCheck(),
      activeFakes: this.getActiveFakes(),
    };
  }

  // --- Strategy Arg Parsing (exact match with service.bat) ---

  private getYoutubeWSVars(): { options: string; profile: string } {
    const mode = this.getYoutubeWS();
    if (mode === 'disabled') {
      return { options: '', profile: '' };
    }

    let actions = '';
    let extra = '';
    if (mode === 'ws-fake') {
      actions =
        '--lua-desync=fake:blob=gz:tcp_seq=-10000:tcp_ack=-66000:ip_id=zero:repeats=5 --lua-desync=multidisorder:pos=1,midsld:ip_id=zero';
      extra = '--blob=gz:0x00000000';
    } else if (mode === 'ws-disorder') {
      actions = '--lua-desync=multidisorder:pos=1,midsld-1:ip_id=zero';
    } else if (mode === 'ws-disorder2') {
      actions =
        '--lua-desync=multidisorder:pos=1,sld+2,midsld+2,endhost-3:ip_id=zero';
    }

    const baseOpts =
      '--wf-tcp-empty=1 --ipcache-hostname=1 --lua-init=@"..\\lua\\wssize-compensate.lua" --lua-init=@"..\\lua\\wssize-retry.lua"';
    const options = extra ? `${baseOpts} ${extra}` : baseOpts;
    const profile = `--name=GooglevideoWS --filter-tcp=443 --hostlist-domains=googlevideo.com --payload=all --in-range=-s1 --lua-desync=wssize_first_retry --lua-desync=wssize_compensate --in-range=x --lua-desync=wssize:wsize=1:scale=1 --payload=tls_client_hello ${actions} --new`;
    return { options, profile };
  }

  public parseStrategyArgs(fileName: string): { rawArgLine: string; args: string[] } {
    const filePath = path.join(this.zapretDir, fileName);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Файл стратегии не найден: ${fileName}`);
    }

    const gf = this.getGameFilter();
    let gameFilter = '12';
    let gameFilterTCP = '12';
    let gameFilterUDP = '12';
    if (gf.mode === 'all') {
      gameFilter = gf.tcpRange;
      gameFilterTCP = gf.tcpRange;
      gameFilterUDP = gf.udpRange;
    } else if (gf.mode === 'tcp') {
      gameFilter = gf.tcpRange;
      gameFilterTCP = gf.tcpRange;
    } else if (gf.mode === 'udp') {
      gameFilter = gf.udpRange;
      gameFilterUDP = gf.udpRange;
    }

    const yt = this.getYoutubeWSVars();
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);

    let capture = 0;
    const collected: string[] = [];

    for (const rawLine of lines) {
      let line = rawLine.trim();
      if (!line) continue;

      if (capture === 0 && line.toLowerCase().startsWith('start ')) {
        const idx = line.toLowerCase().indexOf('winws2.exe"');
        if (idx !== -1) {
          line = line.slice(idx + 'winws2.exe"'.length).trim();
          capture = 1;
        }
      }

      if (capture === 1) {
        if (line.endsWith('^')) {
          line = line.slice(0, -1).trim();
        } else {
          capture = 2;
        }

        line = line
          .replace(/%BIN%/gi, '.\\')
          .replace(/%LISTS%/gi, '..\\lists\\')
          .replace(/%LUA%/gi, '..\\lua\\')
          .replace(/%GameFilterTCP%/gi, gameFilterTCP)
          .replace(/%GameFilterUDP%/gi, gameFilterUDP)
          .replace(/%GameFilter%/gi, gameFilter)
          .replace(/%YoutubeWSOptions%/gi, yt.options)
          .replace(/%YoutubeWSProfile%/gi, yt.profile);

        if (line) collected.push(line);
      }

      if (capture === 2) break;
    }

    if (capture !== 2) {
      throw new Error(`Не удалось разобрать команду winws2.exe из ${fileName}`);
    }

    const rawArgLine = collected.join(' ');
    const args = splitCommandArgs(rawArgLine);
    return { rawArgLine, args };
  }

  // --- Process Control ---

  public async enableTcpTimestamps(): Promise<ActionResult> {
    const check = await execFileAsync('netsh', ['interface', 'tcp', 'show', 'global'], 5000);
    if (/timestamps\s*:\s*enabled/i.test(check.stdout)) {
      return { ok: true, message: 'TCP Timestamps уже включены' };
    }
    const set = await execFileAsync(
      'netsh',
      ['interface', 'tcp', 'set', 'global', 'timestamps=enabled'],
      5000
    );
    if (set.code === 0) {
      this.log('success', 'TCP Timestamps включены');
      return { ok: true, message: 'TCP Timestamps успешно включены' };
    }
    return { ok: false, message: 'Не удалось включить TCP Timestamps (нужны права администратора)' };
  }

  public async startStrategy(fileName: string): Promise<ActionResult> {
    this.ensureUserLists();

    const svcState = await this.getServiceState('zapret');
    if (svcState === 'RUNNING') {
      return {
        ok: false,
        message:
          'Служба Windows "zapret" уже запущена. Сначала удалите службу или переустановите её с новой стратегией.',
      };
    }

    await this.stopStrategy();
    await this.enableTcpTimestamps();

    let parsed: { rawArgLine: string; args: string[] };
    try {
      parsed = this.parseStrategyArgs(fileName);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.log('error', msg);
      return { ok: false, message: msg };
    }

    const winwsPath = path.join(this.binDir, 'winws2.exe');
    if (!fs.existsSync(winwsPath)) {
      return { ok: false, message: 'Файл bin/winws2.exe не найден' };
    }

    this.log('info', `Запуск стратегии: ${fileName}`);
    const proc = spawn(winwsPath, parsed.args, {
      cwd: this.binDir,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    this.winwsProc = proc;
    this.activeStrategyName = fileName.replace(/\.bat$/i, '');

    proc.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim();
      if (text) this.log('info', `[winws2] ${text}`);
    });

    proc.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim();
      if (text) this.log('warn', `[winws2] ${text}`);
    });

    proc.on('exit', (code) => {
      if (this.winwsProc === proc) {
        this.winwsProc = null;
        this.activeStrategyName = null;
      }
      this.log(code === 0 || code === null ? 'info' : 'warn', `winws2.exe завершён (код: ${code ?? 'killed'})`);
      void this.emitStatus();
    });

    // Wait briefly to verify process didn't immediately crash
    await new Promise((r) => setTimeout(r, 600));
    const alive = proc.exitCode === null && !proc.killed;
    await this.emitStatus();

    if (!alive) {
      return {
        ok: false,
        message: 'winws2.exe завершился сразу после запуска. Проверьте права администратора и логи.',
      };
    }

    this.log('success', `Стратегия "${this.activeStrategyName}" запущена`);
    return { ok: true, message: `Стратегия "${this.activeStrategyName}" запущена` };
  }

  public async stopStrategy(): Promise<ActionResult> {
    if (this.winwsProc && !this.winwsProc.killed) {
      try {
        this.winwsProc.kill();
      } catch {
        // ignore
      }
      this.winwsProc = null;
      this.activeStrategyName = null;
    }

    // Ensure no stray winws2.exe if service is not running
    const svcState = await this.getServiceState('zapret');
    if (svcState !== 'RUNNING') {
      await execFileAsync('taskkill', ['/IM', 'winws2.exe', '/F'], 4000);
    }

    await this.emitStatus();
    this.log('info', 'Обход остановлен');
    return { ok: true, message: 'Процесс winws2.exe остановлен' };
  }

  // --- Windows Service Management ---

  public async installService(fileName: string): Promise<ActionResult> {
    if (!(await this.isAdmin())) {
      return { ok: false, message: 'Для установки службы требуются права администратора' };
    }
    this.ensureUserLists();
    await this.stopStrategy();
    await this.enableTcpTimestamps();

    let parsed: { rawArgLine: string; args: string[] };
    try {
      parsed = this.parseStrategyArgs(fileName);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { ok: false, message: msg };
    }

    const winwsPath = path.join(this.binDir, 'winws2.exe');
    const escapedArgs = `--chdir ${parsed.rawArgLine}`.replace(/"/g, '\\"');
    const binPath = `"${winwsPath}" ${escapedArgs}`;
    const strategyName = fileName.replace(/\.bat$/i, '');

    await execFileAsync('net', ['stop', 'zapret'], 8000);
    await execFileAsync('sc', ['delete', 'zapret'], 8000);

    const createRes = await execFileAsync(
      'sc',
      ['create', 'zapret', `binPath=`, binPath, 'DisplayName=', 'zapret', 'start=', 'auto'],
      10000
    );
    if (createRes.code !== 0) {
      this.log('error', `Ошибка sc create: ${createRes.stdout} ${createRes.stderr}`);
      return {
        ok: false,
        message: 'Не удалось создать службу zapret',
        details: createRes.stdout || createRes.stderr,
      };
    }

    await execFileAsync('sc', ['description', 'zapret', 'Zapret DPI bypass software'], 5000);
    await execFileAsync(
      'reg',
      [
        'add',
        'HKLM\\System\\CurrentControlSet\\Services\\zapret',
        '/v',
        'zapret-discord-youtube',
        '/t',
        'REG_SZ',
        '/d',
        strategyName,
        '/f',
      ],
      5000
    );

    const startRes = await execFileAsync('sc', ['start', 'zapret'], 10000);
    await this.emitStatus();

    if (startRes.code !== 0) {
      this.log('error', `Служба создана, но не запустилась: ${startRes.stdout}`);
      return {
        ok: false,
        message: 'Служба создана, но не удалось её запустить',
        details: startRes.stdout || startRes.stderr,
      };
    }

    this.log('success', `Служба zapret установлена и запущена (${strategyName})`);
    return { ok: true, message: `Служба zapret установлена (${strategyName})` };
  }

  public async removeService(): Promise<ActionResult> {
    if (!(await this.isAdmin())) {
      return { ok: false, message: 'Для удаления службы требуются права администратора' };
    }

    if (this.winwsProc && !this.winwsProc.killed) {
      try {
        this.winwsProc.kill();
      } catch {
        // ignore
      }
      this.winwsProc = null;
      this.activeStrategyName = null;
    }

    await execFileAsync('net', ['stop', 'zapret'], 8000);
    await execFileAsync('sc', ['delete', 'zapret'], 8000);
    await execFileAsync('taskkill', ['/IM', 'winws.exe', '/IM', 'winws2.exe', '/F'], 5000);
    await execFileAsync('net', ['stop', 'WinDivert'], 8000);
    await execFileAsync('sc', ['delete', 'WinDivert'], 8000);
    await execFileAsync('net', ['stop', 'WinDivert14'], 5000);
    await execFileAsync('sc', ['delete', 'WinDivert14'], 5000);

    await this.emitStatus();
    this.log('success', 'Службы zapret и WinDivert остановлены и удалены');
    return { ok: true, message: 'Службы zapret и WinDivert удалены' };
  }

  // --- Updates ---

  public async updateIpsetList(): Promise<ActionResult> {
    const listFile = path.join(this.listsDir, 'ipset-all.txt');
    const backupFile = path.join(this.listsDir, 'ipset-all.txt.backup');
    try {
      const resp = await fetch(IPSET_UPDATE_URL, {
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!resp.ok) {
        return { ok: false, message: `Ошибка загрузки IPSet: HTTP ${resp.status}` };
      }
      const text = await resp.text();
      fs.writeFileSync(listFile, text, 'utf8');
      fs.writeFileSync(backupFile, text, 'utf8');
      this.log('success', `Список ipset-all.txt обновлён (${text.split(/\r?\n/).length} строк)`);
      return { ok: true, message: 'Список IPSet успешно обновлён (режим: loaded)' };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.log('error', `Не удалось обновить IPSet: ${msg}`);
      return { ok: false, message: `Ошибка сети при обновлении IPSet: ${msg}` };
    }
  }

  public async checkHostsUpdate(): Promise<HostsCheckResult> {
    const hostsPath = path.join(
      process.env.SystemRoot || 'C:\\Windows',
      'System32',
      'drivers',
      'etc',
      'hosts'
    );
    try {
      const resp = await fetch(`${HOSTS_UPDATE_URL}?t=${Date.now()}`, {
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!resp.ok) {
        return { ok: false, needsUpdate: false, message: `Ошибка загрузки hosts: HTTP ${resp.status}` };
      }
      const downloaded = await resp.text();
      const lines = downloaded
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const firstLine = lines[0] ?? '';
      const lastLine = lines[lines.length - 1] ?? '';

      const currentHosts = fs.existsSync(hostsPath) ? fs.readFileSync(hostsPath, 'utf8') : '';
      const hasFirst = !firstLine || currentHosts.includes(firstLine);
      const hasLast = !lastLine || currentHosts.includes(lastLine);
      const needsUpdate = !(hasFirst && hasLast);

      return {
        ok: true,
        needsUpdate,
        message: needsUpdate
          ? 'Файл hosts требует обновления (не найдены актуальные записи из репозитория).'
          : 'Файл hosts актуален.',
        downloadedContent: downloaded,
        hostsPath,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { ok: false, needsUpdate: false, message: `Ошибка проверки hosts: ${msg}` };
    }
  }

  public async applyHostsUpdate(content: string): Promise<ActionResult> {
    if (!(await this.isAdmin())) {
      return { ok: false, message: 'Для изменения файла hosts нужны права администратора' };
    }
    const hostsPath = path.join(
      process.env.SystemRoot || 'C:\\Windows',
      'System32',
      'drivers',
      'etc',
      'hosts'
    );
    try {
      const existing = fs.existsSync(hostsPath) ? fs.readFileSync(hostsPath, 'utf8') : '';
      const backupPath = `${hostsPath}.zapret.bak`;
      if (!fs.existsSync(backupPath) && existing) {
        fs.writeFileSync(backupPath, existing, 'utf8');
      }

      const startMarker = '# === ZAPRET-DISCORD-YOUTUBE START ===';
      const endMarker = '# === ZAPRET-DISCORD-YOUTUBE END ===';
      const block = `${startMarker}\r\n${content.trim()}\r\n${endMarker}`;

      const regex = new RegExp(
        `${startMarker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${endMarker.replace(
          /[.*+?^${}()|[\]\\]/g,
          '\\$&'
        )}`,
        'g'
      );

      let updated: string;
      if (regex.test(existing)) {
        updated = existing.replace(regex, block);
      } else {
        const sep = existing.endsWith('\n') || !existing ? '\r\n' : '\r\n\r\n';
        updated = `${existing}${sep}${block}\r\n`;
      }

      fs.writeFileSync(hostsPath, updated, 'utf8');
      await execFileAsync('ipconfig', ['/flushdns'], 5000);
      this.log('success', 'Файл hosts обновлён и кэш DNS очищен');
      return { ok: true, message: 'Файл hosts успешно обновлён (создан бэкап hosts.zapret.bak)' };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { ok: false, message: `Не удалось записать hosts: ${msg}` };
    }
  }

  public async forceCleanDivert(): Promise<ActionResult> {
    if (!(await this.isAdmin())) {
      return { ok: false, message: 'Требуются права администратора' };
    }
    await this.stopStrategy();
    const dq = await execFileAsync('driverquery', ['/FO', 'CSV', '/NH'], 8000);
    const found: string[] = [];
    for (const line of dq.stdout.split(/\r?\n/)) {
      const m = /^"([^"]+)"/.exec(line.trim());
      if (m && /divert/i.test(m[1])) {
        found.push(m[1]);
      }
    }
    const targets = Array.from(new Set([...found, 'WinDivert', 'WinDivert14']));
    for (const drv of targets) {
      await execFileAsync('sc', ['stop', drv], 5000);
      await execFileAsync('sc', ['delete', drv], 5000);
    }
    await this.emitStatus();
    this.log('success', `Выполнена принудительная очистка драйверов: ${targets.join(', ')}`);
    return {
      ok: true,
      message: `Очищены драйверы: ${targets.join(', ')}`,
    };
  }

  public async resetNetworkStack(): Promise<ActionResult> {
    if (!(await this.isAdmin())) {
      return { ok: false, message: 'Требуются права администратора' };
    }
    await execFileAsync('netsh', ['winsock', 'reset'], 8000);
    await execFileAsync('netsh', ['int', 'ip', 'reset', 'all'], 8000);
    await execFileAsync('netsh', ['winhttp', 'reset', 'proxy'], 8000);
    await execFileAsync('ipconfig', ['/flushdns'], 8000);
    this.log('warn', 'Сетевой стек сброшен. Рекомендуется перезагрузить ПК.');
    return {
      ok: true,
      message: 'Сетевой стек сброшен (winsock, ip, proxy, DNS). Перезагрузите компьютер.',
    };
  }

  public async openHostsTools(tempContent?: string): Promise<ActionResult> {
    const hostsPath = path.join(
      process.env.SystemRoot || 'C:\\Windows',
      'System32',
      'drivers',
      'etc',
      'hosts'
    );
    if (tempContent) {
      const tmpFile = path.join(os.tmpdir(), 'zapret_hosts.txt');
      fs.writeFileSync(tmpFile, tempContent, 'utf8');
      spawn('notepad.exe', [tmpFile], { detached: true, stdio: 'ignore' }).unref();
    }
    spawn('explorer.exe', [`/select,${hostsPath}`], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true, message: 'Открыты загруженный файл hosts и папка System32\\drivers\\etc' };
  }

  public async checkZapretUpdates(): Promise<UpdateCheckResult> {
    try {
      const resp = await fetch(GITHUB_VERSION_URL, {
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!resp.ok) {
        return {
          ok: false,
          localVersion: LOCAL_VERSION,
          message: `Не удалось проверить обновления (HTTP ${resp.status})`,
        };
      }
      const remoteVersion = (await resp.text()).trim();
      const hasUpdate = remoteVersion !== LOCAL_VERSION;
      return {
        ok: true,
        localVersion: LOCAL_VERSION,
        remoteVersion,
        hasUpdate,
        releaseUrl: `${GITHUB_RELEASE_URL}${remoteVersion}`,
        message: hasUpdate
          ? `Доступна новая версия zapret: ${remoteVersion} (текущая: ${LOCAL_VERSION})`
          : `Установлена актуальная версия zapret: ${LOCAL_VERSION}`,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return {
        ok: false,
        localVersion: LOCAL_VERSION,
        message: `Ошибка проверки обновлений: ${msg}`,
      };
    }
  }

  // --- Diagnostics ---

  public async runDiagnostics(): Promise<DiagnosticItem[]> {
    const items: DiagnosticItem[] = [];

    // 1. BFE
    const bfe = await this.getServiceState('BFE');
    items.push({
      id: 'bfe',
      title: 'Base Filtering Engine (BFE)',
      status: bfe === 'RUNNING' ? 'ok' : 'error',
      details:
        bfe === 'RUNNING'
          ? 'Служба BFE работает корректно.'
          : 'Служба BFE не запущена. Она обязательна для работы WinDivert/zapret.',
    });

    // 2. Proxy
    const proxyRes = await execFileAsync(
      'reg',
      [
        'query',
        'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings',
        '/v',
        'ProxyEnable',
      ],
      4000
    );
    const proxyEnabled = /ProxyEnable\s+REG_DWORD\s+0x1/i.test(proxyRes.stdout);
    items.push({
      id: 'proxy',
      title: 'Системный прокси',
      status: proxyEnabled ? 'warn' : 'ok',
      details: proxyEnabled
        ? 'Включён системный прокси. Убедитесь, что он работает, или отключите его.'
        : 'Системный прокси не активен.',
    });

    // 3. TCP Timestamps
    const tcpRes = await execFileAsync('netsh', ['interface', 'tcp', 'show', 'global'], 5000);
    const tsEnabled = /timestamps\s*:\s*enabled/i.test(tcpRes.stdout);
    items.push({
      id: 'tcp_timestamps',
      title: 'TCP Timestamps',
      status: tsEnabled ? 'ok' : 'warn',
      details: tsEnabled
        ? 'TCP Timestamps включены.'
        : 'TCP Timestamps отключены. Рекомендуется включить для стабильной работы обхода.',
      action: tsEnabled ? undefined : 'fix_timestamps',
      actionLabel: tsEnabled ? undefined : 'Включить',
    });

    // 4. AdGuard
    const adguard = await execFileAsync(
      'tasklist',
      ['/FI', 'IMAGENAME eq AdguardSvc.exe', '/NH'],
      4000
    );
    const hasAdguard = adguard.stdout.toLowerCase().includes('adguardsvc.exe');
    items.push({
      id: 'adguard',
      title: 'AdGuard',
      status: hasAdguard ? 'error' : 'ok',
      details: hasAdguard
        ? 'Обнаружен процесс AdguardSvc.exe — он может конфликтовать с Discord.'
        : 'Конфликтующий процесс AdGuard не найден.',
    });

    // 5. Network drivers / services (Killer, Intel Connectivity, Check Point, SmartByte, VPN)
    const scAll = await execFileAsync('sc', ['query', 'state=', 'all'], 8000);
    const scLower = scAll.stdout.toLowerCase();

    const killerFound = scLower.includes('killer');
    items.push({
      id: 'killer',
      title: 'Службы Killer Network',
      status: killerFound ? 'error' : 'ok',
      details: killerFound
        ? 'Найдены службы Killer — они конфликтуют с zapret.'
        : 'Службы Killer не обнаружены.',
    });

    const intelFound =
      scLower.includes('intel') &&
      scLower.includes('connectivity') &&
      scLower.includes('network');
    items.push({
      id: 'intel',
      title: 'Intel Connectivity Network Service',
      status: intelFound ? 'error' : 'ok',
      details: intelFound
        ? 'Найдена служба Intel Connectivity Network Service — возможен конфликт.'
        : 'Служба Intel Connectivity не обнаружена.',
    });

    const checkpointFound = scLower.includes('tracsrvwrapper') || scLower.includes('epwd');
    items.push({
      id: 'checkpoint',
      title: 'Check Point',
      status: checkpointFound ? 'error' : 'ok',
      details: checkpointFound
        ? 'Обнаружены службы Check Point — они конфликтуют с zapret.'
        : 'Службы Check Point не обнаружены.',
    });

    const smartbyteFound = scLower.includes('smartbyte');
    items.push({
      id: 'smartbyte',
      title: 'SmartByte',
      status: smartbyteFound ? 'error' : 'ok',
      details: smartbyteFound
        ? 'Обнаружены службы SmartByte — рекомендуется отключить.'
        : 'Службы SmartByte не обнаружены.',
    });

    // 6. Cyrillic path & OneDrive & WinDivert64.sys
    const hasCyrillic = /[а-яА-ЯёЁ]/.test(this.zapretDir);
    items.push({
      id: 'cyrillic_path',
      title: 'Путь установки (кириллица)',
      status: hasCyrillic ? 'warn' : 'ok',
      details: hasCyrillic
        ? `Путь содержит кириллицу (${this.zapretDir}). Если обход не работает, перенесите папку в C:\\zapret.`
        : `Путь не содержит кириллицы (${this.zapretDir}).`,
    });

    const oneDrive = process.env.OneDrive;
    const inOneDrive =
      !!oneDrive && this.zapretDir.toLowerCase().startsWith(oneDrive.toLowerCase());
    items.push({
      id: 'onedrive',
      title: 'Папка OneDrive',
      status: inOneDrive ? 'error' : 'ok',
      details: inOneDrive
        ? 'Zapret находится внутри OneDrive — это может мешать работе драйвера.'
        : 'Zapret установлен вне OneDrive.',
    });

    const hasSys = fs.existsSync(path.join(this.binDir, 'WinDivert64.sys'));
    items.push({
      id: 'windivert_sys',
      title: 'Драйвер WinDivert64.sys',
      status: hasSys ? 'ok' : 'error',
      details: hasSys
        ? 'Файл bin/WinDivert64.sys на месте.'
        : 'Файл bin/WinDivert64.sys не найден (возможно, удалён антивирусом).',
    });

    // 7. VPN services
    const vpnLines = scAll.stdout
      .split(/\r?\n/)
      .filter((l) => /SERVICE_NAME:/i.test(l) && /(vpn|happservice)/i.test(l))
      .map((l) => l.split(':')[1]?.trim())
      .filter(Boolean);
    items.push({
      id: 'vpn',
      title: 'Службы VPN',
      status: vpnLines.length > 0 ? 'warn' : 'ok',
      details:
        vpnLines.length > 0
          ? `Найдены службы VPN: ${vpnLines.join(', ')}. При работе zapret рекомендуется отключать VPN.`
          : 'Конфликтующие службы VPN не обнаружены.',
    });

    // 8. Hosts file YouTube entries
    const hostsPath = path.join(
      process.env.SystemRoot || 'C:\\Windows',
      'System32',
      'drivers',
      'etc',
      'hosts'
    );
    let ytInHosts = false;
    if (fs.existsSync(hostsPath)) {
      const h = fs.readFileSync(hostsPath, 'utf8').toLowerCase();
      ytInHosts = h.includes('youtube.com') || h.includes('youtu.be');
    }
    items.push({
      id: 'hosts_yt',
      title: 'Записи YouTube в файле hosts',
      status: ytInHosts ? 'warn' : 'ok',
      details: ytInHosts
        ? 'В файле hosts найдены записи для youtube.com или youtu.be — это может мешать доступу.'
        : 'Конфликтующих записей YouTube в hosts не найдено.',
    });

    // 9. Conflicting bypass services
    const conflicts: string[] = [];
    for (const svc of ['GoodbyeDPI', 'discordfix_zapret', 'winws1', 'winws2']) {
      const st = await this.getServiceState(svc);
      if (st !== 'NOT_INSTALLED') conflicts.push(svc);
    }
    items.push({
      id: 'conflicts',
      title: 'Конфликтующие службы обхода',
      status: conflicts.length > 0 ? 'error' : 'ok',
      details:
        conflicts.length > 0
          ? `Найдены конфликтующие службы: ${conflicts.join(', ')}`
          : 'Конфликтующие службы (GoodbyeDPI и др.) не обнаружены.',
      action: conflicts.length > 0 ? 'remove_conflicts' : undefined,
      actionLabel: conflicts.length > 0 ? 'Удалить конфликты' : undefined,
    });

    // 10. Discord cache helper
    items.push({
      id: 'discord_cache',
      title: 'Кэш Discord',
      status: 'ok',
      details: 'Если Discord не загружается после включения обхода, очистите его кэш.',
      action: 'clear_discord_cache',
      actionLabel: 'Очистить кэш Discord',
    });

    return items;
  }

  public async removeConflictingServices(): Promise<ActionResult> {
    if (!(await this.isAdmin())) {
      return { ok: false, message: 'Требуются права администратора' };
    }
    const removed: string[] = [];
    for (const svc of ['GoodbyeDPI', 'discordfix_zapret', 'winws1', 'winws2']) {
      const st = await this.getServiceState(svc);
      if (st !== 'NOT_INSTALLED') {
        await execFileAsync('net', ['stop', svc], 6000);
        await execFileAsync('sc', ['delete', svc], 6000);
        removed.push(svc);
      }
    }
    await execFileAsync('net', ['stop', 'WinDivert'], 6000);
    await execFileAsync('sc', ['delete', 'WinDivert'], 6000);
    await execFileAsync('net', ['stop', 'WinDivert14'], 5000);
    await execFileAsync('sc', ['delete', 'WinDivert14'], 5000);

    this.log('success', `Удалены конфликтующие службы: ${removed.join(', ') || 'нет'}`);
    return {
      ok: true,
      message:
        removed.length > 0
          ? `Удалены службы: ${removed.join(', ')}`
          : 'Конфликтующие службы не найдены',
    };
  }

  public async clearDiscordCache(): Promise<ActionResult> {
    const appData = process.env.APPDATA || '';
    const clients = [
      { proc: 'Discord.exe', dir: path.join(appData, 'discord'), name: 'Discord' },
      { proc: 'DiscordPTB.exe', dir: path.join(appData, 'discordptb'), name: 'Discord PTB' },
      { proc: 'DiscordCanary.exe', dir: path.join(appData, 'discordcanary'), name: 'Discord Canary' },
      {
        proc: 'DiscordDevelopment.exe',
        dir: path.join(appData, 'discorddevelopment'),
        name: 'Discord Development',
      },
    ];

    const cleaned: string[] = [];
    for (const c of clients) {
      if (!fs.existsSync(c.dir)) continue;
      await execFileAsync('taskkill', ['/IM', c.proc, '/F'], 4000);
      for (const sub of ['Cache', 'Code Cache', 'GPUCache']) {
        const target = path.join(c.dir, sub);
        if (fs.existsSync(target)) {
          try {
            fs.rmSync(target, { recursive: true, force: true });
          } catch {
            // ignore locked files
          }
        }
      }
      cleaned.push(c.name);
    }

    if (cleaned.length === 0) {
      return { ok: false, message: 'Установленные клиенты Discord не найдены' };
    }
    this.log('success', `Очищен кэш: ${cleaned.join(', ')}`);
    return { ok: true, message: `Кэш очищен для: ${cleaned.join(', ')}` };
  }

  // --- User Lists ---

  public getUserListPath(key: UserListKey): string {
    switch (key) {
      case 'list-general-user':
        return path.join(this.listsDir, 'list-general-user.txt');
      case 'list-exclude-user':
        return path.join(this.listsDir, 'list-exclude-user.txt');
      case 'ipset-exclude-user':
        return path.join(this.listsDir, 'ipset-exclude-user.txt');
      case 'targets':
        return path.join(this.utilsDir, 'targets.txt');
    }
  }

  public readUserList(key: UserListKey): { ok: boolean; content: string; filePath: string } {
    this.ensureUserLists();
    const filePath = this.getUserListPath(key);
    const content = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
    return { ok: true, content, filePath };
  }

  public writeUserList(key: UserListKey, content: string): ActionResult {
    const filePath = this.getUserListPath(key);
    fs.writeFileSync(filePath, content, 'utf8');
    this.log('info', `Сохранён список: ${path.basename(filePath)}`);
    return { ok: true, message: `Файл ${path.basename(filePath)} сохранён` };
  }
}
