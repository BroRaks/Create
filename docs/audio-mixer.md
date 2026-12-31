# 🔊 사운드 설정 — RAKS 사운드 믹서 (2026-12-30 · main only · 릴리즈 없음)

형락님: 개선 10종 중 **18번 (사운드 개별 볼륨 설정)**.
우리 서버·클라이언트 스크립트가 실제로 내는 소리만 **카테고리별 볼륨 0~100% + 음소거**로 조절한다.
**합성음은 쓰지 않는다** — 미리듣기도 전부 기존 바닐라 소리와 기존 녹음(`kubejs:fishing.reel_in`) 원본이다.

## 파일

| 파일 | 역할 |
|---|---|
| `pack/kubejs/startup_scripts/RaksAudio_Shared_v1.js` | `global.RaksAudio` 그릇 — 카테고리 정의 · 기본값 · `sanitize` · `eff`(배율) · `toWire`/`fromWire` |
| `pack/kubejs/client_scripts/RaksAudio_Client_v1.js` | 믹서 화면(JavaAdapter Screen) · 저장/복원(`raks_audio_prefs.json`) · `playUi`/`playByName`(배율 재생) · 미리듣기 · 채널 전송 |
| `pack/kubejs/server_scripts/RaksAudio_Server_v1.js` | 채널 `raks_audio:prefs` 수신 · 플레이어별 설정(persistentData 복원) · `scale`/`volume`/`playNotify`/`playAt`/`playAtId` |
| `pack/kubejs/assets/kubejs/textures/gui/audio_mixer/*.png` | 36장 + `CREDITS.txt` — 모노 다크 글래스 유리판·슬라이더·아이콘(Phosphor MIT) · 8-bit RGBA |
| `docs/audio-mixer.md` | 이 문서 |
| 발생기(저장소 밖) | `audio_mix_work/gen/gen_audio_textures.py` · `audio_mix_qa/run_qa.py` · `audio_mix_qa/make_preview.py` |

- **`startup_scripts` 신규 → 게임 완전 재시작 필요** (클라이언트·서버 둘 다. F3+T·`/reload` 만으로는 부족).
- `PATCH_NOTES.txt` · `.github` · `Chat_*` · `RRPG_*` · `RpgSkill*` · `RpgArmor*` 무수정. 새 루트 명령어 없음.

## 카테고리 — 실제 호출처만 연결

| id | 화면 라벨 | 무엇에 곱하나 (실제 수정한 호출처) | 기본 음량 기준 |
|---|---|---|---|
| `master` | 전체 | 모든 카테고리에 함께 곱함 (자체 소리는 없음 · 미리듣기 없음) | ×1 |
| `ui` | UI / 메뉴 | 클라 20개 스크립트의 UI 클릭·열기 소리 | `forUI(ev, pitch)` 원래 값 **0.25** |
| `notify` | 알림 / 시스템 | `Profile_Server_v18.js` 칭호 해금음(0.6) · `ItemCleanup_Server_v1.js` 바닥 청소 카운트다운(1.0) · **`Party_Client_v2.js`·`VoiceGroup_Client_v1.js` 파티/그룹 보이스 알림음 `kubejs:party.*` 6종(0.5 · 2027-01-01 19번)** | 원래 값 |
| `fishing` | 낚시 | `Fishing_Server_v1.js` 입질·포획·전설/신화 알림(±) · `Fishing_Client_v1.js` 미니게임 시작(0.25)·릴 감기 녹음(0.24~0.30) | 원래 값 |
| `boss` | 보스 / 전투 | `RpgBossSpore_Server_v1.js`·`RpgBossVoid_Server_v1.js` 보스 경고/공격 연출 · `RpgMageCast_Server_v1.js`·`RpgFastBow_Server_v1.js`·`RpgPotion_Server_v1.js` 전투 스킬 소리 | 원래 값 |
| `life` | 생활 / 제작 | `Life_Server_v6.js` 생활 레벨업·농사 소리 · `Forge_Server_v9.js` 강화 연출(모루·레벨업·폭발…) | 원래 값 |

- **`ui` 클라 20개 파일**: Pause · Menu · Forge · Ranking · Attendance · Mail · Trade · Exchange · Appraise · Engrave · Codex · SkillTab · ItemRename · Party · RpgShop · BossDungeon · RpgBossVoidEntryUI · VoiceGroup · Fishing(UI 클릭) · MainMenu.
  (`Chunk_Client_v1.js` 의 `notify` 는 1.21.1 에 없는 `SimpleSoundInstance.create` 를 불러 원래부터 무음이라 건드리지 않았다.)
  각 파일의 `playSfx` / `sound` / `playClick` / `playUiClick` 첫 줄에 한 줄 훅을 넣었다:
  ```js
  try { var ra = ... global.RaksAudio; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi(name, pitch) } catch (eRa) {}
  ```
  `playUi` = `SimpleSoundInstance.forUI(ev, pitch, 0.25 × 배율)` — **100% 일 때는 원래 음량(0.25)·피치 그대로**. 0%(음소거)면 재생하지 않고 `true`(처리됨)를 돌려줘 원래 코드가 울리지 않게 한다. 이름을 못 찾으면 `false` → 원래 경로 폴백.
- **`Chat_*` · `RRPG_*` · `RpgSkill*` · `RpgArmor*` 는 보호 파일이라 건드리지 않았다.**
  - 채팅 알림음: `Chat_Client_v1.js`·`Chat_Server_v1.js` 코드 스캔 결과 실제 소리 호출이 없다(그래서 「채팅/알림」 카테고리는 만들지 않고 실제 서버 알림음 2곳을 「알림 / 시스템」으로 묶었다).
  - 스킬 소리 중 `RpgSkill_Server_v1.js`·`RpgSkillFx_Server_v1.js`·`RpgSkillTierFx_Server_v1.js`(보호)가 내는 소리는 어느 슬라이더에도 곱해지지 않는다.
  - 파티/그룹 보이스 알림음(19번 · 2027-01-01): `Party_Client_v2.js`·`VoiceGroup_Client_v1.js` 가 `RaksAudio.cli.playByName('kubejs:party.<키>', 1.0, 'notify', 0.5)` 로 재생한다 — **「알림 / 시스템」** 슬라이더(전체 × 알림)를 그대로 따르고, 0%·음소거면 재생하지 않는다. 음원은 Kenney Interface Sounds(CC0) 6종(`assets/kubejs/sounds/party/`). 자세한 표는 `docs/party.md` 「🔔 알림음」.
  - `RpgLevel_Server_v1.js`·`RpgJob_Server_v1.js` 의 레벨업 `playNotifySound(SE.X, 1.0, 1.0)` 은 인자 3개(1.21.1 시그니처는 4개)라 원래부터 조용한 호출이어서 손대지 않았다.

## 화면 — 「사운드 설정」

- **진입**: ESC 메뉴 하단 원형 퀵 **7개 중 3번째 `사운드`**(스피커 아이콘) → `global.RaksAudio.cli.open(ESC 메뉴 화면)`.
  닫으면(X · `닫기` · ESC) 부모인 **ESC 메뉴로 돌아온다**. 퀵이 없거나 실패하면 안내만.
- 모노 다크 글래스 · 논리 1600×900(`k = min(sw/1600, sh/900)` 통째로 확대·가운데 정렬, Pause 와 같은 좌표계).
- 유리 패널(1080×696) 안에 카테고리 6줄(1000×70 · 간격 78):
  아이콘 · 라벨 · 설명 · **슬라이더(320px, 클릭 점프·드래그)** · **값(`100%` 또는 음소거 시 빨간 `음소거`)** · **[음소거]**(켜면 빨간 음소거됨) · **미리듣기 ▶**(전체 줄 제외).
- 상단: 브랜드 칩(`RAKS CREATE | 사운드`) · 제목 `사운드 설정` · `자동 저장` 칩 · 우상단 X.
- 하단: `[초기화]`(전부 100% · 음소거 해제) · `[닫기]` · 좌하단 `[ESC] 닫기 · 슬라이더 드래그/클릭 · 마우스 올린 줄에서 ← → ±5%`.
- 조작: 트랙 클릭 = 그 위치 %, 드래그 = 따라옴(0·100 밖은 clamp, 음소거 중 슬라이더를 만지면 음소거 자동 해제), `음소거` 토글, `▶` 미리듣기(현재 배율로 들림 · 0%면 안내), `←`/`→` ±5%, `초기화`, `X`/`닫기`/`ESC` 닫기.
- 변경은 **120ms 디바운스 자동 저장** + 슬라이더 릴리스 때 즉시 저장·서버 전송.

### 미리듣기 — 실제 원본 소리만

| 카테고리 | 소리 | 기준 볼륨 |
|---|---|---|
| UI / 메뉴 | `UI_BUTTON_CLICK` | 0.6 |
| 알림 / 시스템 | `UI_TOAST_CHALLENGE_COMPLETE` | 0.55 |
| 낚시 | `kubejs:fishing.reel_in` (기존 CC0 릴 감기 녹음) | 0.8 |
| 보스 / 전투 | `WARDEN_ROAR` (`entity.warden.roar` — RpgBossSpore 가 쓰는 소리) | 0.4 |
| 생활 / 제작 | `PLAYER_LEVELUP` | 0.5 |

## 저장 — `raks_audio_prefs.json`

```json
{
  "version": 1,
  "vol": { "master": 100, "ui": 70, "notify": 100, "fishing": 40, "boss": 100, "life": 100 },
  "muted": { "master": false, "ui": false, "notify": false, "fishing": false, "boss": true, "life": false },
  "updatedAt": 1798600000000
}
```

- **본 저장: 게임 폴더 루트 `raks_audio_prefs.json`** (런처 패치가 `kubejs/` 를 지워도 유지 — `esc_menu_prefs.json` 과 같은 이유).
- 사본: `kubejs/config/raks_audio_prefs.json`. 읽을 때 루트 → 사본 순.
- `org.apache.commons.io.FileUtils` 로 읽고 쓴다(KubeJS 가 `java.io/java.nio` 를 막음).
- 파일에 없는 키 = 기본값 100% · 음소거 아님. 범위 밖 값은 0~100 clamp · 깨진 JSON 이면 전부 기본값.
- **배율**: `eff = 0`(마스터 또는 그 카테고리 음소거) 아니면 `(master/100) × (카테고리/100)`. 0.25 기준 UI 는 `0.25 × eff`.

## 서버 동기화 — 채널 `raks_audio:prefs`

- 클라 → 서버 flat 숫자 payload (`v:1`, `vm/vu/vn/vf/vb/vl` 볼륨, `mm/mu/mn/mf/mb/ml` 음소거 0/1).
  발신: 접속 직후(`ClientEvents.loggedIn` + tick 대기), 값이 바뀔 때(디바운스 저장 시점·슬라이더 릴리스·초기화).
- 서버: UUID 별 메모리 + `player.persistentData` 문자열(`raks_audio_prefs`)에 보관 → 서버 재시작 뒤에도 복원. 받기 전·깨진 값 = 100%(1.0).
- 서버 소리 배율 (`global.RaksAudio.srv`):
  - `scale(p, cat)` = eff · `volume(p, cat, base)` = base × eff.
  - **`playNotify(p, ev, src, base, pitch, cat)`** (원래 `p.playNotifySound` 자리): eff 0 이면 재생 안 함, 아니면 `playNotifySound(ev, src, base×eff, pitch)`.
  - **`playAt(level, x, y, z, ev, src, base, pitch, cat)`** (원래 `level.playSound(null, x,y,z, …)` 월드 브로드캐스트 자리):
    받던 사람 집합(같은 차원 · 반경 `max(16, base×16)`블록 = 바닐라와 같은 `16×volume`)은 그대로 두고,
    각자 배율을 곱한 `ClientboundSoundPacket`(`Holder.direct(ev)` · 원래 위치·소스·피치 유지 — 거리 감쇠 그대로)을 보낸다.
    음소거인 사람은 건너뛴다. 패킷 클래스를 못 쓰면 `playNotifySound`, 그것도 안 되면 호출처가 원래 `level.playSound` 로 폴백.
  - **`playAtId(server, soundId, base, pitch, x, y, z, dim, radius, cat, src)`**: `RpgBossVoid` 의 `/playsound … @a[...,distance=80]` 명령을 대체(같은 차원·반경만, id 로 SoundEvent 생성).
  - 서버 소리 연결 10개 파일: 위 카테고리 표의 파일들. 전부 `ra.srv.playAt/playNotify/scale` 한 줄씩만 끼워 넣었다.

## 블렌드 가드 (Pause_Client_v1.js 와 같은 패턴)

- `render()` 전체를 `blendBegin()`(`enableBlend` · `defaultBlendFunc` · `setShaderColor(1,1,1,1)`) → `finally blendEnd(prev)`(이전 셰이더 색 복원 + 바닐라 GUI 기본)로 감싼다 — fill·fillGradient·drawString·blit 모두 가드 안.
- 모든 `blit` 은 `txBlitUV` 한 곳에서만 호출하고 그 안에서도 `try/finally` 로 상태를 되돌린다.
- `audio_mixer/*.png` 36장 전부 8-bit RGBA(straight alpha) · `TEX_PX` 는 PNG 실제 픽셀과 1:1.
- 배경: `renderBackground(g,mx,my,pt){}` 비우고 `render()` 첫머리에서 `super$renderBackground` 1회 + 반투명 비네트. 실패 시 반투명 어둠(`0x99080C12`) 폴백.

## 검증 (2026-12-30)

- `audit_qa/run_all.py` **9/9 ALL PASS** (클라 147 · 서버 170 파일 로드 스모크, console.error 0).
- `audio_mix_qa/run_qa.py` QuickJS **162 PASS · 0 FAIL** —
  정적(보호 파일 무수정 · 클라 20/서버 10 훅 · 텍스처 36 RGBA) · 공통(배율·음소거·clamp·sanitize·wire 왕복) ·
  클라(저장/복원 · 디바운스·전송 · UI 소리 0.25×배율 · 음소거/0% 무음 · 미리듣기 5종 · 슬라이더 클릭/드래그/clamp ·
  음소거 토글 · ▶ · ←→ · 초기화 · X/닫기/ESC · 해상도 4종 블렌드 가드 위반 0) ·
  서버(수신·저장·복원 · 사람별 배율 패킷 · 음소거 제외 · 범위/차원 필터 · 패킷 불가 폴백) ·
  통합(ESC 메뉴 퀵 7개 → 「사운드」 클릭 → 믹서 → ESC → ESC 메뉴 복귀).
- 미리보기 `/workspace/downloads/raks_audio_mixer_preview.png` (1920×1080 · 실제 스크립트 draw op 재합성).
