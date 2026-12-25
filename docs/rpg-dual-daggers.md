# RRPG Lv.10 도적 쌍도 「초승달 쌍단검」 + 쌍도 모션 (2026-12-25)

형락님 요청: "10렙 무기에 도적 쌍도(쌍 단검) 추가해줘" + 쌍도 전투 대기 · 쌍도 달리기 · 빈손 달리기 · 쌍도 공격 6종 모션.

## 1. 무기 — `kubejs:crescent_twin_daggers`

| 항목 | 값 |
|---|---|
| 이름 | 초승달 쌍단검 (en: Crescent Twin Daggers) |
| 직업 / 종류 | 도적 전용 · `dagger` (양손에 들면 `CombatStyle.DUAL` 쌍도 판정) |
| 등급 / 필요 레벨 | `rare` 희귀(★5) · **Lv.10** (`RpgWeapon.RARITY_LEVEL.rare`) |
| 공격력 | **4.4** (총합 · baseline 1.4, `attackDamageBaseline`) — Lv.5 도적 단검 2.6 의 상위 |
| 공격 속도 | **2.3회/초** (baseline −1.7, 단검 밴드 2.0~2.4 안 · 실제 간격 450ms → 2.22회/초) |
| 내구도 | 720 |
| 원소 / 툴팁 | 달 · `도적 전용 · ★★★★★ · 달` + 설명 1줄 |
| 가격 · 판매처 | **150,000원** · RRPG 무기상인 (`RpgShop` — Lv.10 등급가 자동) · 제작 없음 · JEI 숨김 |

### 모델 (1:1 변환)
- 원본: `Weapon.zip` 안 `crescent-twin-daggers.bbmodel` (elements 68, 텍스처 64×64 1장).
  - 원본은 칼날이 임의 Z 회전(2.58°~33.69°) 큐브 40개 — 바닐라 1.21.1 `BlockModel` 은 ±22.5°/±45° 만 허용하므로
    길이 방향 축 정렬 슬라이스 큐브로 분해(40 → 230개, 좌/우 각 115)하고 90° 회전(pommel_ring)은 그대로 구워 넣었다.
  - UV 는 원본 픽셀 사각형을 슬라이스별로 잘라 0..16 정규화(×0.25). 텍스처 파일은 원본 PNG 바이트 그대로.
- 산출: `pack/kubejs/assets/kubejs/models/item/crescent_twin_daggers.json` — `neoforge:separate_transforms`
  - `base` : 한 쌍(좌+우) — `gui` · `fixed` · `ground` · `head` · `on_shelf`
  - `perspectives.thirdperson_righthand` / `firstperson_righthand` : 오른손 단검(115 elements, 자체 중심 (8,8,8) 기준)
  - `perspectives.thirdperson_lefthand` / `firstperson_lefthand` : 왼손 단검(115) + 좌우 반전 표시 변환
  - 표시 회전은 기존 3D 단검 `rogue_dagger` 의 검증된 값(`tp [-58,12,44]` · `fp [-8,14,86]`)을 쓰고, 그립 중심을 손 기준점에 맞춰 이동값을 계산.
- 발광: 보석(gemR/gemL) 면만 남긴 `crescent_twin_daggers_fx.png` 아틀라스 + 같은 자리 발광 오버레이 큐브 `neoforge_data {block_light:15, sky_light:15}`.
- 검증: vanilla 1.21.1 `BlockModel` 실파서 5/5 통과 (base · 4 perspective).

### 등록 지점
- `startup_scripts/RpgCustomWeapons_Shared_v1.js` `WEAPONS` 1종 → `RpgWeapon`(직업·레벨·표시명) · `RpgGearStats`(atk/spd/밴드) · `RpgShop`(무기상인 가격) 자동 반영.
- 스타일 표(단검=3) 4곳: `RpgCombatMotion_Server/Client` `CUSTOM_STYLE` · `RpgWeaponFx_Server` `CM_CUSTOM_STYLE` · Java `CombatStyle.CUSTOM`.
- lang `ko_kr` / `en_us` · `RpgCustomWeapons_Client_v1.js` JEI 숨김 목록.

## 2. 쌍도 모션 (raks_mobs Java + KubeJS)

전부 **`kubejs:rrpg` / `kubejs:rrpg_boss` 전용** (생활 월드 100% OFF).

### 3인칭 (`CombatRenderHelper`)
- **전투 대기 `idle_dualwield_combat`** — 낮은 와이드 스탠스(다리 벌림·앞뒤 디딤) · 몸통 전경 0.34rad(≈20°) + 머리 보정 ·
  오른손 역수(0.12, −0.20, 0.52 · 몸 뒤·바깥 낮게) · 왼손 가슴 앞 가드(−1.08, 0.42, −0.16).
- **쌍도 달리기 `dualRunPose`** — 발도(전투 자세) 중 질주 시 블렌딩: 몸통 0.50rad 숙임 · 양팔을 뒤·바깥으로 뻗은 역수(0.92, ∓0.30, ±0.62) · 다리는 바닐라 질주 주기 유지.
- **빈손 달리기 `applyBareSprintPose`** — 무기 없음(style NONE · 양손 비어 있음) 또는 무기를 납도해 손이 빈 상태에서 질주 시:
  몸통 +0.36rad 숙임 · 팔 스윙 1.55배(바닐라 limbSwing 위상 유지) · 팔꿈치 −0.34rad · 머리 −0.26rad.
- **공격 6콤보 순환** (`DUAL_COMBO_LEN = 6`, 서버 `fireSwing` · `emitSwing` · `cmSlashParams(2, 0..5)` · `cmStyleDur(2)=220ms`):

| # | 콤보 | 타격 키포즈 (오른팔 / 왼팔 · 몸통) | 참격 아크 |
|---|---|---|---|
| ① | 점프 벌림 찍기 | 양팔 활짝 위 → (−0.52,∓0.16,0.10) 정면 아래 내려찍기 · bodyX 0.52 | r 2.05 · sweep 132 · tilt −72 + 착지 충격파 링 |
| ② | 좌→우 가로 크로스 | wind bodyY +0.52 → strike 양팔 오른쪽(−1.25, +0.78/+0.92) · bodyY −0.55 (회수 트위스트) | r 1.95 · sweep 152 · tilt 16 |
| ③ | 동시 찌르기 런지 | 양팔 (−1.54, ∓0.05, 0) · bodyX 0.74 (≈42°) · 앞다리 런지 | r 2.20 · sweep 26 · tilt 0 + 전방 hitFlash |
| ④ | 우사선 + 스핀 회수 | wind 오른팔 위(−2.42) → strike 오른팔 (−0.62, 0.86, 0.08) · bodyY −1.05 (−60°) | r 2.05 · sweep 144 · tilt 66 |
| ⑤ | T자 수평 펼침 바깥 베기 | 양팔 T자 (−1.36, ∓0.04, ±1.48) | r 2.15 · sweep 176 · tilt 4 + 반대 방향 두 번째 호 |
| ⑥ | 연속 X자 교차 베기 | 양팔 엇갈린 X (−1.36, ∓0.72, ∓0.16) | r 2.00 · sweep 156 · tilt 34 + 반대 대각 두 번째 호 (WHITE_GOLD) |

- `bladeAim` / `aimKeys(DUAL)` 6단계 — 모든 목표 정면 성분 ≥ 0.74 (칼날이 옆·뒤가 아닌 상대를 향한다).
- `Pose` 에 `bodyX · headX · rLegX/Y/Z · lLegX/Y/Z` 오프셋 추가 (0 = 기존 동작 그대로) · `PlayerModelMixin` 이 `limbSwing · limbSwingAmount` 를 전달.
- 표시 포즈 외 다른 무기 자세·가드·패링·회피기·납도 규칙은 그대로.

### 1인칭 (`FirstPersonSwingRenderer`)
- `K_DUAL_0..5` 키프레임 6종(행 {t,x,y,z,rx,ry,rz}, 중앙 타격 행에서 칼끝이 조준점(NDC 0,0)을 지남 · 활성 행 칼날 정면 성분 ≥ 0.82).
- 쌍도는 `OFF_HAND` 손 이벤트도 같은 키프레임으로 그림(왼손은 `sg=−1` 좌우 반전 · 0.05 위상차) → 양손 트윈 스윙.
- `WeaponTrail.sampleFromPose` 는 NeoForge `BakedModel.applyTransform(ctx, pose, left)` 를 리플렉션으로 호출해
  separate_transforms 손별 모델에서도 올바른 손 변환으로 검선을 샘플한다 (일반 모델은 기존과 동일).
- `WeaponTrail.BLADE[WC_DAGGER] = {0.6, 8.5}` 그대로 — 새 단검 길이(칼끝 15.8/16)와 맞음.

## 3. QA (2026-12-25)
- `audit_qa` 9/9 ALL PASS (rhino 179 files · block-scope var 0 · ids 0 missing · smoke client 106 / server 115)
- `tooltip_top_qa` 849건 ALL PASS (testJobWeapon → 초승달 쌍단검 · 4.4 / 2.3 / Lv.10 / 도적 전용)
- `rpg_gear_stats_qa` 470건 ALL PASS
- `rpgshop_qa` 337건 ALL PASS (무기 9종 · 도적 2종 · 초승달 쌍단검 150,000원 · detail 4.4 / 2.3회/초)
- `combat_motion_qa`: 정적(스타일 표 4-way · attack speed balance · jar/mixins · blade aim — K_DUAL_0..5 포함) PASS.
  런타임 portion(test_server/test_client)은 2026-12-24 구형 2D 무기 49종 삭제 이전 기준이라 아직 미갱신(이번 변경과 무관).
- 미리보기: `downloads/RRPG_10렙_도적쌍도_모션_미리보기.png` (코드·모델 기반 개념 시각화 · 실제 인게임 스크린샷 아님)
