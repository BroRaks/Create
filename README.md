# Raks Create Server — 모드팩 원클릭 런처

친구가 **`PackPatcher.exe` 하나만 받아서 [게임 시작] 한 번 누르면** 끝나는 런처입니다.
이 런처가 자기 폴더에 **마인크래프트·NeoForge·자바를 직접 설치**하고, 그 폴더에 모드팩(`mods` · `config` · `kubejs` · `resourcepacks` …)을 패치한 뒤 게임을 실행합니다.
**친구 PC에 CurseForge 를 설치할 필요가 없습니다.**

```
[내 PC]  pack/ 폴더에 모드팩 넣고  git tag 1.1  push
   │
   ▼  GitHub Actions 가 자동으로 (2~4분)
Release:  pack.zip  +  mods-pack.zip  +  custom-mods-pack.zip  +  patch-pack.zip  +  manifest.json  +  PackPatcher.exe
   │
   ▼  친구 PC 에서 PackPatcher.exe 실행 → [게임 시작]
게임 파일 설치(첫 1회, 약 1GB) → 패치 → 게임 실행 (세이브·설정은 그대로)
```

게임은 `%APPDATA%\RaksCreate\minecraft` 에 설치되고, 바뀌기 전 파일은 `_patcher_backup` 폴더에 자동 백업됩니다(최근 2개 버전).

## 0. 패치노트 (`PATCH_NOTES.txt`)

런처 화면의 **패치노트** 는 저장소 루트의 `PATCH_NOTES.txt` 를 먼저 읽습니다
(`https://raw.githubusercontent.com/BroRaks/Create/main/PATCH_NOTES.txt`).

- GitHub 웹에서 이 파일만 고치면 **릴리즈를 새로 만들지 않아도** 다음 실행부터 바로 반영됩니다.
- 파일이 없거나 비어 있으면 **최신 릴리즈 본문**을 대신 보여 줍니다.

---

## 1. 들어 있는 것

| 경로 | 역할 |
|---|---|
| `launcher/` | Windows 런처 앱 (C# .NET 8, WinForms, 한국어 UI) — 게임 설치·패치·실행 |
| `launcher/PatcherConfig.cs` | **형락님이 고칠 곳 — GitHub 아이디/저장소 이름, 서버 주소** |
| `pack-builder/build_pack.py` | 모드팩 폴더 → `pack.zip` + 3단 레이어(`mods-pack.zip` · `custom-mods-pack.zip` · `patch-pack.zip`) + `manifest.json` 만드는 도구 (파이썬, 추가 설치 없음) |
| `.github/workflows/release.yml` | 태그를 밀면 릴리즈까지 자동으로 만드는 GitHub Actions 설정 |
| `pack/` | **여기에 모드팩 파일을 넣습니다** (지금은 비어 있음) |

---

## 2. 5분 설치

### ① 저장소에 올리기

이미 있는 **`BroRaks/Create`** 저장소에 이 폴더를 그대로 올립니다. (Public 이어야 합니다)

```powershell
cd launcher-kit
git init
git add -A
git commit -m "패치 런처 키트"
git branch -M main
git remote add origin https://github.com/BroRaks/Create.git
git push -u origin main
```

> **Public 이어야 합니다.** 친구가 로그인 없이 exe를 받아야 하기 때문입니다.
> 비공개로 쓰려면 `PatcherConfig.cs` 의 `GithubToken` 에 토큰을 넣어야 하고, 그 토큰이 exe 안에 들어가므로 추천하지 않습니다.
>
> 저장소 → **Settings → Actions → General → Workflow permissions** 에서
> **Read and write permissions** 가 선택되어 있는지 한 번만 확인해 주세요. (릴리즈를 만들 권한)

### ② `launcher/PatcherConfig.cs` 두 줄만 고치기

```csharp
// ▼▼▼ 여기 두 줄만 고치세요 ▼▼▼
public const string GithubOwner = "BroRaks";   // GitHub 아이디
public const string GithubRepo  = "Create";     // 저장소 이름
// ▲▲▲ 여기 두 줄만 고치세요 ▲▲▲

public const string ServerDisplayName = "Raks Create Server";   // 창 제목에 뜨는 이름 (선택)
```

### ③ `pack/` 폴더에 모드팩 넣기

CurseForge 인스턴스 폴더를 통째로 복사해 넣으면 됩니다.

```
C:\Users\<이름>\curseforge\minecraft\Instances\<내서버>\   ← 이 폴더 안의 것들을
launcher-kit\pack\                                        ← 여기로 복사
```

`mods`, `config`, `kubejs`, `resourcepacks`, `shaderpacks`, `defaultconfigs` … 전부 넣으세요.

**게임·로더 버전**은 `pack\minecraftinstance.json`(CurseForge 인스턴스 파일)에서 자동으로 읽습니다.
지금은 마인크래프트 `1.21.1` / NeoForge `21.1.268` 으로 적혀 있습니다.
다른 버전으로 바꿀 때는 그 파일을 고치거나 빌더에 직접 넘기면 됩니다.

```powershell
python pack-builder\build_pack.py pack --version 1.4 --minecraft 1.21.1 --loader neoforge --loader-version 21.1.268
```

**아래는 넣지 않아도 됩니다** (자동으로 빠집니다):
`saves`, `screenshots`, `logs`, `crash-reports`, `journeymap`, `XaeroWorldMap`, `XaeroWaypoints`,
`replay_recordings`, `backups`, `options.txt`, `servers.dat`, `minecraftinstance.json`, `_patcher_backup`

> ⚠️ GitHub 은 **한 파일 100MB** 까지만 받습니다. 아주 큰 모드 jar/리소스팩이 있으면
> `git push` 가 거부되니, 그때는 그 파일만 빼거나 Git LFS 를 쓰세요.
>
> 💡 버전을 낼 때마다 모드팩 파일이 git 기록에 쌓이므로 저장소가 점점 커집니다.
> 모드 200개짜리 팩이면 몇 버전 만에 수백 MB가 될 수 있습니다. 그럴 때는 오래된 태그를 정리하거나,
> `pack/` 대신 릴리즈에만 파일을 올리는 방식으로 바꾸면 됩니다(지금은 단순함을 위해 git 방식).

### ④ 태그 올리기

```powershell
git add -A
git commit -m "1.1"
git tag -a 1.1 -m "첫 배포"
git push origin main --follow-tags
```

태그가 올라가면 GitHub **Actions** 탭에서 자동으로 빌드가 시작됩니다.
끝나면 저장소의 **Releases** 에 `pack.zip`, `mods-pack.zip`, `custom-mods-pack.zip`, `patch-pack.zip`, `manifest.json`, `PackPatcher.exe` 가 올라와 있습니다.
이미 같은 이름의 릴리즈가 있으면 그 릴리즈에 파일만 갱신합니다.

> 먼저 확인하고 싶으면 로컬에서 미리 돌려 보세요:
> ```powershell
> python pack-builder\build_pack.py pack --version 1.1 --dry-run
> ```

### ⑤ 친구에게 링크 주기

```
https://github.com/BroRaks/Create/releases/latest/download/PackPatcher.exe
```

이 주소는 **항상 최신 릴리즈의 exe** 를 가리킵니다. 한 번만 공유해 두면 새 버전이 나와도 그대로 씁니다.
디스코드 공지에 이 링크와 아래 "친구 사용법"만 붙여 두면 됩니다.

---

## 3-0. 경고 없이 설치하기 — `install.cmd`

브라우저로 `PackPatcher.exe` 를 직접 받으면 Windows 가 "PC를 보호했습니다" 경고를 띄운다.
`install.cmd` 는 파워셸로 내려받은 뒤 `Unblock-File` 로 인터넷 표시를 지우고 실행하므로 그 경고가 뜨지 않는다.

- 받는 곳: `https://raw.githubusercontent.com/BroRaks/Create/main/install.cmd`
- 친구에게는 이 한 줄을 주면 된다: "위 주소에서 install.cmd 받아서 실행하면 런처가 설치됩니다."
- 설치 위치: `%LOCALAPPDATA%\RaksCreate\PackPatcher.exe`

## 3. 친구(유저) 사용법

1. 위 링크에서 `PackPatcher.exe` 를 받습니다. (대략 30~60MB, 설치 과정 없음)
2. 처음 실행하면 Windows 가 "PC를 보호했습니다" 경고를 띄울 수 있습니다 →
   **[추가 정보] → [실행]** 을 누르면 됩니다. (서명 안 된 프로그램이라 뜨는 안내입니다)
3. **[게임 시작]** 한 번이면 끝납니다.
   - 첫 실행: 게임 파일(마인크래프트 1.21.1 + NeoForge + 자바)을 이 런처가 직접 내려받습니다.
     **약 1GB · 인터넷 속도에 따라 5~10분** 걸리고, 두 번째부터는 바로 실행됩니다.
   - 패치: 최신 모드팩(`mods` · `config` · `kubejs` …)을 게임 폴더에 맞춥니다.
   - 로그인: 첫 때만 **앱 안에 뜨는 마이크로소프트 로그인 창**에서 로그인합니다(브라우저 안 열림). 다음부터는 자동 로그인.
   - 서버(`raks.kro.kr`)에 자동 접속합니다. [설정]에서 고거나 주소를 바꿀 수 있습니다.
4. 게임이 켜져 있는 동안 런처 창은 숨겨지고, 게임을 끄면 다시 나타나 새 버전을 확인합니다.

- 패치만 하고 싶으면 **[패치하기]** 를 따로 누르면 됩니다(게임은 실행하지 않습니다).
- 게임 폴더를 직접 보고 싶으면 **[게임 폴더 열기]** 를 쓰세요.

### 런처가 저장하는 것 (전부 내 PC 안)

| 경로 | 내용 |
|---|---|
| `%LOCALAPPDATA%\RaksCreate\msauth.json` | 마이크로소프트 로그인 토큰(윈도우 DPAPI 로 암호화, 자동 로그인용) |
| `%LOCALAPPDATA%\RaksCreate\settings.json` | 메모리·자동 접속·창 숨김·자바 경로 |
| `%LOCALAPPDATA%\RaksCreate\runtime\java-21\` | 자동으로 받은 자바 |
| `%LOCALAPPDATA%\RaksCreate\webview2\` | 로그인 창(WebView2) 캐시 |
| `%APPDATA%\RaksCreate\minecraft\` | **게임 폴더** — versions·libraries·assets·mods·config·kubejs·saves |

로그아웃은 창의 **[로그아웃]** 버튼(msauth.json 삭제)으로 합니다.

---

## 4. 새 버전 낼 때 (매번 하는 일)

```powershell
# 1) pack/ 안의 파일 고치기 (mods 새로 넣기, kubejs 스크립트 교체 등)
# 2) 커밋 + 태그
git add -A
git commit -m "상점 v12, 프로필 v27"
git tag -a 1.2 -m "상점 UI 개선 / 프로필 칭호 버그 수정"
git push origin main --follow-tags
```

끝입니다. 친구는 exe 를 다시 받을 필요 없이 **[패치하기]** 만 누르면 됩니다.
(패처 자체를 고쳤을 때만 exe 를 다시 받게 됩니다 — 같은 링크에서 새 exe가 받아집니다.)

---

## 5. 자주 나는 문제

| 증상 | 원인 / 해결 |
|---|---|
| "게임 파일을 내려받지 못했습니다" | 인터넷·방화벽 확인. 다시 [게임 시작]을 누르면 받은 파일은 건너뛰고 이어 받습니다 |
| "처음 실행인데 첫 다운로드가 너무 느려요" | 첫 회는 게임 본체 약 1GB 를 받습니다. 이후에는 바뀐 모드팩 파일만 받습니다 |
| "디스크 공간이 부족합니다" | 게임 폴더가 있는 드라이브에 2GB 이상 빈 공간 필요 |
| "이 팩은 게임 버전 정보가 없습니다" | manifest 에 `minecraft`/`loader` 가 없음 → 빌더를 다시 돌리거나 `--minecraft` 로 지정 |
| "NeoForge 설치에 실패했습니다" | 로더 버전이 그 마인크래프트 버전에 없는 경우가 많습니다. `https://maven.neoforged.net` 에서 확인 |
| 다운로드가 안 됨 / "GitHub 에 접속하지 못했어요" | 인터넷·방화벽·VPN 확인. 사내망이면 api.github.com 이 막혀 있을 수 있음 |
| "저장소를 찾을 수 없어요" | `PatcherConfig.cs` 의 아이디/저장소 이름 오타, 또는 저장소가 Private |
| "manifest.json 파일이 없어요" | Actions 빌드가 실패함 → 저장소 **Actions** 탭에서 빨간 로그 확인 |
| "GitHub 가 요청을 거절했어요(403)" | 호출 제한(1시간 60회)에 걸림 → 잠시 후 다시 |
| 패치 중 "파일이 손상됐어요(sha256 불일치)" | 다운로드가 끊김 → 다시 [패치하기] |
| 패치 후 게임이 크래시 | `%APPDATA%\RaksCreate\minecraft\_patcher_backup\<이전버전>\` 안의 파일을 원래 위치로 덮어쓰면 되돌아갑니다 |
| "직접 고친 파일 N개를 덮어씁니다" 경고 | 정상 동작입니다. 그 파일도 백업해 두고 덮어씁니다 |
| exe 가 너무 크다 | .NET 런타임까지 포함한 단일 파일이라 그렇습니다(친구 PC에 .NET 설치 불필요) |

---

## 6. 왜 KubeJS 클라이언트 스크립트는 각자 받아야 하나

KubeJS 는 서버에 접속한다고 `client_scripts`·`startup_scripts` 가 자동으로 내려오지 않습니다.
서버가 나눠 주는 건 레지스트리·패킷뿐이라, `/프로필` 같은 화면 스크립트는 **각자 PC에 파일이 있어야** 뜹니다.
그래서 이 패처가 `kubejs` 폴더까지 통째로 맞춰 줍니다. (서버 스크립트는 서버에만 있어도 됩니다 — 같이 배포해도 무해합니다.)

---

## 7. 안전 설계 (친구 PC를 건드리는 범위)

- **관리자 권한을 요구하지 않습니다** (`asInvoker`). 설치 과정도, 레지스트리도 없습니다.
- 다운로드는 **https 만** 받습니다.
- `manifest.json` 에 적힌 **상대경로 밖으로는 절대 쓰지 않습니다**
  (`..`, 절대경로, 드라이브 문자, 예약된 이름 전부 차단).
- 압축파일의 **sha256 을 먼저 검증**하고, 파일별로도 다시 검증합니다.
  검증에 실패하면 **게임 폴더를 건드리기 전에 중단**합니다.
- `preserve` 패턴(`options.txt`, `saves/**`, `config/*-client.toml` …)에 걸리는 파일은
  **덮어쓰지도, 지우지도 않습니다.**
- 지우는 것은 **이전에 이 패처가 설치한 파일 중 새 버전에서 빠진 것**뿐이고,
  `deleteRoots`(`mods`, `config`, `kubejs` …) 안에서만 지웁니다.
- 덮어쓰기·삭제 전 원본을 `_patcher_backup\<버전>\` 에 복사합니다(최근 2개 보관).

---

## 8. 바꾸고 싶을 때

**보존/삭제 규칙** — 기본값은 `pack-builder/build_pack.py` 위쪽 상수에 있습니다.

```powershell
# 게임·로더 버전을 직접 지정 (minecraftinstance.json 이 없을 때)
python pack-builder\build_pack.py pack --version 1.2 --minecraft 1.21.1 --loader neoforge --loader-version 21.1.268

# 특정 설정 파일도 유저 것을 유지하고 싶을 때 (추가)
python pack-builder\build_pack.py pack --version 1.2 --preserve "config/jei/**,config/embeddium-options.json"

# 기본 보존 목록을 쓰지 않고 직접 정할 때
python pack-builder\build_pack.py pack --version 1.2 --preserve-only "saves/**,options.txt,config/*-client.toml"

# 삭제 허용 폴더 추가 (기본: mods, config, kubejs, resourcepacks, shaderpacks + 자동 감지)
python pack-builder\build_pack.py pack --version 1.2 --delete-roots "defaultconfigs"
```

**앱 아이콘** — `launcher/` 에 `app.ico` 를 넣고 `PackPatcher.csproj` 에 추가:

```xml
<ApplicationIcon>app.ico</ApplicationIcon>
```

**이름 바꾸기** — `PatcherConfig.cs` 의 `ServerDisplayName` 만 바꾸면 창 제목/문구가 바뀝니다.
exe 파일 이름 자체를 바꾸려면 `PatcherConfig.cs` 의 `CurrentExeName` 과
`.github/workflows/release.yml` 의 `publish/PackPatcher.exe` 부분을 같이 고치세요.

---

## 9. 로컬에서 직접 빌드해 보기 (선택)

```powershell
# 모드팩 배포물만 만들기
python pack-builder\build_pack.py pack --version 1.1

# exe 만들기 (.NET 8 SDK 필요)
dotnet publish launcher\PackPatcher.csproj -c Release -r win-x64 --self-contained true `
  -p:PublishSingleFile=true -p:EnableCompressionInSingleFile=true -o publish
```

결과: `dist\pack.zip`, `dist\mods-pack.zip`, `dist\custom-mods-pack.zip`, `dist\patch-pack.zip`, `dist\manifest.json`, `publish\PackPatcher.exe`

---

## 10. `manifest.json` 구조

```json
{
  "version": "1.1",
  "generatedAt": "2026-12-09T13:19:32Z",
  "minecraft": "1.21.1",
  "loader": { "type": "neoforge", "version": "21.1.268" },
  "archive": { "name": "pack.zip", "size": 921, "sha256": "…" },
  "layers": [
    { "id": "mods", "name": "mods-pack.zip", "size": 600000000, "sha256": "…", "fileCount": 154, "files": ["mods/a.jar", "…"] },
    { "id": "custom-mods", "name": "custom-mods-pack.zip", "size": 5700000, "sha256": "…", "fileCount": 2, "files": ["mods/raks_mobs-1.0.0.jar", "mods/raks-xaero-hide-1.2.0.jar"] },
    { "id": "patch", "name": "patch-pack.zip", "size": 42000000, "sha256": "…", "fileCount": 2378, "files": ["kubejs/…", "config/…", "…"] }
  ],
  "files": [ { "path": "mods/a.jar", "sha256": "…", "size": 12 } ],
  "preserve": ["options.txt", "saves/**", "config/*-client.toml", "…"],
  "deleteRoots": ["mods", "config", "kubejs", "resourcepacks", "shaderpacks"]
}
```

`minecraft`·`loader` 는 런처가 "어떤 게임/로더를 설치할지" 정하는 값입니다.
(`loader.type` 은 `neoforge` / `forge` / `fabric` / `vanilla`. 런처가 자동 설치하는 것은 지금 `neoforge` 와 `vanilla` 입니다.)

이 파일 하나로 패처가 "무엇을 받고, 무엇을 그대로 두고, 무엇을 지울지"를 판단합니다.
`pack.zip` 은 같은 내용이면 항상 바이트가 같게(정렬 + 고정 타임스탬프) 만들어집니다.

### 3단 레이어 (런처 2.1.0+)

`layers` 는 클라이언트 파일을 세 덩어리로 나눈 것입니다. 새 런처는 로컬 파일 해시와 비교해 **바뀐 파일이
있는 레이어만** 내려받습니다 (바뀐 게 없으면 아무 레이어도 받지 않음).

| 레이어 id | 자산 | 들어가는 것 |
|---|---|---|
| `mods` | `mods-pack.zip` | `pack/mods/` 의 외부 모드 (파일 이름이 `raks_`/`raks-` 로 시작하는 자체 제작 모드 제외) |
| `custom-mods` | `custom-mods-pack.zip` | 자체 제작 모드 — `mods/raks_*.jar` · `mods/raks-*.jar` (현재 `raks_mobs`, `raks-xaero-hide`) |
| `patch` | `patch-pack.zip` | 나머지 전부 (`kubejs/`, `config/`, `defaultconfigs/`, `resourcepacks/`, `shaderpacks/`, `options.txt` …) |

- `pack.zip`(전체 파일)과 `manifest.json` 의 `archive`·`files` 는 **구버전 런처와 서버 콘솔
  (`Create-Server` 의 `sync_pack`) 호환을 위해 그대로** 계속 만듭니다.
- `server-pack.zip`·`server-manifest.json` 은 예전과 똑같습니다(`kubejs/server_scripts/` 전용).
- 레이어 자산이 없는 릴리즈이거나 `layers` 가 없는 구버전 manifest면 새 런처도 예전처럼 `pack.zip` 을
  통째로 받아 패치합니다.
