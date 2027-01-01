# ⚔️ 레이드 보스 참가 인원수 스케일링 — `RpgBossPartyScale` (2026-12-28)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 형락님 지시 **"그리고 레이드 보스들 참가 인원수에따라 상향시켜야해"**

`kubejs:rrpg_boss` 차원의 레이드 보스가 **보스 반경 96블록 안의 살아 있는 참가자 수**에 따라 체력·공격력·방어가 단계적으로 강해진다.
기존 보스 스크립트(`RpgBossSpore` · `RpgBossVoid` · `RpgDragonBoss` · `RRPG_*`)는 **한 글자도 고치지 않고** 공개 API·속성만 이용하는 독립 스크립트다.

## 파일

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/RpgBossPartyScale_Shared_v1.js` | `global.RaksBossScale` 빈 자리만 만든다(startup 에서만 global 새 키 가능). **게임 재시작 필요** |
| `kubejs/server_scripts/RpgBossPartyScale_Server_v1.js` | 설정 테이블·집계·적용·안내·공개 API 전부 |
| `docs/boss-party-scale.md` | 이 문서 |

## 설정 — 숫자만 바꾸면 된다

`RpgBossPartyScale_Server_v1.js` 맨 위 `BOSS_SCALE_CFG`:

| 키 | 기본값 | 뜻 |
|---|---|---|
| `BOSS_DIM` | `'kubejs:rrpg_boss'` | 보스 전용 차원 (여기서만 동작 — 생활 월드 부하 0) |
| `BOSS_TAGS` | `['rrpg_boss', 'rrpg_boss_spore', 'rrpg_boss_void', 'rrpg_dragon_boss']` | 레이드 보스로 볼 태그(하나라도 있으면 대상) |
| `EXCLUDE_TAGS` | `['rrpg_boss_add', 'rrpg_boss_minion', 'rrpg_dummy']` | 쫄·소환수·허수아비 제외 |
| `RANGE` | `96` | 보스 기준 참가 집계 반경(블록, 3D 거리) |
| `MIN_PLAYERS` | `1` | 최소 인원 |
| `MAX_PLAYERS` | `8` | 상한 (8인 초과는 8인 값으로 고정) |
| `HP_PER_EXTRA` | `0.65` | 추가 1인당 체력 배율 증가 |
| `ATK_PER_EXTRA` | `0.12` | 추가 1인당 공격력 배율 증가 |
| `ARMOR_PER_EXTRA` | `1.5` | 추가 1인당 방어(고정값) 증가 |
| `TICK_PERIOD` | `20` | 주기 점검 틱(1초) |
| `SPAWN_DELAY_TICKS` | `5` | 스폰 감지 후 보스 스크립트 초기화를 기다리는 틱 |
| `MESSAGE` | `true` | 상향 시 참가자 액션바 안내 |

### 배율표

| 참가 인원 | 체력 | 공격력 | 방어 |
|---:|---:|---:|---:|
| 1인 | ×1.00 | ×1.00 | +0 |
| 2인 | ×1.65 | ×1.12 | +1.5 |
| 3인 | ×2.30 | ×1.24 | +3.0 |
| 4인 | ×2.95 | ×1.36 | +4.5 |
| 5인 | ×3.60 | ×1.48 | +6.0 |
| 6인 | ×4.25 | ×1.60 | +7.5 |
| 7인 | ×4.90 | ×1.72 | +9.0 |
| 8인(상한) | ×5.55 | ×1.84 | +10.5 |

- 계산식: `체력 = 1 + (n-1) × HP_PER_EXTRA` · `공격력 = 1 + (n-1) × ATK_PER_EXTRA` · `방어 = (n-1) × ARMOR_PER_EXTRA`, 소수 2자리 반올림.
- 12명이 모여도 `MAX_PLAYERS=8` 값(×5.55 / ×1.84 / +10.5)으로 고정.

## 동작 규칙

1. **집계** — 보스 반경 `RANGE` 안, 같은 차원, 살아 있고, 크리에이티브·관전이 아닌 플레이어 수. 0명이면 1명으로 취급(최소 1).
2. **트리거** — `EntityEvents.spawned`(보스 차원·보스 태그만, 5틱 뒤 점검) + `LevelEvents.tick('kubejs:rrpg_boss', …)` 20틱(1초)마다 전수 스캔.
   `LevelEvents.tick` 은 `kubejs:rrpg_boss` 차원에만 붙어 **생활 월드(오버월드·네더 등)에서는 호출 자체가 0회**다.
3. **원본 기본 스탯 최초 1회 기록** — 엔티티 `persistentData`:
   - `raks_scale_base_hp` · `raks_scale_base_atk` · `raks_scale_base_armor` · `raks_scale_n` (적용 인원)
   - 보조: `raks_scale_hp_mult` · `raks_scale_atk_mult` · `raks_scale_armor_add` · `raks_scale_mode` · `raks_scale_fight_ref` · `raks_scale_entry_hp_mult` · `raks_scale_entry_atk_mult` · `raks_scale_entry_n`
4. **중복 곱셈 0** — 배율은 항상 `원본 기본값 × 표 배율`. 이미 적용된 값에 다시 곱하지 않는다. 같은 인원으로 몇 번을 점검해도 수치가 변하지 않는다.
5. **단조 증가** — 인원이 늘어 목표 배율이 현재 적용값보다 **클 때만** 올린다. 도중 사망·퇴장으로 인원이 줄어도 이미 오른 스케일은 절대 낮추지 않는다. 사망한 보스(`hp<=0`)는 건너뛴다.
6. **체력 비율 보존** — 최대 체력을 올릴 때 `현재 체력 ÷ 이전 최대` 비율을 새 최대에 그대로 옮긴다(풀피는 풀피, 50%는 50% 유지).
7. **안내** — 실제로 상향될 때 반경 내 참가자에게 액션바 1줄:
   ```
   §6[레이드 보정] §f참가 4인 §7· §c체력 ×2.95 §7· §e공격력 ×1.36 §7· §b방어 +4.5
   ```
8. **재로드 안전** — 속성 모디파이어는 영구 모디파이어(`addPermanentModifier`)로 붙여 청크 재로드에도 남는다. 20틱 점검마다 `reassertScaling` 이 현재 값이 기록된 배율과 어긋났을 때만(재로드 등) 메시지·증가 없이 다시 맞춘다.

## 보스 스크립트 연동 (기존 파일 무변경)

### 1) 공허의 꽃 — `RpgBossVoid_Server_v1.js`

- 매 10틱 `ensureBossStats(boss, FIGHT.hpMax, FIGHT.atk)` 가 `MAX_HEALTH·ATTACK_DAMAGE` 기본값을 `FIGHT` 값으로 되돌리고 체력을 `FIGHT.hpMax` 로 클램프한다.
- 그래서 `global.RpgBossVoid.srv.state()` 가 돌려주는 `FIGHT` 를 직접 갱신한다: `hpMax` · `atk` · `hpMult` · `atkMult` · `partySize`.
- 다음 10틱에 보이드 본체의 `ensureBossStats` 가 새 값을 그대로 적용한다. 보스바는 시작 시 max 를 1회만 보내므로 `bossbar set rrpg_void:blossom max <새 최대>` · `value` 도 함께 보낸다.
- **기존 입장 스케일(1/1.45/1.85/2.25 · ATK 1/1.10/1.20/1.30)은 새 표로 대체(정규화)** — 최종 배율 = `max(기존 입장 배율, 새 표 배율)`. 2인 입장이면 1.45가 아니라 1.65가 최종이다.
- 방어는 보이드가 매번 `ARMOR` 기본값만 되돌리므로, 우리는 전용 모디파이어 `raks:boss_party_scale_armor`(ADD_VALUE)로 `+1.5×추가인원` 을 더한다(되돌려지지 않음).

### 2) 균사체 포자 군주 — `RpgBossSpore_Server_v1.js`

- 실제 `max_health` 속성은 1024 고정, 진짜 체력은 가상 풀 `persistentData raks_boss_max_hp / raks_boss_hp` (예: 보통 16,000).
- 그래서 가상 풀을 표 배율로 곱하고(`raks_boss_max_hp` · `raks_boss_hp`, 비율 보존), `FIGHT.hpMax` · `hpMult` · `atkMult` · `partySize` 를 갱신한 뒤 `global.RpgBossSpore.srv.syncBossRealHp(entity)` 로 실제 HP 비율을 동기화한다.
- 오염·패턴 피해는 `diff.dmgMult × FIGHT.atkMult` 이므로 `FIGHT.atkMult` 만 올리면 모든 패턴 피해가 배율대로 오른다(`ATTACK_DAMAGE` 속성은 손대지 않음).
- 보스바 ID: 보통 `rrpg_spore:lord` · 그 외 `rrpg_spore:lord_<슬롯>` — `bossbar set … max <새 가상 최대>` · `value` 를 보낸다.
- 기존 입장 스케일도 보이드와 같은 방식으로 새 표 배율로 정규화한다.
- 슬롯별 FIGHT 는 `srv.diffKeys()` × `srv.stateOf(key)` 에서 `fight.boss` 가 해당 엔티티인 것을 찾는다(보통/쉬움/어려움 동시 전투 대응).

### 3) 삼두 흑요석 드래곤 · 강철 기사(`rrpg_boss` 태그 · 2026-12-30) · 추후 신규 보스 (어댑터 없음)

- 속성 모디파이어로 붙인다(보스 기본값은 그대로 두고 위에 얹음):
  - `MAX_HEALTH` ← `raks:boss_party_scale_hp` (`ADD_MULTIPLIED_BASE`, 값 `체력배율-1`)
  - `ATTACK_DAMAGE` ← `raks:boss_party_scale_atk` (`ADD_MULTIPLIED_BASE`, 값 `공격력배율-1`)
  - `ARMOR` ← `raks:boss_party_scale_armor` (`ADD_VALUE`, 값 `+방어`)
- 체력 비율을 보존하며 `setHealth` 로 새 최대 기준 체력을 넣는다.
- 드래곤 포격 화염구(`minecraft:dragon_fireball` → `area_effect_cloud`)는 바닐라 고정 피해라 `ATTACK_DAMAGE` 속성을 읽지 않는다. 그래서 우리 스크립트의 `EntityEvents.beforeHurt` 가 **보스 태그 공격자의 투사체·마법 피해에만** `raks_scale_atk_mult` 을 한 번 곱한다. 근접(`directEntity === 공격자`)과 스포어·보이드 `mobAttack` 패턴은 건드리지 않는다(이중 곱셈 0).
- **공허의 꽃(`rrpg_boss_void`) 제외 (2027-01-01)** — BOMD 원작의 꽃잎 칼날(`PetalBladeProjectile.entityHit`) · 포자탄 직격(`SporeBallProjectile.entityHit`)은 `damageSources().thrown(projectile, owner)` 이지만 피해량이 `owner.getAttributeValue(ATTACK_DAMAGE)` 다. 공허의 꽃은 그 속성에 이미 파티 `atkMult` 를 넣어 두므로(`startFight` = ATK × dmgMult × atkMult, void 어댑터 `applyScaling` 도 같은 값 유지) `beforeHurt` 는 `rrpg_boss_void` 태그 공격자를 건너뛴다. 이전에는 2인 꽃잎/포자 직격이 8.4 × 1.12 = 9.408 이 됐다. 포자탄 폭발(`shield_piercing`, message_id `mob`)과 가시·파도·반사는 원래 이 보정을 타지 않는다.
- 가상 체력 풀(`raks_boss_max_hp`)만 있고 어댑터가 없는 보스는 `virtual` 모드로 풀을 직접 스케일한다(예비 경로).

### 4) 추후 보스가 자체 스케일을 가질 때

`global.RaksBossScale.registerAdapter(function (entity) { … })` 로 어댑터를 등록할 수 있다.
어댑터는 `{ mode, api, fight, slot }` 을 돌려주며, `fight` 객체에 최소한 `hpMax · hpMult · atkMult · partySize` 가 있고 선택적으로 `atk` 를 쓰도록 하면 된다(현재 `void`/`spore` 모드와 같은 방식).

## 공개 API — `global.RaksBossScale`

| 함수 | 반환 |
|---|---|
| `getConfig()` | `BOSS_SCALE_CFG` 복사본(태그 배열은 `.slice()`) |
| `calcMult(n)` | `{ n, hpMult, atkMult, armorAdd }` — n 은 1~8 로 클램프됨 |
| `getBossState(entity)` | `{ isBoss, entityId, mode, participants, hpMult, atkMult, armorAdd, baseHp, baseAtk, baseArmor, entryHpMult, entryAtkMult, entryN, maxHp, hp, attack, armor, (virtualMaxHp, virtualHp) }` |
| `scanNow(server, [level])` | 보스 차원을 즉시 전수 점검(디버그) |
| `checkBossNow(server, level, entity)` | 보스 1마리 즉시 점검(QA·디버그) |
| `registerAdapter(fn)` | 추후 보스 스크립트용 어댑터 등록 |

## QA

- `audit_qa/run_all.py` — 9/9 ALL PASS (Rhino 파스 220파일 · 재선언 · 스코프 · 린트 · 이벤트 · ID · 채널 · 로드 스모크)
- `boss_scale_work/qa/run_qa.py` — **408/408 checks ALL PASS** — 정적 67 · 단독 163 · 보이드 48+19 · 스포어 53+17 · 드래곤 41
  (배율표 1/2/3/4/6/8/12인 상한, 중복 곱셈 0, 도중 합류 단조 증가, 체력 비율 보존, 사망·퇴장 하향 방지, 쫄·더미 제외, 생활 월드 무간섭, 재로드 복구, 투사체 피해 보정, 기존 입장 스케일 정규화)

## 미검증

- 실제 게임 서버 인게임 테스트(보이드·스포어·드래곤 실전에서 보스바 max·체력 비율·패턴 피해·투사체 피해 확인)는 아직 없다.
- 아직 없는 추후 신규 보스 스크립트는 어댑터 없이는 `attr`/`virtual` 경로로만 동작한다 — 자체 `ensureBossStats` 가 체력을 `FIGHT` 값으로 클램프하는 구조라면 어댑터 등록이 필요하다.
