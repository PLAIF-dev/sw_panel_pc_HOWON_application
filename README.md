# Kia Partner Desktop

## Requirements

- Node.js `>=20.19.0`
- pnpm `>=10.0.0` (project package manager: pnpm 10.24.0)

## Getting started

```sh
corepack enable
pnpm install
pnpm dev
```

`pnpm build` creates a distributable for the current platform. `pnpm build:dir` creates an unpacked app for a quick local packaging check.

The renderer is React + TypeScript and the desktop shell uses Electron with a context-isolated preload. In 설정, enter the server IPv4 address and port. API 연결 테스트 checks the draft address, and 저장하고 연결 makes it the active target.

## Mock transport

`pnpm dev` connects to the configured server. Run `VITE_PANEL_TRANSPORT=mock pnpm dev` to use in-memory HTTP and SignalR implementations with separate settings and favorites. In 설정, add 모의 레시피 to favorites, then start it in 모니터 및 제어 to try the runtime parameter editor.

## Windows touch panel

Use the 1920×1080 display at 100% Windows display scaling. In the kiosk account, set **Settings > Time & language > Typing > Touch keyboard > Show the touch keyboard** to **Always** on Windows versions that offer this option. With the packaged app in kiosk mode, tap the IP and port fields and confirm that the Windows touch keyboard opens, the focused field stays visible, and the IP keyboard can enter a period. The runtime parameter editor uses the in-app keypad.

## Field signal configuration

Populate the production mapping in `src/renderer/ui/connection/fieldSignals.ts` with the site's confirmed Modbus slave service ID, register type, address, and value meanings. For each installed recipe, map carriage connection and robot alarm to runtime parameter IDs. Map the carriage alarm to the runtime parameter bound to the approved Modbus master register. Enter approved parameter units and ranges in that same recipe mapping. The production mapping starts empty, and the mock transport uses a separate sample mapping. Robot connection remains unavailable until the controller manager exposes its connection state.
