# ⚔️ RRPG 장비 공격력·방어력 분리 계산 (RpgGearStats v1)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 2026-12-22 형락님 요청
**"생활에서 바닐라 무기 방어구 공격력 방어력은 그냥두고 / RRPG에서는 따로 계산하게 만들어줘"**

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/RpgGearStats_Shared_v1.js` | 공식·바닐라 표·채널(`rpg:gear`) — `global.RpgGearStats` |
| `kubejs/server_scripts/RpgGearStats_Server_v1.js` | RRPG 차원에서만 속성 모디파이어 적용·원거리 피해 재계산·방어 경감 |
| `kubejs/client_scripts/RpgGearStats_Client_v1.js` | `rpg:gear` 수신(`RpgGearStats.cli`) · RRPG 전용 툴팁 줄 |
| `kubejs/client_scripts/RpgHud_Client_v1.js` | HUD 방어 표시를 `RpgGearStats.cli.defense()` 로 (RRPG 방어력) |
| `kubejs/client_scripts/Menu_Client_v1.js` | 능력치 탭 방어력 칸을 RRPG 방어력으로 |
| `docs/rpg-gear-stats.md` | 이 문서 |

기존 `RpgJob_*`·`RpgLevel_*`·`RpgWeapon_*`·`RpgSkill_*`·`Forge_*`·`RpgAccessory_*`·`RpgPotion_*` 의
보정 로직은 바꾸지 않고 그대로 합산된다. `PATCH_NOTES.txt`·`AppVersion(1.5.5)`·`pack/options.txt`·
`pack/mods` 변경 없음. 새 단축키 없음. 릴리즈 태그 없음.

## 규칙

1. **생활 월드(및 RRPG 밖 모든 차원)**: 아무것도 바꾸지 않는다.
   - 바닐라 무기·방어구의 공격력·방어력·방어강도·넉백 저항은 바닐라 그대로.
   - `raks:gear_*` 모디파이어를 전부 제거하고, 피해·투사체 이벤트에서도 빠져나간다.
   - 툴팁에도 RRPG 줄을 붙이지 않는다.
2. **RRPG 차원(`kubejs:rrpg`)**: 무기·방어구의 바닐라 기본 수치를 RRPG 공식으로 다시 계산한다.

### RRPG 공격력 (무기)

| 무기 | 생활(바닐라 총 공격력) | RRPG 공격력 |
|---|---:|---:|
| 나무검 | 4 | 3.4 |
| 돌검 | 5 | 4.2 |
| 철검 · 금검 | 6 | 5.0 |
| 다이아몬드 검 | 7 | 5.8 |
| 네더라이트 검 | 8 | 6.6 |
| 다이아몬드 도끼 | 9 | 1.0 (도구 · RRPG 전투 피해 1 제한) |
| 커스텀 RPG 무기 | 표의 `atk` (예: 서풍의 단검 4.5 · 제사의 춤검 9.4) | 표의 `atk` 그대로 |
| 빈손 · 기타 | 1 | 1.0 |

- 일반 무기: `RRPG 공격력 = 1 + (바닐라 총 공격력 − 1) × 0.8`
- 서버는 주손 아이템이 더하던 `ATTACK_DAMAGE` 몫을 취소하고 그 자리에 RRPG 값을 넣는다
  (`raks:gear_atk = RRPG 공격력 − 바닐라 총 공격력`).
  예) 다이아몬드 검: `ATTACK_DAMAGE` 총합 7 → 7 + (−1.2) = 5.8.
- 기존 RRPG 보정(힘 실효 × 0.4 · 직업 무기 보너스 + 레벨 곡선 · 장신구 · 물약 · 강화)은 그대로 더해진다.

### RRPG 원거리 공격력

- 기본치: 바닐라 활 **4.0** · 석궁 **4.5** · 삼지창 **5.5** · 커스텀 활은 표의 `atk` 그대로.
- RRPG에서 플레이어가 쏜 투사체 피해 = `(현재 RRPG 공격력 − 무기 몫) + RRPG 원거리 기본치`
  → 힘·직업·장신구·물약·강화 보정은 유지, 무기 몫만 원거리 기본치로 교체.
- 이후 `RpgJob_Server` 궁수 패시브(거리 비례 배율·활 보너스)와 무기 꼬리표 규칙(`64d39b3`)이 기존대로 이어진다.

### RRPG 방어력 (방어구)

| 방어구 | 생활(방어력 + 강도) | RRPG 방어력 | 피해 감소 |
|---|---:|---:|---:|
| 가죽 세트 | 7 + 0 | 7 | 22% |
| 사슬 세트 | 12 + 0 | 12 | 32% |
| 철 세트 | 15 + 0 | 15 | 38% |
| 금 세트 | 11 + 0 | 11 | 31% |
| 다이아몬드 세트 | 20 + 강도 8 | 24 (20 + 8×0.5) | 49% |
| 네더라이트 세트 | 20 + 강도 12 | 26 (20 + 12×0.5) | 51% |
| 직업 방어구(자기 직업) | 가죽 외형 | 전사 8 · 도적 5 · 궁수 6 · 법사 4 · 도사 5 | 24% · 17% · 19% · 14% · 17% |
| 직업 방어구(타 직업·무직) | — | 0 (외형만) | 0% |

- `RRPG 방어력 = (ARMOR 속성 합 = 바닐라 방어력 + 직업 보정 + 물약 방어력 + 강화 방어력) + ARMOR_TOUGHNESS × 0.5`
  - 물약 방어력 +4 · 강화 방어력은 그대로 합산된다.
- **경감 공식**: `피해 감소 = RRPG 방어력 / (RRPG 방어력 + 25)`, 최대 **75%**
  - 방어력 0·음수 → 0% · 100 이상 → 75% 클램프 · 피해는 최소 0.1 (원 피해가 0.1 미만이면 그대로).
- **바닐라 방어 공식 차단**: RRPG에서는 `ARMOR`·`ARMOR_TOUGHNESS` 속성을 0으로 막아
  바닐라 경감이 두 번 걸리지 않게 하고, `LivingDamageEvent$Pre (LOWEST)`에서 RRPG 경감을 적용한다.
  방어 무시 피해(낙하·마법 등 `BYPASSES_ARMOR`)는 경감하지 않는다.
- **넉백 저항**: `min(0.5, RRPG 방어력 × 0.01)` (방어구의 바닐라 넉백 저항 대체).

## 차원 이동 · 동기화

- `PlayerChangedDimensionEvent`(즉시) · 접속 · 리스폰 · 5틱마다 변경 감지로 다시 맞춘다.
  - RRPG 진입: 모디파이어 적용 + `rpg:gear` 전송
  - 생활 복귀: `raks:gear_atk/armor/tough/kb` 전부 제거 + `inRrpg=0` 전송
- 클라 `RpgGearStats.cli.defense()` → HUD 방어 칩 · 능력치 탭 방어력 · 툴팁 합계에 사용.
- 데미지 숫자(`RpgDamagePop`)·허수아비·보스 미터는 실제 최종 피해(Post)를 읽으므로 RRPG 경감이 그대로 반영된다.

## 툴팁

- 생활 월드: 아무 줄도 붙이지 않는다(바닐라 수치 그대로).
- RRPG 차원: `ItemTooltipEvent`(high 우선순위 — `Tooltip_Client` 등급 카드보다 먼저)
  - 무기: `§6[RRPG 공격력] 5.8 · RRPG 전용 (생활 월드는 바닐라 수치)`
  - 원거리: `§6[RRPG 공격력] 원거리 4 · 근접 1 · RRPG 전용`
  - 도구: `§6[RRPG 공격력] 1.0 · 도구(RRPG 전투 피해 1 제한) …`
  - 방어구: `§b[RRPG 방어력] 9 · RRPG 전용 · 장착 합계 24 (피해 감소 49%) · 생활은 바닐라 수치`
  - 직업 방어구(타 직업): `§b[RRPG 방어력] 0.0 · 지금 직업 전용이 아님 (RRPG에선 외형만)`
  - `RpgWeapon_Client` 의 `[직업 제한]`·`[필요 레벨]`·`[공용 무기]` 줄과 라벨이 달라 겹치지 않는다.

## 전수 조사 — 기존 코드의 바닐라 공격력·방어력 접촉 지점

| 위치 | 내용 | 생활 월드 영향 |
|---|---|---|
| `RpgCustomWeapons_Shared_v1.js` | `ItemEvents.modification` — 커스텀 활 8종의 공격력·속도·내구도 | 바닐라 아님(커스텀 ID만) |
| `RpgJob_Server_v1.js` | `raks:job_weapon`·`raks:job_armor` | `inRrpg` 일 때만 (생활 0) |
| `RpgLevel_Server_v1.js` | `raks:rpg_str` (힘 공격력) | RRPG일 때만 |
| `RpgAccessory_Server_v1.js` | `raks:acc_atk` | RRPG일 때만 |
| `RpgPotion_Server_v1.js` | `raks:potion_atk/armor` | RRPG에서만 사용·생활에서 제거 |
| `Forge_Server_v9.js` | `kubejs:forge_attack/armor` 강화 보너스 | 생활·RRPG 공통(기존 강화 시스템, 바닐라 기본 수치 아님 — 유지) |
| `RRPG_Dummy_Server_v1.js` | 허수아비 `MAX_HEALTH` | 몹·허수아비 전용 |
| `RpgLevel_Server_v1.js` | 몹 `ARMOR` 스케일 | 몹 전용 |

기존에 생활 월드에서 바닐라 무기·방어구 기본 공격력/방어력을 덮어쓰는 코드는 없었다.
이번 작업은 RRPG 차원에서만 바닐라 기본 몫을 RRPG 공식 값으로 치환하도록 추가했다.

## 검증 (2026-12-22)

- **`rpg_gear_stats_qa/run_qa.py`** (QuickJS, `KJS_REPO=work/Create_geargest`) — ALL PASS
  - 시나리오: `formula | life | rrpg_attack | rrpg_defense | rrpg_ranged | tooltip_client | sync_state | regression_64d39b3`
  - 공식: 바닐라 검 6종·도구·커스텀 3종·원거리 4종·방어구 6세트·직업 5종·경감/클램프/최소 피해/넉백.
  - 생활: 다이아검·다이아 갑옷 속성 7/20/8/0 그대로 · `raks:gear_*` 없음 · 피격·투사체 무변경 ·
    RRPG 진입→복귀 왕복 후 바닐라 7/20/8/0 완전 복원.
  - RRPG 공격력: 바닐라 6종 치환(−0.6~−1.4) · 도구 1.0(−8) · 커스텀 10.0 유지(0) ·
    전사 검 3.4 + 직업 보너스 + 레벨 곡선 + 힘(소프트캡 포함 13.0) 합산.
  - RRPG 방어력: 6세트 7/12/15/11/24/26 · 직업 8/5/6/4/5 · 타 직업·무직 0 · 물약+4·강화+5 합산 ·
    고방어력 75% 상한(10→2.5) · 최소 피해 0.1 · 방어 무시 피해 유지 · 넉백 저항 0.26.
  - 원거리: 바닐라 활 4×1.10+활 보너스 · 커스텀 활 8×1.10 · 석궁 4.5×1.10 · 삼지창 5.5+직업 보너스 ·
    생활 활 화살 9 유지.
  - 툴팁: 생활 무표시 · RRPG 공격력/방어력/원거리/도구/직업 방어구/일반 아이템 · 기존 줄과 중복 없음.
  - 동기화: `rpg:gear` payload == 서버 스냅샷 · 클라 `cli.defense()` 일치 · 생활 복귀 시 null.
  - 64d39b3 회귀: 직업·레벨 무기 차단 · 생활 허용 · 차단 꼬리표 투사체 취소 · 힘 소프트캡 +13.0 유지.
- **`audit_qa/run_all.py`** (`KJ_PACK=work/Create_geargest/pack/kubejs`) — 9/9 PASS
  (Rhino 파스 · 재선언 0 · 블록 스코프 0 · 린트 fatal 0 · 이벤트 0 · ID 0 · 채널 0 · 로드 스모크 PASS).
- **기존 QA 스위트** — `rpgjobweapon_qa`, `rpgskill_qa`, `rpghud_qa` 등 실행 결과는 최종 보고 참조.
- **인게임 미검증**: 실제 NeoForge 서버에서의 `ItemStack.forEachModifier` 환산값·차원 이동 체감·툴팁 줄 위치.
