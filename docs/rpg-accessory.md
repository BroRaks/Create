# 💍 RRPG 장신구 (반지·목걸이·휘장) — 추가 6 (2026-12-22)

NeoForge 1.21.1 / KubeJS 2101.7.2 / Curios 9.6.1 기준. 형락님 요청 **"추가에 6번 추가해야하고 이미지는 원신이나 Kubejs 참조" · "js파일 나눠서 잘만들어"**

Curios API 가 팩에 이미 있어서(인벤토리 오른쪽 장신구 패널 `Life_Server_v6.js` 도 지금 쓰는 중)
장착은 **Curios 칸**을 그대로 쓴다.

| 칸 | Curios 슬롯 | 종류 |
|---|---|---|
| 반지 | `curios:ring` | 4종 |
| 목걸이 | `curios:necklace` | 4종 |
| 휘장(성유물) | `curios:curio` | 4종 — 직업 부적이 쓰는 `curios:charm` 과 겹치지 않게 `curio` 칸 |

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/RpgAccessory_Shared_v1.js` | 12종 표(이름·등급·슬롯·스탯) · 합산/상한 · 툴팁 줄 · **아이템 등록**(16×16 아이콘, 모델) |
| `kubejs/server_scripts/RpgAccessory_Server_v1.js` | Curios 장착 목록 읽기 · RRPG 차원에서만 스탯 적용 · 치명타 · 마나 재생 · 쿨타임 감소 · `/장신구` 명령 |
| `kubejs/client_scripts/RpgAccessory_Client_v1.js` | 아이템 툴팁에 장착 상태 · 현재 장착 합계 표시 |
| `kubejs/data/curios/tags/item/{ring,necklace,curio}.json` | Curios 슬롯 태그 (`replace:false`) |
| `kubejs/assets/kubejs/textures/item/<base>.png` | 16×16 픽셀아트 아이콘 12종 |
| `kubejs/assets/kubejs/models/item/<base>.json` | `item/generated` 모델 12종 |
| `kubejs/assets/kubejs/lang/{ko_kr,en_us}.json` | `item.kubejs.<base>` 이름 12종씩 추가 |
| `docs/rpg-accessory.md` | 이 문서 |

`RpgJob_*` · `RpgSkill_*` · `RpgLevel_*` · `Tooltip_Client_v1.js` 는 **고치지 않는다.**
모든 효과는 새 스크립트가 이벤트·속성 모디파이어·기존 persistentData 키만 관찰해서 적용한다.

## 장신구 12종

| 칸 | 등급 | 아이디 (`kubejs:`) | 이름 | 스탯 |
|---|---|---|---|---|
| 반지 | 일반 | `ring_coast_copper` | 구릿빛 해안 반지 | 공격력 +1 |
| 반지 | 고급 | `ring_ember_band` | 불씨의 반지 | 공격력 +2 · 치명타 확률 +3% |
| 반지 | 희귀 | `ring_storm_band` | 폭풍의 반지 | 공격력 +3 · 이동 속도 +4% |
| 반지 | 전설 | `ring_star_oath` | 별빛의 서약 반지 | 공격력 +5 · 치명타 확률 +6% |
| 목걸이 | 일반 | `necklace_green_leaf` | 청엽의 목걸이 | 최대 체력 +8 |
| 목걸이 | 고급 | `necklace_dawn` | 여명의 목걸이 | 최대 체력 +16 · 마나 재생 +1/초 |
| 목걸이 | 희귀 | `necklace_sage` | 현자의 성유물 | 마나 재생 +2/초 · 스킬 쿨타임 -5% |
| 목걸이 | 전설 | `necklace_sky` | 천공의 성유물 | 최대 체력 +30 · 마나 재생 +3/초 · 스킬 쿨타임 -8% |
| 휘장 | 일반 | `emblem_coast_guard` | 해안 수호 휘장 | 최대 체력 +6 |
| 휘장 | 고급 | `emblem_flame` | 화염의 휘장 | 공격력 +1 · 최대 체력 +8 |
| 휘장 | 희귀 | `emblem_storm` | 폭풍의 휘장 | 치명타 확률 +4% · 스킬 쿨타임 -4% |
| 휘장 | 전설 | `emblem_celestial` | 천공의 휘장 | 공격력 +3 · 최대 체력 +15 · 스킬 쿨타임 -6% |

합산 상한: 공격력 40 · 최대 체력 200 · 마나 재생 20 · 쿨감 30% · 치명타 50% · 이동속도 30%.
아이콘 미리보기: `/workspace/downloads/장신구_물약_아이콘_미리보기.png` (생성 스크립트 `tmp_accessory_art/build_assets.py`).

## 적용 방식 (모두 RRPG 차원 `kubejs:rrpg` 안에서만)

- **공격력** → `ATTACK_DAMAGE` `ADD_VALUE` (id `raks:acc_atk`). RpgSkill 의 공격력(`attackOf`)도 이 속성을 읽으므로 스킬 피해에도 반영.
- **최대 체력** → `MAX_HEALTH` `ADD_VALUE` (id `raks:acc_hp`), 체력 비율 유지.
- **이동 속도** → `MOVEMENT_SPEED` `ADD_MULTIPLIED_BASE` (id `raks:acc_speed`).
- **치명타** → `LivingDamageEvent$Pre` LOW(최종 피해 직전)에서 `Math.random() < crit` 이면 피해 ×1.5 + 액션바 `§e[장신구] 치명타!`. 평타·화살·스킬 공통.
- **마나 재생** → 1초마다 법사·도사에게 합산만큼 `raks_job_mana` 추가. 상한은 RpgJob 과 같은 계산식
  (`J.manaMax(level)` + 법사가 지팡이를 들었으면 +20).
- **스킬 쿨타임 감소** → RpgSkill_Server 가 적는 `raks_skill_cd_<스킬>` 종료 시각(ms)이 새 값으로 바뀌면
  남은 시간을 `(1 - cdr)` 로 줄여 다시 적는다. (RpgSkill_Server 를 고치지 않고 2틱마다 관찰)
- 생활 월드로 나가면 3종 속성 모디파이어를 모두 떼고, 치명타·마나 재생·쿨감도 동작하지 않는다.
- 주기: 장착 갱신 10틱(0.5초) · 쿨감 확인 2틱 · 마나 재생 20틱. 접속/리스폰 시 즉시 갱신.

## 명령어

| 명령 | 권한 | 내용 |
|---|---|---|
| `/장신구` | 전체 | 장착 중인 장신구 목록과 합계 스탯, RRPG 적용 여부 |
| `/장신구 목록` | 전체 | 전체 12종 도감(칸·등급·스탯) |

## 얻는 방법

제작 레시피·새 단축키 없음. 관리자 지급(`/give @s kubejs:ring_star_oath`) · 보상/상점 연동용으로 등록만 해 둔다.
인벤토리 오른쪽 장신구(Curios) 패널에서 해당 칸에 끼우고 빼면 된다.

## 주의

- `RpgAccessory_Shared_v1.js` · `RpgPotion_Shared_v1.js` 는 **startup 스크립트** — 고친 뒤 게임을 **재시작**해야 반영된다.
- 기존 `Life_Server_v6.js` Curios 패널이 `curios:ring` / `necklace` / `curio` 칸을 그대로 보여 준다.
