# 🎯 RRPG 훈련장 딜 측정 허수아비 — raks_mobs:training_dummy (2026-12-24 갱신)

NeoForge 1.21.1 / KubeJS 2101.7.2 / raks_mobs 1.0.0 (GeckoLib 4.9.6).

> **Credit: BlockverseStudio (Free release, non-commercial modification allowed)**
> 훈련용 나무 허수아비 모델·텍스처·애니메이션은 BlockverseStudio 의 무료 배포 *Wooden Dummy* 를
> GeckoLib 4.9.6 형식으로 변환한 것이다(비상업 개조 허용 · 크레딧 표기 필수).

RRPG 시작 섬 **모험가 마을 북쪽 훈련장**(마을 중심 `-1000, 540` 기준 `0, -22` → `-999.5, 65, 518.5`)에
죽지 않는 훈련 허수아비를 두고, **마지막 타격 피해 · 최근 5초 DPS · 총 누적 피해**를
머리 위 텍스트 디스플레이 4줄과 때린 사람 액션바에 실시간으로 보여 준다.

## 파일

| 파일 | 역할 |
|---|---|
| `mods-src/raks_mobs/src/main/java/com/raks/mobs/entity/TrainingDummy.java` | `raks_mobs:training_dummy` 엔티티 (고정·무적·damaged 애니) |
| `mods-src/raks_mobs/.../geo·animations·textures/entity/training_dummy.*` | BlockverseStudio Wooden Dummy 변환 3D 모델 (3본·13큐브·spawn/idle/damaged) |
| `kubejs/server_scripts/RRPG_Dummy_Server_v1.js` | 허수아비·라벨 자동 설치/유지 · 타격 기록 · `/RRPG허수아비` OP 명령 |
| `docs/rrpg-dummy.md` | 이 문서 |

## 구성 (2026-12-24 변경: 좀비 껍데기 → `raks_mobs:training_dummy`)

- `raks_mobs:training_dummy` · 태그 `rrpg_dummy` · 이름 "훈련 허수아비" (바닐라 이름표 숨김)
- **무적 표적** — Java `TrainingDummy`:
  - 최대 체력 1,000,000 · 피해는 정상으로 받아 `afterHurt` 가 집계 · 타격 직후 체력 전량 회복 +
    `invulnerableTime = 0` 초기화로 연타 집계. 절대 죽지 않는다(피해량은 최대체력−1 로 제한).
  - 제자리 고정 · 밀치기/넉백 면역 · 원거리 소멸 없음 · 무음 · `PathfinderMob`(Monster 아님 → 적대 몹 정리 대상 제외).
  - **GeckoLib 애니메이션**: 스폰 직후 1.0초 `spawn`(등장 모션) → `idle` 루프 · 피격 순간 `damaged`(1.0초).
  - `raks_mobs:spawned` 의 `rrpg_dummy` 태그로 `RRPG_MobSpawner` 허용 목록에 포함(raks_mobs:* 이기도 하다).
- 머리 위 `minecraft:text_display` 4줄 (태그 `rrpg_dummy_label`, `rrpg_dummy_l0`~`l3`, 높이 +2.26~+3.25):
  ```
  훈련 허수아비
  마지막 타격: 12.3
  최근 5초 DPS: 2.5
  총 누적 피해: 12.3
  ```
  - DPS = 최근 5,000ms 안의 피해 합 ÷ 5. 타격이 없으면 5초 뒤 0.0 으로 내려간다.
  - 문구가 바뀔 때만 `data merge entity <uuid>` 로 갱신한다.
- 구 `armor_stand` · 좀비 허수아비(`rrpg_dummy`)는 유지 루프(`purgeScanned`)가 정리하고 새 허수아비로 교체한다.

## 타격 기록

- `EntityEvents.afterHurt`(최종 피해) — 플레이어가 허수아비를 때리면(평타·화살·스킬 모두)
  누적 합 · 최근 5초 창 · 마지막 피해를 기록. `rrpg_dummy_label` 라벨 엔티티는 제외.
- 액션바: `[허수아비] 타격 12.3 · 5초 DPS 2.5 · 누적 12.3`
- 허수아비 타격으로는 무기 내구도가 닳지 않게 `beforeHurt` 에서 보호한다.
- 보스 딜 미터(`RpgBossMeter_Server_v1.js`)는 `rrpg_dummy` 태그를 제외해 집계하지 않는다.

## 자동 유지

- 0.5초(10틱)마다 RRPG 차원에서 플레이어가 광장 96블록 안에 있고 섬 생성 표식이 참일 때
  허수아비·라벨이 없으면 다시 세우고(재소환 쿨타임 10초), 체력·최대 체력 보정과 만피를 확인한다.
- 라벨 문구가 바뀌면(바뀐 줄만) `data merge` 로 갱신한다.
- `EntityEvents.spawned` 에서도 새 허수아비 체력 보정을 적용한다.

## Grind-through (풀떼기 통과 공격)

- RRPG(·보스) 차원에서 `raks_mobs` 믹스인 `GameRendererMixin` + `RrpgGrassPass` 가 비고형 식생(잔디·고사리·꽃·덩굴 등)을
  좌클릭 픽에서 제외한다 → 허수아비 앞의 풀을 부수지 않고 그대로 통과해 허수아비를 때릴 수 있다.

## 명령어 (OP · 권한 2)

| 명령 | 내용 |
|---|---|
| `/RRPG허수아비` | 기존 허수아비·라벨 제거 후 즉시 재설치 (누적 기록은 유지) |
| `/RRPG허수아비 초기화` | 누적 피해·최근 5초 창·마지막 타격 초기화 후 라벨 0.0 갱신 |
| `/RRPG허수아비 정리` | 잔여·중복 개체 정리 후 허수아비 1 + 라벨 4줄만 유지 |

## 주의

- 기록은 메모리만 사용(서버 재시작 시 0부터). 허수아비·라벨 엔티티는 명령으로 소환되므로
  월드 재생성/청크 언로드 등으로 사라지면 자동 복구된다.
