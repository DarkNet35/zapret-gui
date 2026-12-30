import { app, BrowserWindow, ipcMain, Menu, nativeImage, shell, Tray } from 'electron';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { ZapretService } from './zapretService';
import { TesterService } from './testerService';
import type {
  AppStatus,
  GameFilterConfig,
  IpsetMode,
  LogEntry,
  TestProgressEvent,
  UserListKey,
  YoutubeWSMode,
} from '../shared/types';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let zapretService: ZapretService;
let testerService: TesterService;

function resolveZapretDir(): string {
  const candidates = [
    path.join(process.resourcesPath, 'zapret'),
    path.resolve(__dirname, '..', '..', 'zapret'),
    path.resolve(process.cwd(), 'zapret'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'bin', 'winws2.exe'))) {
      return dir;
    }
  }
  return candidates[1];
}

function resolveAssetsDir(): string {
  const candidates = [
    path.join(process.resourcesPath, 'assets'),
    path.resolve(__dirname, '..', '..', 'assets'),
    path.resolve(process.cwd(), 'assets'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'icon.png'))) {
      return dir;
    }
  }
  return candidates[1];
}

function getAppIcon() {
  const assetsDir = resolveAssetsDir();
  const icoPath = path.join(assetsDir, 'icon.ico');
  const pngPath = path.join(assetsDir, 'icon.png');
  return nativeImage.createFromPath(fs.existsSync(icoPath) ? icoPath : pngPath);
}

function createTrayIcon(active: boolean) {
  const assetsDir = resolveAssetsDir();
  const file = path.join(assetsDir, active ? 'tray-active.png' : 'tray-idle.png');
  return nativeImage.createFromPath(file).resize({ width: 16, height: 16 });
}

function updateTray(status?: AppStatus) {
  if (!tray) return;
  const active = Boolean(status?.winwsRunning);
  tray.setImage(createTrayIcon(active));
  tray.setToolTip(
    active
      ? `Zapret.GUI — Работает (${status?.activeStrategy ?? 'активно'})`
      : 'Zapret.GUI — Остановлен'
  );

  const menu = Menu.buildFromTemplate([
    {
      label: active
        ? `Статус: Работает (${status?.activeStrategy ?? 'winws2'})`
        : 'Статус: Остановлен',
      enabled: false,
    },
    { type: 'separator' },
    {
      label: 'Открыть окно',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'Остановить обход',
      enabled: Boolean(status?.managedProcessRunning),
      click: () => {
        void zapretService.stopStrategy();
      },
    },
    { type: 'separator' },
    {
      label: 'Выход',
      click: async () => {
        isQuitting = true;
        await zapretService.stopStrategy();
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 920,
    minHeight: 600,
    backgroundColor: '#09090b',
    title: 'Zapret.GUI',
    icon: getAppIcon(),
    frame: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production';
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    const devUrl = 'http://localhost:5173';
    const distHtml = path.join(app.getAppPath(), 'dist', 'index.html');
    if (!app.isPackaged && !fs.existsSync(distHtml)) {
      void mainWindow.loadURL(devUrl);
    } else {
      void mainWindow.loadFile(distHtml);
    }
  }

  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    const msg = `Ошибка загрузки интерфейса (${code}): ${desc} [${url}]`;
    zapretService?.log('error', msg);
    void mainWindow?.loadURL(
      `data:text/html;charset=utf-8,${encodeURIComponent(
        `<body style="background:#09090b;color:#fafafa;font-family:Segoe UI,sans-serif;padding:32px"><h2>Zapret.GUI</h2><p>${msg}</p></body>`
      )}`
    );
  });

  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    zapretService?.log('error', `Renderer process gone: ${details.reason}`);
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && zapretService.getMinimizeToTray()) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpc() {
  ipcMain.handle('zapret:getStatus', () => zapretService.getStatus());
  ipcMain.handle('zapret:getStrategies', () => zapretService.getStrategies());
  ipcMain.handle('zapret:getSettings', () => zapretService.getSettings());
  ipcMain.handle('zapret:startStrategy', (_e, fileName: string) =>
    zapretService.startStrategy(fileName)
  );
  ipcMain.handle('zapret:stopStrategy', () => zapretService.stopStrategy());
  ipcMain.handle('zapret:installService', (_e, fileName: string) =>
    zapretService.installService(fileName)
  );
  ipcMain.handle('zapret:removeService', () => zapretService.removeService());
  ipcMain.handle('zapret:saveGameFilter', (_e, config: GameFilterConfig) =>
    zapretService.saveGameFilter(config)
  );
  ipcMain.handle('zapret:setIpsetMode', (_e, mode: IpsetMode) =>
    zapretService.setIpsetMode(mode)
  );
  ipcMain.handle('zapret:setYoutubeWS', (_e, mode: YoutubeWSMode) =>
    zapretService.setYoutubeWS(mode)
  );
  ipcMain.handle('zapret:setAutoUpdateCheck', (_e, enabled: boolean) =>
    zapretService.setAutoUpdateCheck(enabled)
  );
  ipcMain.handle(
    'zapret:replaceActiveFake',
    (_e, target: 'discord' | 'game', sourceName: string) =>
      zapretService.replaceActiveFake(target, sourceName)
  );
  ipcMain.handle('zapret:updateIpsetList', () => zapretService.updateIpsetList());
  ipcMain.handle('zapret:checkHostsUpdate', () => zapretService.checkHostsUpdate());
  ipcMain.handle('zapret:applyHostsUpdate', (_e, content: string) =>
    zapretService.applyHostsUpdate(content)
  );
  ipcMain.handle('zapret:openHostsTools', (_e, tempContent?: string) =>
    zapretService.openHostsTools(tempContent)
  );
  ipcMain.handle('zapret:checkZapretUpdates', () => zapretService.checkZapretUpdates());
  ipcMain.handle('zapret:runDiagnostics', () => zapretService.runDiagnostics());
  ipcMain.handle('zapret:fixTcpTimestamps', () => zapretService.enableTcpTimestamps());
  ipcMain.handle('zapret:removeConflictingServices', () =>
    zapretService.removeConflictingServices()
  );
  ipcMain.handle('zapret:forceCleanDivert', () => zapretService.forceCleanDivert());
  ipcMain.handle('zapret:resetNetworkStack', () => zapretService.resetNetworkStack());
  ipcMain.handle('zapret:clearDiscordCache', () => zapretService.clearDiscordCache());
  ipcMain.handle('zapret:readUserList', (_e, key: UserListKey) =>
    zapretService.readUserList(key)
  );
  ipcMain.handle('zapret:writeUserList', (_e, key: UserListKey, content: string) =>
    zapretService.writeUserList(key, content)
  );
  ipcMain.handle('zapret:startTests', (_e, fileNames: string[]) =>
    testerService.runTests(fileNames)
  );
  ipcMain.handle('zapret:cancelTests', () => testerService.cancel());
  ipcMain.handle('zapret:launchOriginalTestScript', () => {
    const scriptPath = path.join(zapretService.utilsDir, 'test zapret.ps1');
    if (!fs.existsSync(scriptPath)) {
      return { ok: false, message: 'Файл utils/test zapret.ps1 не найден' };
    }
    spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
      { detached: true, stdio: 'ignore' }
    ).unref();
    return { ok: true, message: 'Запущен оригинальный скрипт test zapret.ps1' };
  });

  ipcMain.handle('app:setMinimizeToTray', (_e, enabled: boolean) => {
    zapretService.setMinimizeToTray(enabled);
    void zapretService.emitStatus();
  });

  ipcMain.handle('app:relaunchAsAdmin', () => {
    const exePath = process.execPath;
    const workDir = app.isPackaged ? path.dirname(exePath) : app.getAppPath();
    const psExe = exePath.replace(/'/g, "''");
    const psWorkDir = workDir.replace(/'/g, "''");
    const psCmd = app.isPackaged
      ? `Start-Process -FilePath '${psExe}' -WorkingDirectory '${psWorkDir}' -Verb RunAs`
      : `Start-Process -FilePath '${psExe}' -ArgumentList '${psWorkDir}' -WorkingDirectory '${psWorkDir}' -Verb RunAs`;
    app.releaseSingleInstanceLock();
    spawn('powershell.exe', ['-NoProfile', '-Command', psCmd], {
      detached: true,
      stdio: 'ignore',
    }).unref();
    isQuitting = true;
    setTimeout(() => app.quit(), 400);
  });

  ipcMain.handle('app:openFolder', (_e, subpath?: string) => {
    const target = subpath
      ? path.join(zapretService.zapretDir, subpath)
      : zapretService.zapretDir;
    void shell.openPath(target);
  });

  ipcMain.handle('app:openExternal', (_e, url: string) => {
    void shell.openExternal(url);
  });

  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });

  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });
}

app.setName('Zapret.GUI');
if (process.platform === 'win32') {
  app.setAppUserModelId('com.zapret.gui');
  app.commandLine.appendSwitch('disable-gpu-sandbox');
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  void app.whenReady().then(async () => {
    const zapretDir = resolveZapretDir();

    zapretService = new ZapretService(
      zapretDir,
      (entry: LogEntry) => {
        mainWindow?.webContents.send('zapret:log', entry);
      },
      (status: AppStatus) => {
        mainWindow?.webContents.send('zapret:status', status);
        updateTray(status);
      }
    );

    testerService = new TesterService(zapretService, (ev: TestProgressEvent) => {
      mainWindow?.webContents.send('zapret:testProgress', ev);
    });

    registerIpc();
    createWindow();

    tray = new Tray(createTrayIcon(false));
    tray.on('click', () => {
      if (mainWindow) {
        if (mainWindow.isVisible()) {
          mainWindow.focus();
        } else {
          mainWindow.show();
        }
      }
    });

    const initialStatus = await zapretService.getStatus();
    updateTray(initialStatus);

    // Periodic status refresh every 5s so external service/process changes stay synced
    setInterval(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        void zapretService.emitStatus();
      }
    }, 5000);
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && isQuitting) {
      app.quit();
    }
  });
}
