# 🍄 RRPG 4구역 늪지 보스 — 「균사체 포자 군주」 (1.5.36)

NeoForge 1.21.1 / KubeJS 2101.7.2 · EMF 3.3.16 / ETF 7.2.9 기준.

## 파일

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/RpgBossSpore_Shared_v1.js` | 보스 스펙 · 패턴 상수 · 보상 표 · 보상 아이템 4종 등록 |
| `kubejs/server_scripts/RpgBossSpore_Server_v1.js` | 아레나 자동 생성 · 텔포진 입장 · 보스 소환 · 6패턴 · 보상 · 리셋 · OP 명령 |
| `kubejs/client_scripts/RpgBossSpore_Client_v1.js` | 페이즈/경고/승리·전멸 배너 · 가장자리 비네트 · 카메라 흔들림 |
| `kubejs/assets/minecraft/emf/cem/iron_golem2.jem` | 보스 전용 3D 모델 (박스 140개 · 수식 애니메이션 16개) |
| `kubejs/assets/minecraft/emf/cem/iron_golem.properties` | `models.1=2` · `name.1=균사체 포자 군주` 이름 규칙 |
| `kubejs/assets/kubejs/textures/entity/rrpg/spore_lord.png` | 512×512 모델 텍스처 |
| `kubejs/assets/kubejs/{models,textures}/item/…` | `spore_core` · `mycelia_halberd` · `ring_spore_lord` · `necklace_mycelia` |

## EMF 이름 규칙 모델

- `iron_golem.jem`(변형 1)은 두지 않는다 → 일반 iron_golem 은 바닐라 모델 그대로.
- `iron_golem.properties` 의 `models.1=2` + `name.1=균사체 포자 군주` 가 맞는 iron_golem 에서만 `iron_golem2.jem` 선택.
- 보스 `CustomName` 은 접두사 없는 정확히 `균사체 포자 군주` (Lv.20 접두사는 RpgLevel 클라 이름표가 따로 그린다).
- `.jem` 루트 `animations` — 호흡(`body.ty`/`head.ty`), 촉수 살랑거림(`head.rz`/`ry`·팔 `rz`),
  걷기 스윙(`*_leg.rx`·팔 `rx`), 공격 휘두르기(`right_arm.rx` · `swing_progress`), 피격 흔들림(`hurt_time`).

## 아레나 · 입장

- 늪지 보스 텔포진 `(500, 38)` 반경 4.5 안에 **0.5초(10틱) 서 있거나 우클릭** → 파티원(16블록 안 · RRPG)과
  외해 아레나 **「균사체 심장부」 `(1600, 40)` y=64 · 반경 24(지름 49)** 로 입장(처음 입장 시 자동 생성 · forceload r28).
- 바닥 mycelium · 중앙 균사 심장(shroomlight) · 외곽 테두리(반경 19~22)에 거대 버섯 8그루 · 남쪽 퇴장 포탈 `(0, +20)`(밟거나 우클릭 → 텔포진 복귀).
- **낙사 방지 벽**: 원주 360° 빈틈 없이 아랫단 `AY+1` 에 `mud_bricks`/`deepslate_tiles` 석재 테두리(+바깥 2칸 커브),
  윗단 `AY+2 ~ AY+6` 에 `minecraft:barrier` 투명 벽. 하늘·바다 시야는 트인 채로 넉백·회피로도 밖으로 떨어지지 않는다.
- 아레나 버전 키 `rrpg_boss_spore_arena_v2` — 구 v1(반경 14) 아레나가 있으면 다음 입장·재시작(`ServerEvents.loaded`) 때 자동 재생성·확장.

## 보스 스펙

- `minecraft:iron_golem` · 태그 `rrpg_boss` · `rrpg_boss_spore`
- persistentData `raks_rpg_mob_level=20` · `raks_rpg_mob_zone=4` · `raks_rpg_mob_kind='boss'`
- **가상 체력 풀**: 바닐라 `generic.max_health` 속성 상한이 1024.0 이라 실제 엔티티 최대 체력은 **1024**(`realHp`)로 두고,
  진짜 체력 **16,000** 은 `persistentData` 의 `raks_boss_hp` / `raks_boss_max_hp` 로 관리한다.
  피해는 `EntityEvents.afterHurt` 최종 피해량만큼 `bossHp` 에서 차감하고 실제 HP 는 비율(`bossHp/bossMaxHp × 1024`)로 동기화.
  실제 HP 는 먼저 0 이 되지 않으며(매 타격 전 최대치 보충·1024 이상 한 방은 초과분 환산), `bossHp <= 0` 이면 다음 틱 확정 처치.
  상단 보스바·이름표(`rpg:mobs` 의 `id:level:hp:max`)·상태 명령·RpgBossMeter 모두 `bossHp/bossMaxHp` 우선(16,000/16,000).
  2페이즈 진입은 가상 `bossHp <= 8,000` 에서만.
- CustomName `'균사체 포자 군주'` 유지(EMF `name.1` 매칭) + **`CustomNameVisible:0b` / `setCustomNameVisible(false)`** 로 바닐라 흰 이름표 중복 제거.
  RpgLevel 이 RRPG 몹 전체에 `setCustomNameVisible(false)` 를 주기적으로 보장한다(CustomName 은 지우지 않음).
- 방어 4 · 넉백 저항 0.8 · 철 주괴 회복(상호작용) 차단 · 블록 파괴 0
- RpgLevel: `rrpg_boss` 는 레벨 대상(이름표·처치 경험치)이되 체력 배수를 덧붙이지 않는다(고유 HP 유지).
  처치 경험치 = 보스 ×20 → Lv.20 기준 2,640 (파티 50% 공유). RpgBossMeter 딜 미터 자동 연동.

## 패턴

- **모든 패턴 기준점 = 보스 실시간 위치(`boss.x/z/y`)·바라보는 방향(yaw)** — 아레나 중앙 고정 아님.
- **1페이즈(100→50%)** — 포자 내려찍기(예고 1.2초 · 대상 위치 원형 r4.0 · 9 피해 · 쿨 7초) ·
  균사 뿌리 휩쓸기(예고 1.0초 · 보스 위치 전방 120° r7.0 · 7 피해 + 둔화 I 2초 · 쿨 9초) ·
  독포자 탄막(예고 0.8초 · 보스 가슴 높이 `boss.y+1.8` 에서 12발 × 3파 15° 회전 · 탄당 4 + 독 I 3초 · 쿨 11초)
- **2페이즈(50%→ 광폭화)** — 2초 무적 포효 + 진홍/네온 마젠타 파티클 전환 · 쿨 20% 단축(포자 소환 제외)
  · 포자 소환(보스 주변 ±3~4B · `minecraft:husk` 붉은 포자쟁이 ×2 + `minecraft:zombie` 늪지 좀비 ×1 · 동시 상한 3 · 쿨 760틱 38초 · 진입 후 첫 소환 200틱 유예)
  · 균사 지진(보스 위치 중심 도넛 3중 3.4~6.4 → 8.8~11.8 → 14.2~17.2 · 파당 8 + 둔화 I · 14초 · r24 밖 좌표는 클램프)
  · 광역 포자 폭발(예고 2.5초 · 전장 r24 · 청록 안전 구역 3곳 r3.0 · 링 13.5 · 14 + 독 II 5초 · 30초)
- **바닥 예고 장판 가시성** — 위험: 바닥 y+0.18~0.35 에 `DustParticleOptions(size 2.2~3.0)` + `flame`/`soul_fire_flame`/`dragon_breath`/`crit` 고밀도 링·내부 채움·외곽 수직 기둥(2~3틱마다).
  안전 구역: `end_rod` + `glow` + 밝은 청록 Dust 테두리와 대형 수직 기둥으로 멀리서도 구분.

## 보상 (참가자 각자)

- 확정: `kubejs:spore_core` 1~2 · `kubejs:enhance_stone` 8~12 · 보스 경험치 2,640(RpgLevel)
- 확률: `magic_crystal` 50%(1~2) · `luck_gem` 30% · `protect_stone` 10% ·
  `mycelia_halberd` 15% · `ring_spore_lord` 12% · `necklace_mycelia` 20%
- 첫 처치 확정(파티 전원): `mycelia_halberd` 1 + `spore_core` 2 (서버 persistentData `rrpg_boss_spore_first_kill`)
- 보상 아이템: 균사왕의 도끼창(전사 전용 전설 · 공 9.2 · 속 1.5 · Lv.15) ·
  포자군주의 인장(전설 반지 · 공 4 · 치명 4% · 쿨감 4%) · 균사핵 목걸이(희귀 목걸이 · 최대체력 24 · 마나재생 2/초)

## 종료 · 리셋

- 처치 → 4초 뒤 텔포진 복귀 · 전멸(전원 사망) → 모험가 마을 부활 · 8분 초과 → 텔포진 복귀 · 전원 이탈 → 보스 재정비
- 어느 경우든 **60초 리셋**(재정비 중 텔포진 입장 차단 + 남은 시간 안내)

## OP 명령어

- `/RRPG보스 소환` — 아레나 생성 + 균사체 포자 군주 소환
- `/RRPG보스 입장` — 「균사체 심장부」로 이동(재사용 대기 무시)
- `/RRPG보스 정리` — 보스·소환수·보스바 제거 · 재사용 대기 초기화
- `/RRPG보스 상태` — 페이즈 · HP · 경과 시간 · 참가자 · 소환수 · 아레나 상태

## 관리자 레벨 조정 (`RpgLevel_Server_v1.js`)

- `/RRPG레벨 설정 [플레이어] <레벨>` — 1~100 클램프 · 경험치 0 · 포인트 총량 초과 스탯 초기화 · 즉시 동기화
- `/RRPG레벨 추가 [플레이어] <증감>` — 음수 허용 · 1~100 클램프 · 만렙/초과 경험치 정리
- `/RRPG레벨 확인 [플레이어]` — 레벨 · 경험치 · 남은 스탯 포인트 · 직업
- 대상 플레이어(닉네임)를 생략하면 자기 자신이 대상이다. OP(권한 레벨 2) 전용.
