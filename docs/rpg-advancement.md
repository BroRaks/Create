# ⚔️ RRPG 4직업 · 전직 8종 (2026-12-24)

형락님 확정: **"직업 4가지로 하고 나중에 전직으로 한 직업에 2가지로 나눠지게하자"** ·
**"전직은 20렙에 1번째 보스 잡고나서 할수있게할꺼야"** · 이름 **1번 · 왕도 판타지**

## 기본 직업 4종 (도사 제거)

| 직업 | id | 전직 2종 |
|---|---|---|
| 전사 | `warrior` | **수호기사**(검방) · **광전사**(대검) |
| 도적 | `rogue` | **암살자**(단도) · **쌍검사**(쌍도) |
| 궁수 | `archer` | **레인저**(단궁) · **저격수**(장궁) |
| 법사 | `mage` | **원소술사**(지팡이 · 광역/딜) · **성직자**(마도서 · 힐/서포터) |

- `도사(shaman)`는 없어졌다. 직업 선택 UI·명령어·문구 모두 전사·도적·궁수·법사 4종만 보여 준다.
- 옛 직업 초기화권 창도 4직업 카드로 바뀌었다 (`Menu_Client_v1.js`).

## 전직 8종 (`global.RpgJob.ADVANCEMENTS` · `RpgJob_Shared_v1.js`)

| 전직 id | 이름 | 직업 | 자세(style) | 무기 | 트리 스킬 5종 |
|---|---|---|---|---|---|
| `guardian` | 수호기사 | warrior | `shield` | 검방 | 방패 돌진 · 수호 회전베기 · 방패 강타 · 철벽 포효 · 불굴의 성벽 |
| `berserker` | 광전사 | warrior | `greatsword` | 대검 | 파쇄 도약 · 거인 횡베기 · 대지 분쇄 · 광전사의 포효 · 용암 일섬 |
| `assassin` | 암살자 | rogue | `single` | 단도 | 암살 일격 · 그림자 잠행 · 맹독 찌르기 · 암막 은신 · 심연의 단죄 |
| `dualist` | 쌍검사 | rogue | `dual` | 쌍도 | 쌍인 교차 · 그림자 선풍 · 독날 난무 · 질풍 광기 · 심연의 쌍처형 |
| `ranger` | 레인저 | archer | `shortbow` | 단궁 | 속사 연발 · 부채꼴 난사 · 돌풍 화살비 · 회피 덤블링 · 바람의 환무 |
| `sniper` | 저격수 | archer | `longbow` | 장궁 | 관통 저격 · 폭풍 쌍시 · 유성 강하 · 속박 덩굴 · 성운 천공시 |
| `elementalist` | 원소술사 | mage | `staff` | 지팡이 | 대화염구 · 낙뢰 폭풍 · 빙하 파열 · 거대 유성 낙하 · 천벌의 뇌우 |
| `priest` | 성직자 | mage | `tome` | 마도서 | 회복진 · 결계 · 정화의 부적 · 신수 등불 · 선인의 천궁 |

### 해금 조건 (Lv.20 + 1번째 보스 처치)

- **RPG 레벨 Lv.20 이상** AND **1번째 보스(균사체 공포 기사왕) 처치 기록** 둘 다 있어야 전직을 고를 수 있다.
  - `RpgJob.ADV_UNLOCK_LEVEL = 20`
  - `RpgJob.ADV_UNLOCK_HINT = 'Lv.20 달성 + 1번째 보스 처치 후 전직 해금'` — 미달이면 능력치 탭 전직 줄과 전직 창에 이 문구가 그대로 보인다(현재 레벨·보스 처치 여부도 함께 표시).
- 처치 기록은 **PlayerPersisted 불리언** `raks_boss_cleared_spore_lord` (`RpgJob.BOSS_FLAG_SPORE_LORD`)에 저장한다.
- **RpgBossSpore 쪽 공용 브리지** (RpgBossSpore_Server_v1.js 는 이 작업에서 수정하지 않았다 — 아래 한 줄만 승리 처리에 넣으면 됨):
  ```js
  // finishVictory 등 승리 처리에서 각 승리자(winner)에게:
  global.RpgJob.srv.markBossCleared(winner)                 // 기본 = 1번째 보스 spore_lord
  // 또는 키 명시:
  global.RpgJob.srv.markBossCleared(winner, 'spore_lord')
  ```
  - 함께 열어 둔 다리: `RpgJob.srv.hasBossCleared(p, key)` · `RpgJob.srv.isAdvUnlocked(p)` · `RpgJob.srv.advancementOf(p)` · `RpgJob.srv.setAdvancement(p, advId)` · `RpgJob.srv.migrateJob(p)`.
  - 직접 저장도 가능: `p.persistentData.putBoolean(global.RpgJob.BOSS_FLAG_SPORE_LORD, true)`
- 해금 후에는 직업이 맞는 전직 2종을 자유롭게 오갈 수 있다(비용 없음). 서버가 해금 조건을 다시 검증하고, 거부 사유를 채팅으로 안내한다.
- 시험용 OP 명령어: `/RPG전직 <플레이어> <guardian|berserker|assassin|dualist|ranger|sniper|elementalist|priest|none>` (해금 조건 무시).
- 전직 저장 키: `persistentData.raks_advancement` (전직 id). 직업을 바꾸면 전직은 초기화된다.

### 전직이 자세·스킬에 반영되는 방식

- 전직을 고르면 `RpgWarriorStyle` · `RpgRogueStyle` · `RpgArcherStyle` · `RpgMageStyle` 의 `styleOfPlayer(p)` 가 주손 무기와 무관하게 **고른 전직의 자세**를 돌려준다 → 스킬 탭·HUD·스킬 발동이 모두 그 전직 트리로 고정된다.
- 전직을 아직 고르지 않았으면 기존처럼 주손 무기 자세를 따른다. 단, 법사는 **성직자 전직 전에는 기본 원소술사(지팡이)** 자세다(예전 마도서 단일 폭딜 트리는 없어짐).
- 클라이언트는 `rpg:state` 의 `adv` · `advUnlocked` · `bossCleared` 필드로 전직 상태를 받는다 (`RpgLevel_Server.stateOf` → `RpgLevel_Client` → `RpgLevel.cli.state()`).
- 성직자(마도서) 스킬 5종은 `instant: true` — 법사 캐스팅(키 선택 → 우클릭) 없이 **지정 단축키로 즉시 발동**한다. 원소술사 스킬은 기존처럼 키 선택 → 우클릭 캐스팅.
- 성직자 자세에서는 원소술사 스킬이, 원소술사 자세에서는 성직자 스킬이 차단된다(`resolveSkillForPlayer` → `blocked`).

### 능력치 탭 · 전직 창

- 능력치 탭 직업 줄 아래에 전직 줄이 추가됐다: 고른 전직(`전직: 수호기사 (검방 · 근접 · 탱커/보호)`) / `전직 가능` / `전직 잠김 — Lv.20 달성 + 1번째 보스 처치 후 전직 해금`. 누르면 **전직 8종 창**이 열린다.
- 전직 창: 4직업 열 × 2전직 카드(8장, 이름 · 무기 · 역할 · 설명). 현재 직업 카드만 클릭 가능, 두 번 누르면 확정(`rpg:advance` 요청). 잠김이면 상단 배너와 하단 안내에 해금 문구·현재 상태(`Lv.X / Lv.20 · 1번째 보스 처치 여부`)를 보여 준다.
- **전직 초기화권 (2026-12-24 형락님: "전직변경도 변경권있어야 가능해")**
  - **첫 전직**(`raks_advancement` 없음 → 선택)은 **무료**. 이미 다른 전직을 가진 상태에서 **변경**할 때는 **`전직 초기화권`(`kubejs:adv_change_ticket`) 1장이 필수**다.
  - `RpgJob_Server.setAdvancement`: 변경인데 변경권이 없으면 `전직 초기화권이 필요합니다.` 안내 후 거부 · 있으면 1장 차감(차감 전후 개수 재확인 · 저장 실패 시 환급). OP `/RPG전직` 강제 변경(`force`)은 변경권 없이 허용.
  - 클라 전직 창 배너: `전직 변경 — 다른 전직으로 바꾸려면 전직 초기화권 1장이 필요해요` + `전직 초기화권 N장 보유`(0장이면 빨강). 다른 전직 선택 시 보유 0장이면 `전직 초기화권이 필요합니다. (보유 0장 — 전직 초기화권 1장 필요)`, 있으면 `… 전직으로 변경 — 전직 초기화권 1장을 사용합니다 (보유 N장)`. 첫 전직이면 `첫 전직은 무료` 안내.
  - 보유 수는 `rpg:state.advTickets` 로 동기화(`RpgLevel_Server.stateOf`). 아이템 등록은 `RpgJob_Shared` · lang `ko_kr.json`/`en_us.json` 반영. 상점 판매가는 미정 — 상점에는 넣지 않았다.
- **전직 초기화 버튼 (2026-12-24 후속)** — 능력치 창 오른쪽 아래 초기화권 카드의 `[전직 초기화]` 버튼(보유 수량 표시 + 2단계 확인 모달) → `전직 초기화권(kubejs:adv_change_ticket)` 1장 소모 → 전직만 비운다(`act:'adv_reset'`). 기본 직업·레벨·스탯은 유지. 우클릭 사용 없음.
- 스킬 탭 트리 탭 이름도 전직 이름으로 통일: 암살자/쌍검사 · 수호기사/광전사 · 레인저/저격수 · 원소술사/성직자. 직업 띠 배지는 `전직: <이름>`.
- HUD 스킬바의 트리 이름도 `수호기사/광전사/암살자/쌍검사/레인저/저격수/원소술사/성직자`.

## 도사 제거 · 데이터 마이그레이션

- `raks_job == 'shaman'` 인 저장 데이터는 서버가 읽는 즉시 **`mage`(법사)로 자동 마이그레이션**한다 (`RpgJob_Server.migrateJobIfNeeded`).
  - `raks_job` → `'mage'` · `raks_job_migrated_from` = `'shaman'` · `raks_job_migrated_at` 기록 · `raks_advancement` 초기화
  - 스킬 쿨타임 초기화 · 법사 Lv.1 기본 무기(`mage_staff`) 1회 지급(법사 장비 지급 기록이 없을 때만) · `applyJob` 재적용 · 안내 문구 1회.
- 옛 도사 장비 6종(`shaman_talisman` · 투구 · 갑옷 · 바지 · 신발 · 장신구)은 **아이템 등록을 유지**하고 `RpgJob.gearOf` 가 **법사(mage) 장비**로 돌려준다(법사 보정 armor `[1,1,1,1]`). 이미 가진 아이템이 사라지지 않는다. 표시 이름은 `성직자 부적검 · 성직자 관 · 성직자 예복 · 성직자 바지 · 성직자 신발 · 성직자 성물`.
- 옛 도사 커스텀 무기 19종(`RpgCustomWeapons_Shared_v1`: `job: 'mage'`)과 `shaman_talisman` 은 모두 **법사 전용**으로 통합됐다(`RpgWeapon` 법사 목록 40종). 툴팁은 `법사 전용`으로 표시된다.
  - 부적검·부적·방울·염주·주술봉·신장대 16종 → 성직자(마도서) 계열 자세 (`RpgMageStyle.isTome` — `TOME_IDS`/`TOME_KINDS`)
  - 부채 4종(`reed_fan` · `pungnyeong_fan` · `byeokryeok_fan` · `seonnyeo_fan`) → 원소술사(지팡이) 계열 자세
- 스킬 id 5종(`heal_field` · `barrier` · `pure_talisman` · `spirit_totem` · `immortal_palace`)은 FX · 서버 실행 코드와의 연결을 위해 그대로 유지하고 직업만 `mage` · `style: 'tome'` 으로 옮겼다. 옛 마도서 스킬 id(`fireball_tome` 등) 5종은 없어졌다.
- `RpgShamanStyle_Shared_v1.js` 파일은 삭제했다. 옛 단축키 저장(`raks_skill_keys.json`)의 마도서 트리는 옛 `_tome` id 를 성직자 스킬 id 로 자동 변환해 살린다(`SkillTab_Client.MAGE_TOME_LEGACY`).
- `Codex*` (도감 리뉴얼)·`RpgBossSpore*`/`BossDungeon*`·`mods-src/raks_mobs`·`pack/mods`·`RpgCombatMotion*` 는 병렬 작업 보호로 **수정하지 않았다**. `Codex_Shared`/`Codex_Client` 안에는 아직 자체 도사 항목이 남아 있다(도감 작업에서 정리 필요).

## 파일

| 파일 | 변경 |
|---|---|
| `startup_scripts/RpgJob_Shared_v1.js` | 직업 4종 · 전직 8종 정의/조회 · 해금 조건/보스 플래그 상수/`srv` · 옛 도사 장비 등록 유지 + `gearOf` 법사 매핑 · 초기화권 아이템 |
| `startup_scripts/RpgSkill_Shared_v1.js` | 4직업 × 2전직 = 8트리 40스킬 · `TOME_SKILLS` = 성직자 5종(instant) · `FAN_SKILLS` 제거 · `forJob`/`allSkills` 40 |
| `startup_scripts/RpgMageStyle_Shared_v1.js` | 성직자(마도서) 자세 · 전직 override · 옛 도사 16종=tome/부채 4종=staff 판별 · `PRIEST_IDS` · `ADV_LABELS` |
| `startup_scripts/RpgWarriorStyle_Shared_v1.js` 등 3종 | 전직 override(`advStyleOf`) · `ADV_LABELS`(수호기사/광전사 · 암살자/쌍검사 · 레인저/저격수) |
| `startup_scripts/RpgCustomWeapons_Shared_v1.js` | 옛 도사 커스텀 무기 19종 `job: 'mage'` · 툴팁 `법사 전용` |
| `startup_scripts/RpgWeapon_Shared_v1.js` | 법사 무기 40종 · 옛 도사 무기 20종 법사 목록 · `jobOfItem('shaman')` → `mage` |
| `startup_scripts/SkillTab_Shared_v1.js` | 트리 라벨 전직 이름 · 도사 트리 분기 제거 |
| `server_scripts/RpgJob_Server_v1.js` | 도사→법사 마이그레이션 · 전직 선택 `act:'advance'` · 해금 검증 · `srv` 브리지 · `/RPG전직` · 도사 오라/도사 보정 제거 |
| `server_scripts/RpgSkill_Server_v1.js` | 성직자 즉시 발동(`instant`) · 전직 자세별 스킬 차단 · 도사 해석 제거 |
| `server_scripts/RpgLevel_Server_v1.js` · `client_scripts/RpgLevel_Client_v1.js` | `rpg:state` 에 `adv` · `advUnlocked` · `bossCleared` 추가 · `shaman`→`mage` 정규화 |
| `server_scripts/RpgCombatHud_Server_v1.js` · `client_scripts/RpgHud_Client_v1.js` · `client_scripts/SkillTab_Client_v1.js` | 전직 이름 라벨 · 도사 트리 제거 · 마도서→성직자 트리 · 옛 마도서 단축키 이관 |
| `client_scripts/Menu_Client_v1.js` | 직업 카드 4종 · 능력치 탭 전직 줄 · 전직 8종 창(`advance`) |
| `server_scripts/RpgSkillTier_Server_v1.js` · `RpgSkillFx_Server_v1.js` · `RpgDamageNum_Server_v1.js` · `RpgWeaponFx_Server_v1.js` · `RpgMageCast_Server_v1.js` | `shaman`→`mage` 정규화(옛 데이터 호환) |
| `startup_scripts/RpgShamanStyle_Shared_v1.js` | **삭제** |

## QA

- `KJ_PACK=work/<작업>/pack/kubejs python3 audit_qa/run_all.py` → **9/9 ALL PASS**
- `rpgskill_qa` — 653 검사 ALL PASS (전직 8종 정의 · 해금 조건 Lv.19/보스 미처치 거부 · Lv.20+보스 처치 선택 · 자세 고정 · 도사→법사 마이그레이션 · 성직자 즉시 발동/자세 차단 포함)
- `skill_all50_qa` → **8전직 트리 40스킬** 전수 발동 ALL PASS (315 검사)
- `mage_cast_qa` — 서버 699 · 클라 97 · hudPrimed 24 · skilltabHint 3 ALL PASS
- `skilltab_qa` · `rpghud_qa` · `rpg_gear_stats_qa` · `fast_bow_qa` 갱신 후 ALL PASS
