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

## Windows x64 installers

| Command | Installer | Window mode |
| --- | --- | --- |
| `pnpm build:win` | `release/PLAIF Setup <version>.exe` | Fixed 1920×1080 fullscreen kiosk |
| `pnpm build:win:dev` | `release/windows-dev/PLAIF Dev Setup <version>.exe` | Resizable window for developer review |

PLAIF Dev uses a separate installer identity and local settings directory, so both versions can be installed on the same Windows PC. Both NSIS builds verify the CRC of the uninstaller embedded in the final EXE. If verification fails, the build exits with an error and renames the installer with an `.invalid` suffix.

The renderer is React + TypeScript and the desktop shell uses Electron with a context-isolated preload. In 설정, enter the server IPv4 address and port. 연결 테스트 checks the draft address, and 저장하고 연결 makes it the active target.

## 패널앱 구조

```mermaid
flowchart TB
    Main["Electron 키오스크 창"] --> App["React App"]
    App --> Tabs["모니터 및 제어 · 파라미터 · 통계 · 설정"]
    App <--> Store["로컬 저장소 · 서버 주소와 레시피 선택·즐겨찾기"]
    Tabs -->|"조회·제어"| Session["PanelSession"]
    Session -->|"연결·권한·실행 상태"| Tabs
    Session <--> Transport["통신 인터페이스 · PanelApi / PanelHubs"]
    Transport <--> Mock["모의 모드 · 메모리 내 서버"]
    Transport <-->|"HTTP · 조회와 명령"| Server["설정한 서버"]
    Transport <-->|"SignalR · 실행·로봇·시스템 파라미터·제어권"| Server
    Server -->|"SSE · 실행 시작과 제어 모드 변경"| Transport
```

### 서버 연결 상태

```mermaid
flowchart LR
    Settings["설정 · 저장하고 연결"] --> Session["선택한 IP·포트의 세션"]
    Session --> HTTP["HTTP · 프록시 상태 조회"]
    Session --> Hub["SignalR · 로봇 상태 구독"]
    HTTP -->|"초기 상태"| Proxy["로봇 프록시 상태"]
    Hub -->|"상태 변경"| Proxy
    Proxy --> GNB["상단 · 서버 연결"]
    Test["설정 · 연결 테스트"] --> Probe["입력 중인 IP·포트로 버전 조회"]
    Probe --> Busy["조회 중 · 버튼 오른쪽 스피너와 중복 요청 차단"]
    Probe --> Result["버튼 배경색 변경 · 오른쪽에 성공 또는 실패 표시"]
```

### 레시피 속도 적용과 실행

```mermaid
flowchart LR
    Draft["단계별 속도 선택"] --> Apply["속도 적용"]
    Apply -->|"실행 전"| Write["서버 속도 설정"]
    Write --> Check["서버 값 재조회"]
    Check -->|"일치"| Current["적용 완료"]
    Check -->|"확인 실패"| Error["오류 표시"]
    Run["실행 버튼"] --> Read["서버 속도 재조회"]
    Read -->|"속도와 실행 조건 유효"| Start["실행 요청"]
    Apply -->|"일시정지 중"| Pending["재개 속도를 화면에 보관"]
    Pending -->|"재개 버튼"| Resume["선택한 속도로 재개 요청"]
```

## React Developer Tools

Install [React Developer Tools](https://chromewebstore.google.com/detail/react-developer-tools/fmkadmapgofadopljbjfkapdkoienihi) in Google Chrome. `pnpm dev` loads the extension from your local Chrome profiles. Press `F12` in the Electron window to open DevTools and select **Components** or **Profiler**. If the tabs are hidden, open the **More tabs** (`»`) menu.

For a custom Chrome profile location, set `REACT_DEVTOOLS_PATH` to the unpacked extension directory containing `manifest.json` before running `pnpm dev`.

## Mock transport

`pnpm dev` connects to the configured server. Run `VITE_PANEL_TRANSPORT=mock pnpm dev` to use in-memory HTTP and SignalR implementations with separate settings and favorites. In 설정, add 모의 레시피 to favorites, then select and start it in 모니터 및 제어 to try the runtime parameter editor.

## Windows touch panel

Use the 1920×1080 display at 100% Windows display scaling. In the kiosk account, set **Settings > Time & language > Typing > Touch keyboard > Show the touch keyboard** to **Always** on Windows versions that offer this option. With the packaged app in kiosk mode, tap the IP and port fields and confirm that the Windows touch keyboard opens, the focused field stays visible, and the IP keyboard can enter a period. The runtime parameter editor uses the in-app keypad.

## Field signal configuration

Populate the production mapping in `src/renderer/ui/connection/fieldSignals.ts` with the site's confirmed Modbus slave service ID, register type, address, and value meanings. For each installed recipe, map carriage connection and robot alarm to runtime parameter IDs. Map the carriage alarm to the runtime parameter bound to the approved Modbus master register. Enter approved parameter units and ranges in that same recipe mapping. The production mapping starts empty, and the mock transport uses a separate sample mapping. The robot connection indicator reads `maraState` from the robot state stream.
