# 몹 머리 위 체력바 — 방어력(감소%) 한 줄 추가 (2026-12-30)

형락님 지시: 사진 `1000030654` — **`"체력바 이런느낌"`** → **`"기존있는거에 방어구몇인지이런거만 추가"`**.

- 지금 RRPG 몹 머리 위 체력바는 **HealthBars 모드(Fuzs v21.1.1)** 가 그린다 (`RpgLevel_Client_v1.js` 의 자체 이름표는 `MOB_HEALTHBAR_ENABLED=false` 로 OFF · 2026-12-26).
- 2026-12-29 `1.5.73` C안(미니멀 클린 — 이름 · `25/25` · 붉은 캡슐 바)은 **그대로** 두고,
  바 바로 아래에 **[9×9 흉갑 아이콘] 방어력 (감소%)** 한 줄만 덧그린다.

## 구현 — `pack/kubejs/client_scripts/RpgLevel_Client_v1.js` · `onArmorHud`

`RenderGuiEvent$Post`(LOWEST)에서 `onHud`(기존 JS 이름표 · OFF) 옆에 함께 호출한다.
모드가 바를 그리는 **엔티티·좌표·배율을 바이트코드 실측 그대로 복제**해서 그 아래에만 글자를 그린다.

| 항목 | 값 (HealthBars 모드 = `pack/config/healthbars-client.toml`) |
|---|---|
| 앵커 | `엔티티 + EntityAttachment.NAME_TAG + (0, 0.5, 0)` · `getViewYRot(partialTick)` |
| 빌보드 | 카메라 회전 → `scale(0.025 × renderScale, −0.025 × renderScale, 0.025 × renderScale)` |
| renderScale | `render_scale(0.5) × (1 + clamp((dist² − r²/4) / (2r²), 0, 2))` · `r = player.entityInteractionRange()` |
| 체력바 로컬 좌표 | x 중심 0 · y = `lineHeight(-3) + 8 = 5` … `10` (스프라이트 182×5 · `health_bar_width 2` → 폭 92/137/182) |
| 방어력 줄 | 로컬 y = **12 … 21** (바 아래 2 간격 · 글자 9px) · 가운데 정렬 · 크림 화이트(`0xFFFFF9EC`) + 그림자 |
| 화면 px 배율 | `pxPerLocal = (guiH/2) × 0.025 × renderScale / (tanH × zr)` — 모드와 같은 월드 고정 크기 |

### 표시 조건 (모드와 동일)

- 살아있고 · 투명 아님 · **만피가 아님** (`[general] hide_at_full_health = true`)
- `16블록` 안 (`[level] max_render_distance = 16` · `isDiscrete()` 은신 개체는 8블록)
- `4블록(maxDist/4)` 안이면 즉시 표시 · 그 밖은 플레이어 눈 → 몹 눈 `ClipContext(VISUAL)` 시야선이 막히지 않아야 표시
- 제외 종류: `minecraft:armor_stand` · `minecraft:villager` · `raks_mobs:town_npc` · `raks_mobs:training_dummy` (`no_health_bar_mobs`) + 다른 플레이어(`minecraft:player` — RRPG 방어식은 플레이어 전용이라 `Attributes.ARMOR` 로 표시하지 않는다)
- GUI 화면(`mc.screen != null`) · `hideGui` 중에는 그리지 않는다 (GUI 레이어에 덧그리므로)

### 방어력 값 · 감소 %

- **방어력(2027-01-01 방어 개편)** = 몹·보스의 RRPG 방어력 **`Attributes.ARMOR_TOUGHNESS`** 실제 값
  (몹·보스는 RRPG 방어력을 이 속성에 저장하고 바닐라 `ARMOR` 는 0으로 막는다 — `RpgGearStats_Server`).
  - 일반 몹 = `RpgLevel_Server` 레벨 보정 `R.mobArmorAdd(L) = (L−1)×0.25` (`raks:rpg_mob_def`) → Lv.1 0 · Lv.10 2.25 · Lv.20 4.75 · Lv.30 7.25.
  - 보스 = 난이도별 RRPG 방어(공허의 꽃·균사체 군주·강철 기사·드래곤 8/12/18 · 카타클리즘 8~18) + 레이드 스케일 `+2/인`.
  - 클라 속성 동기화가 비어 값을 못 읽으면 레벨 보정값(`R.mobArmorAdd(L)`)으로 폴백한다(보스는 속성 값 그대로).
- **감소 %** = 플레이어와 같은 RRPG 방어 곡선 **`def/(def+50)` · 최대 75%** (`RpgGearStats.damageReduction`).
  예) `0 (0%)` · `1 (2%)` · `2.25 (4.3%)` · `4.75 (8.7%)` · `8 (14%)` · `12 (19%)` · `18 (26%)` · `45 (47%)`.
  실제 피해 경감도 `RpgGearStats_Server` 의 `LivingDamageEvent$Pre (LOWEST)` 비-플레이어 분기가 같은 `applyDefense(dmg, def)` 로 적용한다(RRPG 차원만 · 생활 월드 100% 격리).
- 표기: `fmtDef(v)` (10 이상 정수 · 1 이상 소수 1자리 · 1 미만 소수 2자리) + `fmtDefPct(v)` (10 이상 정수 · 미만 소수 1자리)
  예) `0 (0%)` · `0.1 (0.4%)` · `2.4 (9.4%)` · `4 (16%)` · `12 (48%)` · `20 (80%)` · `25 (80%)`(상한)

## 검증

- `audit_qa/run_all.py` **9/9 ALL PASS** (rhino parse 255 files 0 err · redecl 0 · scope 0 · lint fatal 0 · events/ids/channels 0 · load smoke client 140 · server 164)
- `/workspace/mobhpbar_armor_work/qa/run_qa.py` **57/57 ALL PASS** — 값/포맷 10종 · 보스 2종 · 레벨 보정 폴백 · 만피/죽음/투명/제외 5종 · 16블록·시야선·4블록 안·은신 8블록 · NAME_TAG 없음 · 보간 위치 · 피치 −10° · 거리 배율 · GUI 화면 · 기존 JS 이름표 OFF 확인
- 미리보기 `/workspace/downloads/mob_hpbar_armor_preview.png` (`/workspace/mobhpbar_armor_work/make_preview.py`)
- 클라이언트 스크립트 변경 → **플레이어 각자 게임(클라이언트)을 한 번 껐다 켜야** 적용된다 (서버 `/reload` 로는 클라 스크립트가 안 바뀜).
- `healthbars-client.toml` 의 `render_scale`(0.5) · `max_render_distance`(16) · `no_health_bar_mobs` 를 바꾸면 이 파일의 상수(`HB_MOD_RENDER_SCALE` · `HB_MOD_MAX_DIST` · `HB_EXCLUDED`)도 함께 맞춰야 한다.
