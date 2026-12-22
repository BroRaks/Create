# 🧪 RRPG 전투용 체력·마나 물약 — 추가 7 (2026-12-22)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 형락님 요청 **"7번도 추가하고" · "js파일 나눠서 잘만들어"**

RRPG 전투 중 **우클릭으로 즉시 회복**하는 짧은 쿨타임 물약 8종.
체력 3종 · 마나 3종 · 전투 비약 2종. 16×16 픽셀아트 아이콘 · 모델 · 한국어 툴팁 포함.

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/RpgPotion_Shared_v1.js` | 8종 표(효과·수치·쿨타임) · 툴팁 · **아이템 등록** (최대 16개 겹침) |
| `kubejs/server_scripts/RpgPotion_Server_v1.js` | 우클릭 사용 · 즉시 회복 · 쿨타임 · 비약 60초 효과 · 소리/파티클 |
| `kubejs/assets/kubejs/textures/item/potion_*.png` | 16×16 픽셀아트 아이콘 8종 |
| `kubejs/assets/kubejs/models/item/potion_*.json` | `item/generated` 모델 8종 |
| `kubejs/assets/kubejs/lang/{ko_kr,en_us}.json` | `item.kubejs.potion_*` 이름 8종씩 추가 |
| `docs/rpg-potion.md` | 이 문서 |

`RpgJob_*` · `RpgSkill_*` · `RpgLevel_*` 는 고치지 않는다.

## 물약 8종

| 아이디 (`kubejs:`) | 이름 | 효과 | 쿨타임 | 등급 |
|---|---|---|---|---|
| `potion_hp_minor` | 하급 체력 물약 | 체력 +8 즉시 회복 | 12초 | 일반 |
| `potion_hp_mid` | 중급 체력 물약 | 체력 +16 즉시 회복 | 15초 | 고급 |
| `potion_hp_major` | 상급 체력 물약 | 체력 +28 즉시 회복 | 20초 | 희귀 |
| `potion_mp_minor` | 하급 마나 물약 | 마나 +25 즉시 회복 | 12초 | 일반 |
| `potion_mp_mid` | 중급 마나 물약 | 마나 +45 즉시 회복 | 15초 | 고급 |
| `potion_mp_major` | 상급 마나 물약 | 마나 +80 즉시 회복 | 20초 | 희귀 |
| `potion_tonic_power` | 전투의 비약 | 60초간 공격력 +3 | 25초 | 희귀 |
| `potion_tonic_guard` | 수호의 비약 | 60초간 방어력 +4 | 25초 | 희귀 |

- **쿨타임은 종류끼리 공유**한다: 체력 물약 3종이 `raks_potion_cd_heal` 하나, 마나 3종이 `_mana` 하나,
  비약 2종이 `_tonic` 하나. 상급 체력 물약을 쓰면 하급/중급 체력 물약도 쿨타임 중.
- RRPG 차원(`kubejs:rrpg`)에서만 사용 가능. 생활 월드에서 우클릭하면 안내만 하고 소모하지 않는다.
- 우클릭(주손)만 처리하고 왼손(오프핸드) 우클릭은 무시한다.
- 체력/마나가 이미 가득 차 있으면 소모하지 않고 "이미 가득" 안내만 띄운다.
- 마나 물약은 **전 직업** 사용 가능(2026-12-22 전 직업 마나 통일). 직업이 없으면 사용할 수 없다.
  상한은 RpgJob 과 같은 `J.manaMax(level)` (+법사가 지팡이를 들었으면 20). 물약을 들고 있는 동안은 지팡이를 놓은 상태라 법사 최대치 120 기준.
- **전투 비약**은 속성 모디파이어 `raks:potion_atk`(ATTACK_DAMAGE +3) / `raks:potion_armor`(ARMOR +4)로
  적용하며, 종료 시각은 `raks_potion_atk_until` / `raks_potion_armor_until` (ms).
  60초가 지나거나 RRPG 차원을 벗어나면 1초 점검(20틱)에서 즉시 떼고, 만료 시 액션바로 알린다.
- 효과음 `BLOCK_BREWING_STAND_BREW`(체력) · `BLOCK_ENCHANTMENT_TABLE_USE`(마나) · `BLOCK_BEACON_ACTIVATE`(비약),
  파티클 `HEART`(체력) · `ENCHANT`(마나·비약). 액션바에 적용된 수치와 현재/최대를 표시.

## 얻는 방법

제작 레시피 없음. 관리자 지급(`/give @s kubejs:potion_hp_mid 8`) · 보상/상점 연동용 등록.

## 주의

- `RpgPotion_Shared_v1.js` 는 **startup 스크립트** — 고친 뒤 게임을 **재시작**해야 반영된다.
- 아이콘 미리보기: `/workspace/downloads/장신구_물약_아이콘_미리보기.png`.
