# 🏹 RRPG 활 차징 없는 즉시 연사 · 활별 공격속도

**"RRPG에서 활쏘면 일정공속으로 차징없이 날라가게"** + **"활 무기에 공속도 달아줘"** (2026-12-22)

## 무엇을 하나

RRPG 차원(**`kubejs:rrpg` · 보스 전용 `kubejs:rrpg_boss`**)에서 **모든 활(BowItem 전체 — 궁수 기본 활 `kubejs:archer_bow` · 바닐라 활 · 커스텀 활 8종 · BowItem 을 상속한 모드 활)** 이
차징 없이 즉시 발사되고, 활마다 고유한 공격속도(연사 간격)로 쏜다. 생활 월드(오버월드·네더·엔더)는 바닐라 차징 활 그대로다.

- **즉시 발사** — 우클릭하는 순간 풀차지 수준 화살이 나간다. 속력 `2.9`(바닐라 풀차지 3.0) · 부정확도 `0.8`(바닐라 1.0 보다 약간 정확) ·
  풀차지 크리티컬 표시 · 사운드 `SoundEvents.ARROW_SHOOT`(바닐라 풀차지 음높이) · 활 내구도 1(바닐라처럼 `hurtAndBreak`).
- **꾹 누르고 있기** — 우클릭을 누르고 있는 동안 활별 공속 간격마다 계속 발사한다.
  클라이언트(`RpgFastBow_Client_v1.js`)가 누름/뗌이 바뀔 때만 `rrpg:fastbow_hold` 를 보내고, 서버는 매 틱
  차원·생존·주손 활·직업/레벨 제한·화살·쿨타임을 다시 확인한다.
- **화살 규칙 유지(화살 없이 쏘기 없음)** — 인벤토리/왼손의 화살(`Player.getProjectile`) 1발을 소비한다.
  없으면 액션바 `화살이 필요해요.`(1.2초에 한 번) · 발사하지 않고 차징도 시작하지 않는다.
  - 크리에이티브 또는 활에 `infinity` 인챈트 → 화살을 소비하지 않고, 화살 `pickup = CREATIVE_ONLY`(일반 발사는 `ALLOWED`).
  - `infinity` 도 화살이 0발이면 발사하지 않는다(바닐라와 같음 — 화살 1발은 있어야 무한이 성립).
- **직업·레벨 제한 유지** — `RpgWeapon_Shared_v1.js` 의 `restrictionOfHand` 가 걸린 활은 발사하지 않는다.
  차단과 액션바 안내는 기존 `RpgWeapon_Server_v1.js` 가 그대로 맡는다(이 스크립트는 손대지 않는다).
- **다른 우클릭 시스템과의 순서** — `PlayerInteractEvent$RightClickItem` 을 **LOWEST 우선순위**로 듣는다.
  궁수 웅크림 '관통 사격'·공중 '다중 사격'(`RpgSkill_Server_v1.js`)이 먼저 처리해 스킬이 발동되면(이벤트 취소)
  이 스크립트는 화살을 따로 쏘지 않는다. 스킬이 쿨타임·마나 등으로 못 나가 취소되지 않으면 평소처럼 즉시 발사한다.
  직업·레벨 제한(`RpgWeapon_Server`)과 바닐라 장비 레벨 제한(`RpgGearStats`)도 같은 방식으로 먼저 처리된다.
- **바닐라 차징과의 관계** — `PlayerInteractEvent$RightClickItem` 를 취소해 바닐라 활 사용(차징)이 시작되지 않는다 → 이중 발사 없음.
  화살 생성은 바닐라 `BowItem.shoot` 과 같은 순서(`Arrow(level, player, 화살1발, 활)` → `shootFromRotation` → `addFreshEntity`)라
  `power`·`punch`·`flame` 등 바닐라 활 인챈트와 `RpgWeapon_Server` 꼬리표(`raks_weapon_stamp`), `RpgGearStats` 원거리 피해 재계산이
  바닐라 활 화살과 똑같이 이어진다. 화살 `persistentData.raks_fastbow = 1` 은 이 스크립트가 쏜 화살 표시.
- 화살은 바닐라와 같은 궤적·중력(`Arrow` 엔티티)이라 착탄 피해는 기존 흐름 그대로다.

## 활별 공격속도 (기본 간격)

`startup_scripts/RpgBowSpeed_Shared_v1.js` 의 `global.RpgBowSpeed.BOWS` 가 **서버 발사 쿨타임과 클라 툴팁이 함께 쓰는 단일 표**다.

| 활 | ID | 등급 | 공격력 | 계열 | 기본 간격 | 초당 | 툴팁 |
|---|---|---|---|---|---|---|---|
| 활 (바닐라) | `minecraft:bow` | — | 원거리 2.0 | 표준 | 500ms | 2.00발 | `공격 속도: 초당 2.00발 (0.50초)` |
| 궁수 기본 활 | `kubejs:archer_bow` | 고급 | 원거리 2.0 | 표준 (장궁 자세) | 500ms | 2.00발 | `공격 속도: 초당 2.00발 (0.50초)` |
| 서풍의 활 | `kubejs:breeze_bow` | 일반 | 4.2 | 속사 단궁 | 400ms | 2.50발 | `공격 속도: 초당 2.50발 (0.40초)` |
| 뇌전의 활 | `kubejs:thunder_bow` | 고급 | 6.0 | 속사 단궁 | 440ms | 2.27발 | `공격 속도: 초당 2.27발 (0.44초)` |
| 불꽃깃 활 | `kubejs:ember_bow` | 고급 | 5.8 | 속사 단궁 | 450ms | 2.22발 | `공격 속도: 초당 2.22발 (0.45초)` |
| 파도울림 활 | `kubejs:tide_bow` | 고급 | 5.4 | 표준 | 510ms | 1.96발 | `공격 속도: 초당 1.96발 (0.51초)` |
| 수풀 사냥꾼의 활 | `kubejs:forest_bow` | 일반 | 4.6 | 표준 | 520ms | 1.92발 | `공격 속도: 초당 1.92발 (0.52초)` |
| 서리 결정궁 | `kubejs:frost_bow` | 희귀 | 6.8 | 장궁 | 590ms | 1.69발 | `공격 속도: 초당 1.69발 (0.59초)` |
| 천공의 바람궁 | `kubejs:windcaller_bow` | 희귀 | 7.4 | 장궁 | 620ms | 1.61발 | `공격 속도: 초당 1.61발 (0.62초)` |
| 아모스의 황혼궁 | `kubejs:amos_bow` | 전설 | 8.0 | 장궁 | 660ms | 1.52발 | `공격 속도: 초당 1.52발 (0.66초)` |

- 계열 밴드: **속사 2.2~2.5발(400~450ms)** · **표준 1.9~2.0발(500~530ms)** · **장궁 1.5~1.7발(580~660ms)**.
- 표에 없는 활(`royalvariations:royal_bow` 등 `BowItem` 상속 모드 활)은 표준 **500ms(초당 2.00발)** 로 발사한다.
- 커스텀 활의 이름·등급·공격력·공격속도(spd)는 `RpgCustomWeapons_Shared_v1.js` 표와 같은 값이다(QA 가 전수 대조).

## 민첩·공격속도(ATTACK_SPEED) 보정

```
비율 = 플레이어 ATTACK_SPEED 속성 총합 ÷ (4.0 + 활 고유 공격속도 몫)
       · 바닐라 활 : ÷ 4.0          (활 고유 몫 0)
       · 커스텀 활 : ÷ spd (0.25~0.30)  — 아이템 공격속도 모디파이어(spd − 4)가 기본 4.0 에 더해진 뒤 민첩 배율이 곱해진다
       · 비율 0.60 ~ 1.80 클램프
간격 = round(기본 간격 ÷ 비율) → 260 ~ 750ms 클램프 (최소 하한 260ms · 최대 상한 750ms)
```

- 민첩 1 = `raks:rpg_agi_atk` OP_MULT_BASE `eAgi × 0.008` (`RpgLevel_Server_v1.js`). 예: 민첩 +40% → 비율 1.4.
  - 바닐라 활 500 → 357ms · 서풍의 활 400 → 286ms · 아모스의 황혼궁 660 → 471ms.
  - 민첩이 아무리 높아도 가장 빠른 서풍의 활은 **260ms 보다 짧아지지 않는다**. 둔화로 느려져도 **750ms 를 넘지 않는다**.
- 마지막 발사 시각은 **플레이어 UUID 별로 하나**다 — 활을 바꿔도 공속이 겹쳐 빨라지지 않는다.
- 발사하면 활 아이템에 바닐라 쿨타임(`player.cooldowns.addCooldown(item, ceil(간격/50)틱)`)이 붙어 핫바에 회색 쿨타임 표시가 뜬다.

## 2026-12-24 수정 — 게임에서 바닐라 차징으로 보이던 원인

**증상:** 인게임에서 활 우클릭이 바로 발사되지 않고 바닐라처럼 차징(활 당기기)으로 보였다.

**근본 원인 (클라이언트 예측 차징):**
- `server_scripts` 는 전용 서버에서만 돈다. 클라이언트는 우클릭 순간 자기 이벤트 버스에서
  `PlayerInteractEvent$RightClickItem` 을 먼저 발사하고(NeoForge `MultiPlayerGameMode.useItem` 패치),
  아무도 그 이벤트를 취소하지 않으면 바닐라 `BowItem.use → player.startUsingItem` 으로 **활 당기기를 로컬 예측으로 즉시 시작**한다.
- 기존 `RpgFastBow_Client_v1.js` 는 툴팁과 `rrpg:fastbow_hold` 신호만 보냈고 **클라이언트 RightClickItem 을 취소하지 않았다**.
  그래서 서버가 RightClickItem 을 취소하고 화살을 쏴도 클라이언트는 차징 상태가 됐다.
- 클라이언트가 바닐라 '사용 중'이 되면 `Minecraft.handleKeybinds` 의 `!player.isUsingItem()` 가드 때문에
  반복 `startUseItem`(ServerboundUseItemPacket)도 멈춘다. 서버가 다른 이유로 RightClickItem 을 취소하는 경우
  (직업·레벨 제한 `RpgWeapon_Server` · 궁수 스킬 `RpgSkill_Server` · 화살 없음)엔 서버는 쏘지 않고 클라이언트만 차징 중인
  상태가 그대로 남아 "차징만 하고 안 쏘는" 것처럼 보였다.
- `LivingEntityUseItemEvent$Start`(NeoForge 1.21.1 `startUsingItem` 훅, 양쪽 다 발화·취소 가능) 차단이 없었다.

**수정:**
- `RpgFastBow_Client_v1.js`: RRPG 차원(`rrpg`·`rrpg_boss`)에서 로컬 플레이어가 활을 우클릭하면 **클라이언트 `RightClickItem` 을 취소**해
  바닐라 활 사용(차징)을 시작하지 않는다. NeoForge 패치는 이벤트가 취소돼도 `ServerboundUseItemPacket` 을 그대로 보내므로
  서버 `RpgFastBow_Server_v1.js` 가 같은 순간 화살을 즉시 쏜다(차징 0초). 보조로 `LivingEntityUseItemEvent$Start` 도 취소한다.
- `RpgFastBow_Server_v1.js`: 보조로 `LivingEntityUseItemEvent$Start` 를 LOWEST 로 취소(다른 경로·모드로 차징이 시작되는 것 방지).
- `RpgBowSpeed_Shared_v1.js`: RRPG 차원 판정을 `RRPG_DIMS = ['kubejs:rrpg', 'kubejs:rrpg_boss']` ·
  `normalizeDim()` · `isRrpgDim()` 으로 통일해 서버·클라이언트가 같은 기준을 쓴다.
- 생활 월드(오버월드·네더·엔더)에서는 클라이언트도 아무것도 취소하지 않는다 — 바닐라 차징 활 그대로.

## 클라이언트 표시

- **툴팁**(`ItemTooltipEvent`, `high` 우선순위): RRPG 차원에서 활에 마우스를 올리면 한 줄
  `§e공격 속도: §f초당 2.50발 (0.40초)` 이 붙는다. 생활 월드에서는 아무 줄도 붙지 않는다(바닐라 그대로).
  `Tooltip_Client_v1.js` 등급 카드가 뜨는 활은 카드의 '그 밖의 정보' 줄로 들어간다(`RpgWeapon_Client`·`RpgGearStats_Client` 와 같은 방식).
- **누름 유지 신호**: RRPG · GUI 없음 · 생존 · 주손 활 · 우클릭(`mc.options.keyUse.isDown()`) 일 때
  `rrpg:fastbow_hold` `{ on: 1 }`, 조건이 풀리면 `{ on: 0 }` 을 변화 시 1회만 보낸다.
- **바닐라 차징 차단**(2026-12-24): RRPG 차원에서 로컬 플레이어가 활을 우클릭하면 클라이언트
  `PlayerInteractEvent$RightClickItem` · `LivingEntityUseItemEvent$Start` 를 취소한다. 생활 월드에서는 취소하지 않는다.

## 파일

| 파일 | 역할 |
|---|---|
| `startup_scripts/RpgBowSpeed_Shared_v1.js` | 활별 공속 표(`BOWS`) · 간격식 · 툴팁 문구 (`global.RpgBowSpeed`) |
| `server_scripts/RpgFastBow_Server_v1.js` | 즉시 발사 · 쿨타임 · 화살 소비/무한/크리에이티브 · 내구도 · 사운드 · `rrpg:fastbow_hold` 처리 |
| `client_scripts/RpgFastBow_Client_v1.js` | RRPG 활 툴팁 한 줄 · 우클릭 누름 유지 신호 · 클라이언트 바닐라 차징 차단(RightClickItem·UseItemStart) |
| `docs/rpg-fast-bow.md` | 이 문서 |

- 다른 시스템과 겹치지 않게 독립 파일 3개로 분리했다(`RpgWeapon_*` · `RpgGearStats_*` · `RpgSkill_*` · `Tooltip_Client` 무수정).
- `startup_scripts` 파일이 바뀌었으므로 적용에는 **게임 재시작**이 필요하다(서버·클라이언트 둘 다).

## QA

- `fast_bow_qa/run_qa.py` — QuickJS 목으로 5개 스크립트를 실제 로드해 446개 검사 · 23개 시나리오:
  `shared_table | server_instant_shot | server_per_bow_interval | server_archer_bow_compat | server_agility_scaling | server_interval_guards |
  server_no_arrow | server_creative_and_infinity | server_life_world_untouched | server_restriction |
  server_ammo_fallback_scan | server_skill_priority | server_hold_repeat | server_hold_guards | client_tooltip |
  client_hold_signal | e2e_hold_flow | shared_rrpg_dims | server_rrpg_boss_dimension | server_use_item_start_guard |
  client_charge_block | e2e_zero_charge | no_console_errors` (23개 시나리오)
  - 2026-12-24 추가: `server_archer_bow_compat`(궁수 기본 활 `kubejs:archer_bow` 즉시 발사·500ms 간격·직업 제한) ·
    `shared_rrpg_dims`(rrpg·rrpg_boss·생활 월드 판정) · `server_rrpg_boss_dimension`(보스 차원 즉시 발사·연사·네더/엔더 무간섭) ·
    `server_use_item_start_guard`(Start 보조 차단) · `client_charge_block`(클라 예측 차징 차단 — 활 10종·표 밖 활·왼손·rrpg_boss·생활 월드·로컬 아님·GUI·관전) ·
    `e2e_zero_charge`(우클릭 순간 클라 차징 취소 + 서버 차징 0초 즉시 발사, 200ms 반복 사용 패킷에도 공속 간격 유지)
- 실제 KubeJS Rhino 포크(`rhino-2101.2.7-build.85.jar`) + Java 목으로 서버·클라 스크립트를 실행한 워크스페이스 검증
  (`/workspace/tmp/fb_rhinomock`, 저장소 미포함): 서버 `RightClickItem@LOWEST`·`LivingEntityUseItemEvent$Start@LOWEST` 등록,
  RRPG 즉시 발사·쿨타임·꾹 누르기·생활 월드 무간섭·rrpg_boss, 클라 `RightClickItem@LOWEST`·`Start@LOWEST` 취소 확인.
- `audit_qa/run_all.py` (`KJ_PACK=work/Create_fastbow/pack/kubejs`) — 9/9 PASS.
- 인게임 미검증(목으로만 확인): 실서버에서 Arrow 생성·`pickup` 필드 대입·`hurtAndBreak` 슬롯·클라 `keyUse` 입력,
  꾹 누르기 패킷 왕복의 체감, 바닐라 활 사용이 취소될 때 클라 예측 애니메이션.
- 알려진 연동: `RpgWeaponFx_Server_v1.js` 의 활 발사 섬광(`emitBowShot`)은 바닐라 `isUsingItem` 전환(False→True→False)을
  감지하는 방식이라, 차징을 없앤 뒤에는 자동으로 뜨지 않는다(화살 궤적 `tickArrows` 는 이 화살에도 그대로 적용 — 화살 타입·주인·차원 조건 동일).
  발사 섬광이 필요하면 RpgWeaponFx 쪽에 훅을 하나 열어 RpgFastBow 가 호출하는 후속 작업이 필요하다.

## 2027-01-01 갱신 — 궁수 Lv.10/15/20/25/30 활 5종 (`RpgBowSpeed` v3)

| ID | 이름 | 등급 | atk | 기본 간격 | 초당 발수 | 궁수 자세 |
|---|---|---|---|---|---|---|
| `kubejs:lv10_archer_bow` | 숲의 사냥꾼 단궁 | rare | 4.4 | 480ms | 2.08발 | shortbow |
| `kubejs:lv15_archer_bow` | 폭풍 명사수 장궁 | epic | 5.8 | 500ms | 2.00발 | longbow |
| `kubejs:lv20_archer_bow` | 마녀사냥꾼 단궁 | epic | 7.4 | 470ms | 2.13발 | shortbow |
| `kubejs:lv25_archer_bow` | 천공 명사수 장궁 | epic | 9.2 | 490ms | 2.04발 | longbow |
| `kubejs:lv30_archer_bow` | 성운 사수 장궁 | epic | 11.2 | 460ms | 2.17발 | longbow |

- `RpgArcherStyle`: lv10·lv20 = `SHORTBOW_IDS`, lv15·lv25·lv30 = `LONGBOW_IDS` (전직 전에도 단궁/장궁 자세 선택 가능).
- `kubejs:archer_bow`(기본 · 500ms · 표준) 유지. `itemDeltaOf` 는 신규 활 모두 `spd 0` → ÷ 4.0(민첩 비율만).
