# 모험가 마을 자체 NPC 6인방 (`raks_mobs:town_npc`)

외해 안전구역 섬 — **모험가 마을**(`kubejs:rrpg` · 중심 `-1000, 540` · 표면 y=64 · 발 y=65) 광장·건물 앞에
자체 NPC 6명이 서 있다. 자체 모드 `raks_mobs` 의 **하나의 엔티티**(`raks_mobs:town_npc`)에 `Role` 데이터를 실어
6종을 구분한다. (2026-12-24)

## 6인방 — 위치 · 외형 · 우클릭

| # | 역할 | 이름 | 마을 상대(dx, dz) | 월드 좌표 (x, 65, z) | yaw | 외형 (GeckoLib 3D · 256×256 텍스처 + glowmask) | 우클릭 → 열리는 UI |
|---|------|------|--------------------|----------------------|-----|-----------------------------------------------|--------------------|
| 1 | `weapon` | 무기상인 | +10.5, −15.5 | −989.5, 65, 524.5 | 34.1 | 올리브 튜닉 · 가죽 조끼 · 등에 대검(강철 검신·금 코등이) · 허리 단검 | **RRPG 전용 상점** (`RpgShop_Client` · 직업 무기 5종 · 2026-12-25 바닐라 4종 삭제) |
| 2 | `armor` | 갑옷상인 | +10.5, +16.5 | −989.5, 65, 556.5 | 147.5 | 강철 판금 · 철 투구(바이저·금 볏) · 왼팔 방패 · 남청 망토 | **RRPG 전용 상점** (`RpgShop_Client` · 직업 방어구 32종) |
| 3 | `general` | 잡화상인 | −10.5, +16.5 | −1010.5, 65, 556.5 | −147.5 | 밀짚모자 · 초록·금빛 배낭 · 허리 포션병(빨강·파랑) | **RRPG 전용 상점** (`RpgShop_Client` · **포션 8종 + 초기화권 4종**) |
| 4 | `smith` | 대장장이 | −10.5, −15.5 | −1010.5, 65, 524.5 | −34.1 | 가죽 앞치마 · 붉은 머리띠 · 수염 · 오른손 큰 망치 | 베이지&올리브 대화 카드 — `[강화]` · `[각인]` |
| 5 | `appraise` | 감정사 | +4.5, −11.5 | −995.5, 65, 528.5 | −21.4 | 보라 로브(금장) · 두건 · 금장 안경 · 돋보기 · 감정 대장 | 감정 창 (`Appraise_Server_v2` · 감정사 NPC 세션) |
| 6 | `advance` | 전직관 | −4.5, −11.5 | −1004.5, 65, 528.5 | 21.4 | 크림·금장 로브 · 금관(푸른 보석) · 푸른 수정 지팡이 · 로열블루 망토 | 전직 창 (`Menu_Client` advance · Lv.20 + 1번째 보스 처치 해금) |

- yaw 는 모두 광장 중심(0, 0)을 바라보는 각도(도). 플레이어가 다가가면 `LookAtPlayerGoal` 로 시선이 따라온다.
- **무적·고정** — `Invulnerable` · 넉백 면역 · 밀치기 불가 · 이동 속도 0 · 원거리 소멸 없음 · 무음 · XP 0.
- **이름표 1개** — `CustomName("무기상인" 등)` 하나만 표시 (`NameTagHider` 예외, 바닐라 중복 이름표 없음).
- 몬스터(`Monster`)가 아니라 `PathfinderMob` 이라 RRPG 자연 스폰 차단·안전지대 정리·몹 레벨·HUD 이름표 대상이 아니다
  (`raks_mobs:*` 는 `RRPG_MobSpawner` · `RpgModSpawnBlock` 화이트리스트를 자동 통과).

## 자동 배치 · 정리

`server_scripts/TownNpc_Server_v1.js`

- 5초마다(플레이어가 `kubejs:rrpg` 에 있을 때) · 서버 부팅 10초 뒤 1회 · RRPG 접속 시 1회
  — 마을의 `raks_mobs:town_npc` 를 전수 조사해 **역할별 1명**을 보장한다.
  - 없는 역할 → 정해진 자리에 `summon` (태그 `town_npc`, `town_npc_<role>` · `Role` · 한글 이름표 · 무적 NBT).
  - 같은 역할이 2명 이상 → 제자리에 가장 가까운 1명만 남기고 `discard()`.
  - 역할을 알 수 없는 `town_npc` → 정리.
- 시작 섬 생성 완료 표식(`rrpg_built_v10`) 전에는 소환하지 않는다.
- OP 명령어 (권한 2):
  - `/RRPG마을NPC` 또는 `/RRPG마을NPC 목록` — 6명별 좌표·UUID·없음 여부
  - `/RRPG마을NPC 재생성` — 마을의 town_npc 전부 지우고 6명 새로 소환
  - `/RRPG마을NPC 정리` — 중복·불량 정리 후 6명 보장

## 우클릭 연결

| 대상 | 처리 |
|------|------|
| `weapon` / `armor` / `general` | **2026-12-24: RRPG 전용 상점으로 전환** — `global.RpgShop.srv.openShop(player, key)` → 서버가 `rpgshop:open { shop, balance, msg }` 를 보내고 클라 `RpgShop_Client_v1.js` 가 베이지&올리브 상점 창을 연다. 생활 상점(`Shop_*`)은 이 NPC 들과 더 이상 연결되지 않는다. 자세한 내용은 [`docs/rpg-shop.md`](rpg-shop.md). |
| `smith` | 서버가 `townnpc:smith_ui` 전송 → 클라 `TownNpc_Client_v1.js` 가 베이지&올리브 대화 카드(설계 380×214 · 화면에 맞춰 스케일)를 연다. `[강화]` → `townnpc:smith_action {act:'forge'}` → `ForgeCore.openForgeNormal` · `[각인]` → `{act:'engrave'}` → `ForgeCore.openEngraveNpc` (대장장이 10.5블록 안 · RRPG 차원에서만). |
| `appraise` | `ForgeCore.openAppraiseNpc(player)` → `Appraise_Server_v2` 세션 `mode:'npc'` (감정사 주변 12블록 · 같은 차원에서만 유효, 일반 유료 감정). |
| `advance` | `menu:open { kind:'advance' }` → `Menu_Client` 가 전직 창을 바로 연다. |

우클릭 이벤트는 `ItemEvents.entityInteracted`(NeoForge `PlayerInteractEvent.EntityInteract`) — 대상이
`raks_mobs:town_npc` 일 때만 `event.cancel()` 하며, 같은 플레이어의 250ms 연타는 한 번만 처리한다.

## 참고 — 생활 상점 v27 카탈로그 (2026-12-24 · NPC 연결은 `RpgShop` 로 전환됨)

`Shop_Server_v12.js` — `CATALOG_VERSION = 27`. 기존 월드(`ver < 27`)는 없는 품목을 자동 보충하며,
관리자가 고친 기존 가격은 덮지 않는다. **임시 가격**이라 숫자만 바꾸면 된다.

### 포션 8종 (RRPG 물약 · `RpgPotion_Shared_v1.js` · 카테고리 `potion`)

| 아이템 ID | 이름 | 매입가 | 구매가 | 등급 |
|-----------|------|-------:|-------:|------|
| `kubejs:potion_hp_minor` | 하급 체력 물약 | 40 | 120 | common |
| `kubejs:potion_hp_mid` | 중급 체력 물약 | 110 | 320 | uncommon |
| `kubejs:potion_hp_major` | 상급 체력 물약 | 280 | 800 | rare |
| `kubejs:potion_mp_minor` | 하급 마나 물약 | 40 | 120 | common |
| `kubejs:potion_mp_mid` | 중급 마나 물약 | 110 | 320 | uncommon |
| `kubejs:potion_mp_major` | 상급 마나 물약 | 280 | 800 | rare |
| `kubejs:potion_tonic_power` | 전투의 비약 | 200 | 650 | rare |
| `kubejs:potion_tonic_guard` | 수호의 비약 | 200 | 650 | rare |

### 초기화권 4종 (구매 전용 · 매입가 0 — 사서 되팔기 불가 · 카테고리 `etc`)

| 아이템 ID | 이름 | 구매가 | 등급 |
|-----------|------|-------:|------|
| `kubejs:job_reset_ticket` | 직업 초기화권 | 120,000 | rare |
| `kubejs:stat_reset_ticket` | 스탯 초기화권 | 50,000 | uncommon |
| `kubejs:skill_reset_ticket` | 스킬 초기화권 | 50,000 | uncommon |
| `kubejs:adv_change_ticket` | 전직 초기화권 | 80,000 | rare |

> 가격 변경: `Shop_Server_v12.js` 의 `RESET_TICKET_PRICES`(초기화권 4종) 와 `CATALOG_TABLE` 의 포션 8줄만 고친다.

## 파일

| 경로 | 내용 |
|------|------|
| `mods-src/raks_mobs/.../entity/TownNpc.java` | `PathfinderMob` + `GeoEntity` · `Role` 동기화 데이터 · 무적·고정·`mobInteract` 반환 |
| `mods-src/raks_mobs/.../client/TownNpcModel.java` | 역할별 `town_npc_<role>.geo.json` / 텍스처 / 애니메이션 |
| `mods-src/raks_mobs/.../client/NameTagHider.java` | `TownNpc` 는 단일 이름표 허용 |
| `mods-src/raks_mobs/tools/generate_town_npc.py` | 6종 모델·텍스처·glowmask·미리보기 생성기 |
| `pack/kubejs/startup_scripts/TownNpc_Shared_v1.js` | `global.TownNpcCore` — 좌표·역할·채널·초기화권 ID (startup 변경 → 게임 재시작 필요) |
| `pack/kubejs/server_scripts/TownNpc_Server_v1.js` | 자동 배치·정리 · 우클릭 연결 · smith_action · OP 명령어 |
| `pack/kubejs/client_scripts/TownNpc_Client_v1.js` | 대장장이 대화 카드 (베이지 & 올리브) |
| `pack/kubejs/startup_scripts/RpgShop_Shared_v1.js` | `global.RpgShop` — RRPG 전용 상점 3종 카탈로그·가격표·필터·채널 |
| `pack/kubejs/server_scripts/RpgShop_Server_v1.js` | `RpgShop.srv` — 상점 열기·구매 검증·지갑·인벤·우편 초과분 |
| `pack/kubejs/client_scripts/RpgShop_Client_v1.js` | RRPG 전용 상점 창 UI (2026-12-25 v2 · 생활 상점 스타일 584×340 + 생활 독 · 툴팁 z=400/401) |
| `pack/kubejs/server_scripts/Shop_Server_v12.js` | 생활 상점 v27 (초기화권 4종·포션 8종 · `openNpcShop` — NPC 연결은 해제됨) |
| `pack/kubejs/client_scripts/Shop_Client_v21.js` | 생활 상점 클라이언트 (변경 없음) |
| `pack/kubejs/client_scripts/Menu_Client_v1.js` | `menu:open { kind:'advance' }` 전직 창 직행 |
| `pack/kubejs/server_scripts/Engrave_Server_v2.js` · `Appraise_Server_v2.js` | `openEngraveNpc` · `openAppraiseNpc`(감정사 NPC 세션) |

## QA

- `KJS_REPO=work/Create_rpgshop_fix python3 town_npc_qa/run_qa.py` — 모드/jar 자산 · KubeJS 정적 · QuickJS 서버 통합 · 클라 카드 · 상점 v27 런타임 (689 checks · ALL PASS)
- `KJS_REPO=work/Create_rpgshop_fix python3 rpgshop_qa/run_qa.py` — RRPG 전용 상점 3종 (409 checks · ALL PASS) · 미리보기 `downloads/RRPG_전용상점_툴팁수정_생활스타일_미리보기.png`
- 기존: `boss_spore_qa` 1,713/1,713 · `combat_motion_qa` 12/12 · `audit_qa` 9/9 · `rrpg_bearboar_qa` ALL PASS
- 미리보기: `downloads/모험가마을_자체NPC_6인방_미리보기.png`
