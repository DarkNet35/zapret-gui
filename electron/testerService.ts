import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import {
  ActionResult,
  StrategyTestResult,
  TargetCheckResult,
  TestProgressEvent,
  TestTarget,
} from '../shared/types';
import { ZapretService } from './zapretService';

function execFileAsync(
  file: string,
  args: string[],
  timeoutMs = 8000
): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 2 * 1024 * 1024 },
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

export class TesterService {
  private zapret: ZapretService;
  private onProgress: (ev: TestProgressEvent) => void;
  private running = false;
  private cancelRequested = false;

  constructor(zapret: ZapretService, onProgress: (ev: TestProgressEvent) => void) {
    this.zapret = zapret;
    this.onProgress = onProgress;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public cancel(): ActionResult {
    if (!this.running) {
      return { ok: true, message: 'Тестирование не запущено' };
    }
    this.cancelRequested = true;
    this.zapret.log('warn', 'Запрошена отмена тестирования стратегий...');
    return { ok: true, message: 'Отмена тестирования...' };
  }

  public loadTargets(): TestTarget[] {
    const filePath = path.join(this.zapret.utilsDir, 'targets.txt');
    if (!fs.existsSync(filePath)) return [];
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    const targets: TestTarget[] = [];

    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const m = /^([A-Za-z0-9_]+)\s*=\s*"([^"]+)"/.exec(line);
      if (!m) continue;
      const name = m[1];
      const value = m[2].trim();
      if (value.startsWith('PING:')) {
        targets.push({
          name,
          url: null,
          pingTarget: value.replace(/^PING:\s*/i, ''),
        });
      } else {
        const host = value.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
        targets.push({ name, url: value, pingTarget: host });
      }
    }
    return targets;
  }

  private async checkSingleTarget(target: TestTarget): Promise<TargetCheckResult> {
    if (!target.url) {
      // Ping only
      const start = Date.now();
      const res = await execFileAsync('ping', ['-n', '1', '-w', '2500', target.pingTarget], 4000);
      const elapsed = Date.now() - start;
      const timeMatch = /(?:time|время)[=<](\d+)\s*(?:ms|мс)/i.exec(res.stdout);
      const ok = res.code === 0 && (timeMatch !== null || /TTL=/i.test(res.stdout));
      return {
        name: target.name,
        ok,
        statusText: ok ? `PING ${timeMatch ? timeMatch[1] : elapsed}ms` : 'PING FAIL',
        latencyMs: ok ? (timeMatch ? Number(timeMatch[1]) : elapsed) : null,
      };
    }

    // HTTP/TLS check via Windows built-in curl.exe
    const curlPath = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'curl.exe');
    const curlBin = fs.existsSync(curlPath) ? curlPath : 'curl';
    const start = Date.now();
    const res = await execFileAsync(
      curlBin,
      [
        '-sS',
        '-I',
        '-L',
        '--max-time',
        '4',
        '--connect-timeout',
        '3',
        '-o',
        'NUL',
        '-w',
        '%{http_code}|%{time_total}',
        target.url,
      ],
      6000
    );
    const elapsed = Date.now() - start;
    const out = res.stdout.trim();
    const [codeStr, timeSecStr] = out.split('|');
    const httpCode = Number(codeStr);
    const ok = res.code === 0 && httpCode >= 100 && httpCode < 600;
    const latencyMs =
      ok && timeSecStr && !Number.isNaN(Number(timeSecStr))
        ? Math.round(Number(timeSecStr) * 1000)
        : ok
        ? elapsed
        : null;

    return {
      name: target.name,
      ok,
      statusText: ok ? `HTTP ${httpCode}` : `ERR (${res.code})`,
      latencyMs,
    };
  }

  public async runTests(fileNames: string[]): Promise<ActionResult> {
    if (this.running) {
      return { ok: false, message: 'Тестирование уже выполняется' };
    }
    if (!fileNames.length) {
      return { ok: false, message: 'Не выбрано ни одной стратегии для теста' };
    }

    const svcState = await this.zapret.getServiceState('zapret');
    if (svcState === 'RUNNING') {
      return {
        ok: false,
        message: 'Перед запуском тестов остановите/удалите службу Windows "zapret".',
      };
    }

    const targets = this.loadTargets();
    if (!targets.length) {
      return { ok: false, message: 'Список целей utils/targets.txt пуст' };
    }

    this.running = true;
    this.cancelRequested = false;

    this.onProgress({
      phase: 'starting',
      currentIndex: 0,
      totalStrategies: fileNames.length,
      currentStrategy: null,
    });

    this.zapret.log(
      'info',
      `Запуск тестирования ${fileNames.length} стратегий по ${targets.length} целям...`
    );

    try {
      for (let i = 0; i < fileNames.length; i++) {
        if (this.cancelRequested) {
          this.onProgress({
            phase: 'cancelled',
            currentIndex: i,
            totalStrategies: fileNames.length,
            currentStrategy: null,
          });
          await this.zapret.stopStrategy();
          return { ok: true, message: 'Тестирование отменено пользователем' };
        }

        const fileName = fileNames[i];
        const strategyName = fileName.replace(/\.bat$/i, '');

        this.onProgress({
          phase: 'testing',
          currentIndex: i,
          totalStrategies: fileNames.length,
          currentStrategy: strategyName,
        });

        const startRes = await this.zapret.startStrategy(fileName);
        if (!startRes.ok) {
          const failedResult: StrategyTestResult = {
            strategy: strategyName,
            passed: 0,
            total: targets.length,
            avgLatencyMs: null,
            results: [],
            error: startRes.message,
          };
          this.onProgress({
            phase: 'testing',
            currentIndex: i + 1,
            totalStrategies: fileNames.length,
            currentStrategy: strategyName,
            result: failedResult,
          });
          continue;
        }

        // Wait briefly for WinDivert filter initialization
        await new Promise((r) => setTimeout(r, 800));

        // Run target checks in parallel (batched by 6)
        const results: TargetCheckResult[] = [];
        for (let b = 0; b < targets.length; b += 6) {
          if (this.cancelRequested) break;
          const batch = targets.slice(b, b + 6);
          const batchRes = await Promise.all(batch.map((t) => this.checkSingleTarget(t)));
          results.push(...batchRes);
        }

        await this.zapret.stopStrategy();

        const passed = results.filter((r) => r.ok).length;
        const latencies = results
          .map((r) => r.latencyMs)
          .filter((v): v is number => v !== null);
        const avgLatencyMs =
          latencies.length > 0
            ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
            : null;

        const stratResult: StrategyTestResult = {
          strategy: strategyName,
          passed,
          total: targets.length,
          avgLatencyMs,
          results,
        };

        this.onProgress({
          phase: 'testing',
          currentIndex: i + 1,
          totalStrategies: fileNames.length,
          currentStrategy: strategyName,
          result: stratResult,
        });
      }

      this.onProgress({
        phase: 'done',
        currentIndex: fileNames.length,
        totalStrategies: fileNames.length,
        currentStrategy: null,
      });

      this.zapret.log('success', 'Тестирование стратегий завершено');
      return { ok: true, message: 'Тестирование завершено' };
    } finally {
      this.running = false;
      this.cancelRequested = false;
    }
  }
}
