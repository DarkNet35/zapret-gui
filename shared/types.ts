export type GameFilterMode = 'disabled' | 'all' | 'tcp' | 'udp';
export type IpsetMode = 'loaded' | 'none' | 'any';
export type YoutubeWSMode = 'disabled' | 'ws-fake' | 'ws-disorder' | 'ws-disorder2';

export interface StrategyInfo {
  name: string;
  fileName: string;
  filePath: string;
}

export interface GameFilterConfig {
  mode: GameFilterMode;
  tcpRange: string;
  udpRange: string;
}

export interface ActiveFakesInfo {
  discord: string;
  game: string;
  available: string[];
}

export interface ZapretSettings {
  gameFilter: GameFilterConfig;
  ipsetMode: IpsetMode;
  youtubeWS: YoutubeWSMode;
  autoUpdateCheck: boolean;
  activeFakes: ActiveFakesInfo;
}

export type ServiceState = 'RUNNING' | 'STOPPED' | 'STOP_PENDING' | 'NOT_INSTALLED' | 'UNKNOWN';

export interface AppStatus {
  isAdmin: boolean;
  zapretDir: string;
  localVersion: string;
  winwsRunning: boolean;
  managedProcessRunning: boolean;
  activeStrategy: string | null;
  serviceState: ServiceState;
  serviceStrategy: string | null;
  winDivertState: ServiceState;
  minimizeToTray: boolean;
}

export interface DiagnosticItem {
  id: string;
  title: string;
  status: 'ok' | 'warn' | 'error';
  details: string;
  action?: 'fix_timestamps' | 'remove_conflicts' | 'clear_discord_cache';
  actionLabel?: string;
}

export type UserListKey =
  | 'list-general-user'
  | 'list-exclude-user'
  | 'ipset-exclude-user'
  | 'targets';

export interface TestTarget {
  name: string;
  url: string | null;
  pingTarget: string;
}

export interface TargetCheckResult {
  name: string;
  ok: boolean;
  statusText: string;
  latencyMs: number | null;
}

export interface StrategyTestResult {
  strategy: string;
  passed: number;
  total: number;
  avgLatencyMs: number | null;
  results: TargetCheckResult[];
  error?: string;
}

export interface TestProgressEvent {
  phase: 'starting' | 'testing' | 'done' | 'cancelled';
  currentIndex: number;
  totalStrategies: number;
  currentStrategy: string | null;
  result?: StrategyTestResult;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  details?: string;
}

export interface UpdateCheckResult {
  ok: boolean;
  localVersion: string;
  remoteVersion?: string;
  hasUpdate?: boolean;
  releaseUrl?: string;
  message: string;
}

export interface HostsCheckResult {
  ok: boolean;
  needsUpdate: boolean;
  message: string;
  downloadedContent?: string;
  hostsPath?: string;
}

export interface LogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
}

export interface ZapretAPI {
  getStatus: () => Promise<AppStatus>;
  getStrategies: () => Promise<StrategyInfo[]>;
  getSettings: () => Promise<ZapretSettings>;
  startStrategy: (fileName: string) => Promise<ActionResult>;
  stopStrategy: () => Promise<ActionResult>;
  installService: (fileName: string) => Promise<ActionResult>;
  removeService: () => Promise<ActionResult>;
  saveGameFilter: (config: GameFilterConfig) => Promise<ActionResult>;
  setIpsetMode: (mode: IpsetMode) => Promise<ActionResult>;
  setYoutubeWS: (mode: YoutubeWSMode) => Promise<ActionResult>;
  setAutoUpdateCheck: (enabled: boolean) => Promise<ActionResult>;
  replaceActiveFake: (target: 'discord' | 'game', sourceName: string) => Promise<ActionResult>;
  updateIpsetList: () => Promise<ActionResult>;
  checkHostsUpdate: () => Promise<HostsCheckResult>;
  applyHostsUpdate: (content: string) => Promise<ActionResult>;
  openHostsTools: (tempContent?: string) => Promise<ActionResult>;
  checkZapretUpdates: () => Promise<UpdateCheckResult>;
  runDiagnostics: () => Promise<DiagnosticItem[]>;
  fixTcpTimestamps: () => Promise<ActionResult>;
  removeConflictingServices: () => Promise<ActionResult>;
  forceCleanDivert: () => Promise<ActionResult>;
  resetNetworkStack: () => Promise<ActionResult>;
  clearDiscordCache: () => Promise<ActionResult>;
  readUserList: (key: UserListKey) => Promise<{ ok: boolean; content: string; filePath: string }>;
  writeUserList: (key: UserListKey, content: string) => Promise<ActionResult>;
  startTests: (fileNames: string[]) => Promise<ActionResult>;
  cancelTests: () => Promise<ActionResult>;
  launchOriginalTestScript: () => Promise<ActionResult>;
  setMinimizeToTray: (enabled: boolean) => Promise<void>;
  relaunchAsAdmin: () => Promise<void>;
  openFolder: (subpath?: string) => Promise<void>;
  openExternal: (url: string) => Promise<void>;
  windowMinimize: () => Promise<void>;
  windowMaximize: () => Promise<void>;
  windowClose: () => Promise<void>;
  onLog: (cb: (entry: LogEntry) => void) => () => void;
  onStatusChanged: (cb: (status: AppStatus) => void) => () => void;
  onTestProgress: (cb: (event: TestProgressEvent) => void) => () => void;
}

declare global {
  interface Window {
    zapretAPI: ZapretAPI;
  }
}
