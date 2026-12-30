# Zapret.GUI

Современное десктопное приложение для Windows поверх **[Flowseal/zapret-discord-youtube v2.0.0](https://github.com/Flowseal/zapret-discord-youtube)** (`winws2.exe` / `zapret2`).

Позволяет управлять стратегиями обхода, службой Windows, фильтрами, списками доменов, тестированием и диагностикой без чёрных окон консоли и ручного редактирования `.bat`-файлов.

## Скачать готовый `.exe`

Перейдите на вкладку **[Releases](https://github.com/DarkNet35/zapret-gui/releases/latest)** и скачайте:
- **`Zapret.GUI.Setup.1.0.1.exe`** *(рекомендуется)* — установщик Windows, сам создаёт ярлык **`Zapret.GUI`** на рабочем столе и в меню «Пуск».
- **`Zapret.GUI-1.0.1-Portable.exe`** — портативная версия в одном файле без установки.

> **Важно:** Приложение запрашивает права администратора (UAC) — они необходимы драйверу `WinDivert64.sys` и управлению службой Windows. Если антивирус ругается на `WinDivert`, добавьте папку с приложением в исключения (подробнее в [оригинальном README](https://github.com/Flowseal/zapret-discord-youtube)).

---

## Возможности

- **Главная:**
  - Запуск и остановка любой из 24 стратегий (`general`, `ALT`–`ALT14`, `FAKE TLS AUTO*`, `SIMPLE FAKE*`, `EXP`) в 1 клик.
  - Установка и удаление службы Windows (`zapret` автозапуск) одним тумблером.
  - Сворачивание в системный трей с быстрым меню.
  - Встроенный сворачиваемый журнал вывода `winws2.exe`.
- **Автоподбор:**
  - Выбор конкретных стратегий или тестирование всех сразу по целям из `utils/targets.txt` (Discord, YouTube, Google, Cloudflare, DNS).
  - Ранжирование результатов по количеству доступных сервисов и среднему отклику (мс) с запуском лучшей стратегии в 1 клик.
  - Запуск оригинального скрипта `utils/test zapret.ps1` (включая DPI checkers).
- **Настройки (`service.bat`):**
  - **Game Filter** (`disabled` / `TCP + UDP` / `TCP` / `UDP`) + настройка диапазонов портов.
  - **IPSet Filter** (`none` / `loaded` / `any`) + обновление `ipset-all.txt` с GitHub.
  - **YouTube WS** (`disabled` / `ws-disorder` / `ws-disorder2` / `ws-fake`).
  - **Активные фейки (UDP)** — замена бинарных шаблонов для Discord Voice и GameFilter UDP.
  - Проверка обновлений `zapret` и автоматическое обновление системного файла `hosts` (с созданием бэкапа `hosts.zapret.bak` и сбросом DNS).
- **Списки:**
  - Встроенный редактор `list-general-user.txt`, `list-exclude-user.txt`, `ipset-exclude-user.txt` и `utils/targets.txt`.
- **Диагностика:**
  - Проверка BFE, системного прокси, TCP Timestamps, AdGuard, Killer, Intel Connectivity, Check Point, SmartByte, кириллицы в пути, OneDrive, `WinDivert64.sys`, VPN, `hosts` и конфликтующих служб.
  - Быстрые инструменты: очистка кэша Discord, принудительная очистка зависших драйверов `*Divert*` и сброс сетевого стека Windows (`winsock` / `ip` / `proxy` / `flushdns`).

---

## Сборка из исходного кода

Требования: **Node.js 20+** и Windows 10/11 (x64).

```powershell
# 1. Установка зависимостей
npm install

# 2. Сборка фронтенда и Electron
npm run build

# 3. Запуск (рекомендуется от имени администратора)
npm start

# 4. Сборка портативного .exe в папку release/
npm run dist
```

---

## Благодарности

- [bol-van/zapret2](https://github.com/bol-van/zapret2) — оригинальный движок `winws2` и Lua-скрипты.
- [Flowseal/zapret-discord-youtube](https://github.com/Flowseal/zapret-discord-youtube) — стратегии, списки и `service.bat`.
