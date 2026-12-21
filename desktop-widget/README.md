# PLNA 데스크톱 위젯 (Tauri)

크롬 앱 모드 + `ops/desktop/pin-widget.ps1` 없이, 진짜 위젯처럼 동작하는
데스크톱 앱이다. `https://plna.vercel.app/widget` 페이지를 얇은 네이티브 창에
담아서 띄운다 — 웹 위젯 코드는 그대로 재사용한다.

## 하는 일

| 기능 | 방식 |
|------|------|
| 프레임 없는 창 | 제목표시줄·테두리 없음 (`decorations: false`) |
| 항상 위 | `alwaysOnTop` — 다른 창에 가려지지 않음 |
| 작업표시줄 숨김 | `skipTaskbar` — 앱 목록에 안 뜸 |
| 창 이동 | 위젯 **맨 위 28px 손잡이 줄**(가운데 알약 표시)을 잡고 드래그 |
| 닫기(X) | 종료가 아니라 트레이로 숨김 |
| 트레이 아이콘 | 보이기/숨기기 · 화면 오른쪽 위로 이동 · 로그인 시 자동 실행 토글 · 종료 |
| 위치·크기 기억 | `tauri-plugin-window-state` 가 자동 저장/복원 |
| 중복 실행 방지 | 두 번 실행하면 기존 창을 앞으로 가져옴 |

로그인 세션은 WebView2 프로필에 저장되므로 **첫 실행 때 한 번만 로그인**하면 된다.

## 가장 쉬운 방법: 만들어진 exe 내려받기 (Rust 설치 불필요)

`desktop-widget/` 이 바뀌어 푸시되면 GitHub Actions(`Widget apps`)가 Windows 에서 대신 빌드한다.

1. GitHub 저장소 → **Actions** → **Widget apps** → 맨 위 초록 체크 실행을 연다.
2. 아래 **Artifacts** 의 `plna-widget-windows` 를 내려받아 압축을 푼다.
3. `plna-widget.exe` 를 `%LOCALAPPDATA%\PLNA\` 같은 고정 폴더에 두고 실행한다.
   (설치형을 원하면 `PLNA Widget_..._x64-setup.exe`)

인터넷에서 받은 파일이라 처음엔 SmartScreen 창이 뜰 수 있다 → 아래 "보안 문제로 차단" 참고.
학교 PC 처럼 `plna.vercel.app` 이 막힌 곳은 아래 "로컬 Next.js 서버" 방법을 쓴다.

## Windows 가 "보안 문제로 차단" 할 때

이 앱은 코드서명이 없다. Windows 는 서명 없는 프로그램을 "알 수 없는 게시자"로 보고
막는데, 악성코드라서가 아니라 **누가 만들었는지 확인할 수 없어서**다. 직접 빌드한
파일이면 통과시켜도 된다. 화면에 따라 둘 중 하나다.

**A. 파란 창 "Windows의 PC 보호" (SmartScreen)**
"Microsoft Defender SmartScreen에서 인식할 수 없는 앱의 시작을 차단했습니다"

1. 창 안의 **추가 정보** 를 누른다 (작은 글씨 링크).
2. 나타나는 **실행** 버튼을 누른다.

이 창은 인터넷에서 받은 표시(Mark of the Web)가 붙은 파일에만 뜬다. 내 PC 에서
`npm run build` 로 만든 파일에는 원래 안 뜨고, 다른 PC 에서 빌드해 클라우드·메신저로
옮겼을 때 뜬다. 표시를 지우면 다음부터 안 뜬다:

```powershell
Unblock-File "<exe 또는 설치 파일 경로>"
```
(또는 파일 우클릭 → 속성 → 아래쪽 **차단 해제** 체크 → 확인)

**B. Windows 보안 알림 "위협이 발견됨" (Defender)**
파일이 격리되고 `Trojan:Win32/Wacatac…` 같은 이름이 붙는다. 갓 컴파일한 서명 없는
Rust 프로그램에 자주 나오는 오탐이다.

1. **Windows 보안** → **바이러스 및 위협 방지** → **보호 기록**
2. 해당 항목 → **작업** → **허용** (또는 **복원**)
3. 계속 잡히면 **설정 관리 → 제외 → 제외 추가** 로 exe 가 있는 폴더를 넣는다.

**설치 프로그램 없이 쓰기 (권장)**

NSIS 설치 파일은 exe 하나보다 검사기에 더 자주 걸린다. 설치 없이 exe 만 쓰려면:

```powershell
npm run build:portable
# → src-tauri\target\release\plna-widget.exe  (이 파일 하나면 된다)
```

원하는 폴더(예: `%LOCALAPPDATA%\PLNA\`)에 복사해 두고 실행한다. 트레이의
"로그인 시 자동 실행"은 그 위치를 기억하므로 나중에 옮기지 말 것.

**근본 해결은 코드서명뿐이다.** Azure Trusted Signing(월 약 10달러, 신원 확인 필요) 이나
OV 인증서(연 수십만 원)로 서명하면 위 창이 뜨지 않는다. 개인용이라 지금은 하지 않는다.

## 첫 실행: 접근 키 한 번 입력

사이트에 `PLNA_ACCESS_KEY` 가 설정돼 있으면 앱 전체에 로그인 문턱이 있다(`GUIDE_MAIN_APP.md`
"사이트 접근 키"). 위젯 창도 예외가 아니라서 **첫 실행 때 창 안에 로그인 화면이 뜬다.**
키를 한 번 입력하면 쿠키(1년)가 WebView2 프로필에 남아 그 뒤로는 바로 위젯이 보인다.

로그인 화면에는 이동 손잡이가 없다 — 위젯 화면으로 넘어가면 나타난다.

## 빌드 준비물 (Windows)

1. **Rust** — <https://rustup.rs> 에서 설치 (기본 옵션 그대로)
2. **Node.js** — 이미 있음 (메인 앱과 동일)
3. **WebView2 런타임** — Windows 11 은 기본 내장, Windows 10 은 대부분 설치되어 있음
4. Visual Studio **C++ Build Tools** — rustup 설치 중에 안내가 나오면 함께 설치

## 실행 / 빌드

```powershell
cd desktop-widget
npm install          # @tauri-apps/cli 설치
npm run dev          # 개발 실행 (컴파일 후 위젯 창이 뜸, 첫 빌드는 몇 분 걸림)
npm run build        # 배포용 빌드 → src-tauri/target/release/bundle/nsis/*.exe 설치 파일
npm run build:portable  # 설치 파일 없이 exe 하나만 → src-tauri/target/release/plna-widget.exe
```

로컬 Next.js 서버로 띄워 보고 싶으면:

```powershell
$env:PLNA_WIDGET_URL = "http://localhost:3000/widget"
npm run dev
```

## 구조

```
desktop-widget/
├── package.json            # tauri CLI 실행용
└── src-tauri/
    ├── tauri.conf.json     # 창은 코드에서 만들므로 windows: []
    ├── capabilities/       # 원격 페이지(plna.vercel.app, localhost)에 드래그 권한 부여
    ├── icons/              # scripts 로 생성한 앱 아이콘 (#0f172a + P)
    └── src/lib.rs          # 창 생성, 트레이, 자동 실행, 닫기→숨김 로직
```

## 이동 손잡이가 어떻게 만들어지나

제목표시줄이 없는 창이라 잡을 곳을 페이지가 만들어 줘야 한다. 손잡이는
**웹 앱(`components/widget/widget-drag-bar.tsx`)이 직접 그린다.** 앱을 다시
설치하지 않아도 배포만 하면 손잡이가 나타난다.

| 층 | 하는 일 |
|----|---------|
| 앱 → 페이지 | 위젯 주소에 `?desktop=1` 을 붙이고, 초기화 스크립트가 `<html>` 에 `data-plna-desktop-widget` 표시를 남긴다 |
| 페이지 | 위 신호(또는 `window.__TAURI_INTERNALS__`)를 보면 맨 위에 `data-tauri-drag-region` 줄을 그린다 |
| 앱 | 그 줄에서 시작된 mousedown 을 받아 창을 끈다. 페이지가 손잡이를 안 그리면(구버전 배포) 스크립트가 대신 하나 얹는다 |

브라우저 탭이나 폰 홈 화면에서 `/widget` 을 열면 신호가 없으므로 손잡이는 나오지 않는다.

**손잡이가 안 보이거나 창이 화면 밖으로 나갔다면** 트레이 아이콘 메뉴의
**"화면 오른쪽 위로 이동"** 을 누른다. 드래그와 무관하게 창을 제자리로 돌려놓는다.

## 참고

- 창 크기 기본값은 420×620 (기존 `pin-widget.ps1` 과 동일). 모서리를 잡고
  조절하면 다음 실행 때 그 크기로 복원된다.
- "로그인 시 자동 실행"은 트레이 메뉴에서 켜고 끈다 (레지스트리 Run 키 사용).
  README 의 시작프로그램 등록 수동 절차는 더 이상 필요 없다.
- 위젯 URL 을 바꾸려면 `src-tauri/src/lib.rs` 의 `WIDGET_URL` 을 수정하거나
  `PLNA_WIDGET_URL` 환경 변수를 쓴다.
