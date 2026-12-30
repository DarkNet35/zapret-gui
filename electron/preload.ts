import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppStatus,
  GameFilterConfig,
  IpsetMode,
  LogEntry,
  TestProgressEvent,
  UserListKey,
  YoutubeWSMode,
  ZapretAPI,
} from '../shared/types';

const api: ZapretAPI = {
  getStatus: () => ipcRenderer.invoke('zapret:getStatus'),
  getStrategies: () => ipcRenderer.invoke('zapret:getStrategies'),
  getSettings: () => ipcRenderer.invoke('zapret:getSettings'),
  startStrategy: (fileName: string) => ipcRenderer.invoke('zapret:startStrategy', fileName),
  stopStrategy: () => ipcRenderer.invoke('zapret:stopStrategy'),
  installService: (fileName: string) => ipcRenderer.invoke('zapret:installService', fileName),
  removeService: () => ipcRenderer.invoke('zapret:removeService'),
  saveGameFilter: (config: GameFilterConfig) =>
    ipcRenderer.invoke('zapret:saveGameFilter', config),
  setIpsetMode: (mode: IpsetMode) => ipcRenderer.invoke('zapret:setIpsetMode', mode),
  setYoutubeWS: (mode: YoutubeWSMode) => ipcRenderer.invoke('zapret:setYoutubeWS', mode),
  setAutoUpdateCheck: (enabled: boolean) =>
    ipcRenderer.invoke('zapret:setAutoUpdateCheck', enabled),
  replaceActiveFake: (target: 'discord' | 'game', sourceName: string) =>
    ipcRenderer.invoke('zapret:replaceActiveFake', target, sourceName),
  updateIpsetList: () => ipcRenderer.invoke('zapret:updateIpsetList'),
  checkHostsUpdate: () => ipcRenderer.invoke('zapret:checkHostsUpdate'),
  applyHostsUpdate: (content: string) => ipcRenderer.invoke('zapret:applyHostsUpdate', content),
  openHostsTools: (tempContent?: string) =>
    ipcRenderer.invoke('zapret:openHostsTools', tempContent),
  checkZapretUpdates: () => ipcRenderer.invoke('zapret:checkZapretUpdates'),
  runDiagnostics: () => ipcRenderer.invoke('zapret:runDiagnostics'),
  fixTcpTimestamps: () => ipcRenderer.invoke('zapret:fixTcpTimestamps'),
  removeConflictingServices: () => ipcRenderer.invoke('zapret:removeConflictingServices'),
  forceCleanDivert: () => ipcRenderer.invoke('zapret:forceCleanDivert'),
  resetNetworkStack: () => ipcRenderer.invoke('zapret:resetNetworkStack'),
  clearDiscordCache: () => ipcRenderer.invoke('zapret:clearDiscordCache'),
  readUserList: (key: UserListKey) => ipcRenderer.invoke('zapret:readUserList', key),
  writeUserList: (key: UserListKey, content: string) =>
    ipcRenderer.invoke('zapret:writeUserList', key, content),
  startTests: (fileNames: string[]) => ipcRenderer.invoke('zapret:startTests', fileNames),
  cancelTests: () => ipcRenderer.invoke('zapret:cancelTests'),
  launchOriginalTestScript: () => ipcRenderer.invoke('zapret:launchOriginalTestScript'),
  setMinimizeToTray: (enabled: boolean) =>
    ipcRenderer.invoke('app:setMinimizeToTray', enabled),
  relaunchAsAdmin: () => ipcRenderer.invoke('app:relaunchAsAdmin'),
  openFolder: (subpath?: string) => ipcRenderer.invoke('app:openFolder', subpath),
  openExternal: (url: string) => ipcRenderer.invoke('app:openExternal', url),
  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowMaximize: () => ipcRenderer.invoke('window:maximize'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  onLog: (cb: (entry: LogEntry) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, entry: LogEntry) => cb(entry);
    ipcRenderer.on('zapret:log', listener);
    return () => ipcRenderer.removeListener('zapret:log', listener);
  },
  onStatusChanged: (cb: (status: AppStatus) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, status: AppStatus) => cb(status);
    ipcRenderer.on('zapret:status', listener);
    return () => ipcRenderer.removeListener('zapret:status', listener);
  },
  onTestProgress: (cb: (event: TestProgressEvent) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, ev: TestProgressEvent) => cb(ev);
    ipcRenderer.on('zapret:testProgress', listener);
    return () => ipcRenderer.removeListener('zapret:testProgress', listener);
  },
};

contextBridge.exposeInMainWorld('zapretAPI', api);
