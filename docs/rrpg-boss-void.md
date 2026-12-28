# 🌸 RRPG Lv.20 초반 보스 「공허의 꽃 (Void Blossom)」 — RRPG 보스 차원 연결

`Bosses of Mass Destruction (BOMD) 1.3.3` 의 식물 보스 `bosses_of_mass_destruction:void_blossom` 을
RRPG 보스 차원(`kubejs:rrpg_boss`)의 **Lv.20 초반 보스**로 연결한다. (릴리즈 태그 없음 · `PATCH_NOTES.txt` 무변경)

## 구성 파일

| 파일 | 역할 |
|---|---|
| `startup_scripts/RpgBossVoid_Shared_v1.js` | `global.RpgBossVoid` — 보스·아레나·난이도·연속 포격·원본 공격 수치/좌표/도우미 |
| `server_scripts/RpgBossVoid_Server_v1.js` | 아레나·입구 제단 자동 건설, 입장/퇴장 포탈, 보스 소환·속성, 회복 차단, 원본 공격 동기화, 연속 포격, 보상, OP 명령 |
| `client_scripts/RpgBossVoid_Client_v1.js` | `rpg:boss_void` 수신 → RaksFx `vb_*` 렌더, 연속 포격 HUD(하단 왼쪽), 배너·비네트(α≤0.20)·화면 흔들림(≤±1.6°), BOMD 초록 보스바 숨김, 포탈 동기화 |
| `mods-src/raks_mobs/.../fx/RaksFx.java` · `RaksFxRenderer.java` | 신규 도형 `SHAPE_VB_SQUARE 15` · `CIRCLE 16` · `BEAM 17` · `LINE 18` · `IMPACT 19` (+ `rampRisk` 노랑→주황→빨강) |
| `mods-src/raks_mobs/.../compat/BomdVoidBridge.java` | BOMD 1.3.3 리플렉션 브리지 — `hitboxId()`(0 Idle/1 Spike/2 Petal/3~5 SpikeWave/6 Spore), `projectileImpacted()`, `isVoidBlossom()` |
| `server_scripts/RRPG_MobSpawner_Server_v1.js` | `KEEP_BOSS_TAGS`·허용 태그에 `rrpg_boss_void` 추가 |

## 아레나 「공허의 꽃 동굴」 (v2 — BOMD 원본 void_blossom 동굴 확장 이식, 2026-12-28)

- **원본 조사**: BOMD 1.3.3 jar 에 `void_blossom` NBT 구조물은 없다 — `VoidBlossomCavernPieceGenerator`(코드 생성)가
  세계 최하단에 5점 메타볼(수직 2.0 압축)로 공동을 파낸다. 가로 r≈25.7(지름 ≈51) · 바닥~천장 ≈19칸 · 껍질·벽·바닥 = `deepslate`.
  장식: `SpikeCaveDecorator`(자수정+발광 자수정 1/16 · 백철석 `calcite` · 매끄러운 현무암 `smooth_basalt` 결정 가시 — 밑면 r4.2 · 높이 7~11 · 중앙을 향해 5~7 기울기),
  `MossFloorCaveDecorator`(lush 이끼 바닥 패치) · `MossCeilingCaveDecorator`(천장 이끼 + 발광 열매 덩굴) · `SporeBlossomCaveDecorator`(천장 `spore_blossom`) · `BossBlockDecorator`(중앙 `void_blossom_summon_block`).
- **이식·확장(약 1.42~1.5×)**: 위치 `kubejs:rrpg_boss` **(0, 64, -800)** · **전투 반경 32**(지름 65 · 원본 바닥 r≈22.5 대비 1.42× · 이전 v1 r30 → +2) ·
  공동 최대 r≈38.5(원본 25.7 대비 1.5×) · 바닥 r≈34~36 · **천장 27칸**(원본 19칸 대비 1.42× · 뚜껑 y=92).
- **구성**: `deepslate` 암반·벽·천장·바닥 (+`tuff`/`cobbled_deepslate` 12% 자연 결) · 중앙 자수정 3×3+백철석 테두리 제단 ·
  결정 가시 12그루(30° 간격 · 남쪽 정면 제외 → 퇴장 포탈 좌우 ±11블록에서 프레임) · 바닥 이끼 패치 15곳(`moss_block`+`moss_carpet`/`short_grass`/`azalea`/`flowering_azalea`) ·
  천장 이끼 패치 14곳 + 발광 열매 덩굴(`cave_vines[_plant][berries=true]`) · 천장 `spore_blossom` 44송이.
- **소환 블록 대체**: BOMD 원본 `void_blossom_summon_block` 은 40블록 안에 플레이어가 있으면 태그 없는 보스를 자동 소환하므로
  쓰지 않고 기존 스크립트 소환을 유지 → 중앙은 자수정·백철석 제단만 둔다. BOMD 회복 블록(`void_blossom` 꽃봉오리 · `vine_wall`)은
  원본 구조물 기본 장식에 없고 아레나에도 0개(회복 차단 로직과 충돌 없음).
- **낙사 방지**: `barrier` 링 r32 · `AY+1 ~ AY+10` (360° 빈틈 없음 — 결정 가시가 덮은 칸은 결정 고체로 대신 막힘). **표지판 0기**.
- 입장 지점 `(0, +20)` (0.5, 65, -779.5) · 퇴장 포탈 `(0, +26)` (r2.2) — 처치 전 잠김(`crying_obsidian`/`polished_blackstone`), 처치 후 개방(`glowstone`/`amethyst_block`).
- 대량 건축은 z 행 단위 `fill` 명령 1,889개(전투 시작 전 `ServerEvents.loaded` 에서 1회). `ServerEvents.loaded` 에서 미리 생성(표식 `rrpg_boss_void_arena_v2`),
  v1 표식(`rrpg_boss_void_arena_v1`)은 무시하고 재건(v1 잔재는 암반·공동 fill 로 전부 덮어씀). 이후 `isArenaBuilt` 검사로 재건 안 함. 3개 섬 지형·데이터·지도 텍스처는 **무변경**.

## 입장

- **입구 제단**: 시작의 섬 4구역 늪지 · 기존 균사체 보스 포탈(500, 38) **서쪽 13블록 (487, 38)** 에 서버가 지표를 찾아 자동 건설(수면이면 수면 높이에 돌 기둥으로 올림).
  - 제단 위에 **0.5초(10틱)** 서 있거나 **우클릭** → Lv.20 보스전 입장 (기본 난이도 **쉬움**). 같은 파티·16블록 안 인원 동반.
  - 입장료 없음 · BOMD 원본 아이템/드롭과 무관.
- **OP 명령어** (`/보이드` · `/RRPG보이드` · `/rrpg보이드`, 권한 2):
  - `입장 [쉬움|보통|어려움]` · `소환 [쉬움|보통|어려움]` · `나가기` · `정리` · `상태`

## 보스 스탯 · 난이도

보스 실제 속성(`MAX_HEALTH`·`ATTACK_DAMAGE`·`ARMOR` 4 · `KNOCKBACK_RESISTANCE` 10 · `FOLLOW_RANGE` 64 · 이동 0 고정)에 직접 덮어쓴다.
`raks_mobs` 가 `MAX_HEALTH` 상한을 1,000,000 으로 확장. 태그 `rrpg_boss` · `rrpg_boss_void`, `persistentData`: `raks_rpg_mob_level=20`, `raks_rpg_mob_kind='boss'`, 이름 `공허의 꽃`(바닐라 이름표 숨김 · RpgLevel 이름표).

| 난이도 | 입장 Lv | HP | ATK | 피해 배율 | 골드 | 보상 |
|---|---|---|---|---|---|---|
| 쉬움 (기본) | 15 | 5,000 | 7.5 | ×0.6 | 7,000원 | 강화석 4~6 (100%) · 마력 결정 1 (30%) · 성공률 보석 20% |
| 보통 | 20 | 9,000 | 12 | ×1.0 | 12,000원 | 강화석 8~12 (100%) · 마력 결정 1~2 (45%) · 성공률 보석 25% · 파괴 방지석 8% |
| 어려움 | 20 | 15,000 | 16 | ×1.35 | 20,000원 | 강화석 12~16 (100%) · 마력 결정 2~3 (80%) · 성공률 보석 50% · 파괴 방지석 18% |

- 파티 스케일(균사체와 동일식): HP ×1.00/1.45/1.85/2.25 (인원 추가 +0.40, 상한 3.00) · ATK ×1.0/1.1/1.2/1.3 (상한 1.6).
- **첫 처치 확정 보상**: 강화석 5 · 마력 결정 2 (`rrpg_boss_void_first_kill`).
- 처치 시 RpgLevel 경험치 2,640 자동 지급(rrpg_boss→rrpg 정규화). BOMD 원본 드롭·`soul_star`·경험치 구슬은 여전히 차단(아레나 내 `experience_orb` spawned 취소 추가).
- 시간 제한 6분 · 전원 이탈/전멸 시 보스 재정비 · 종료 후 60초 쿨다운 · 승리 시 4초 뒤 입장했던 자리로 복귀(80틱).

## 원본 BOMD 공격 패턴 → 텔레그래프/수직 빛기둥 동기화

`BomdVoidBridge.hitboxId()`(동기화 데이터 0~6)를 폴링해 원본 공격이 실제로 발동하는 그 순간 같은 위치·같은 타이밍으로 RaksFx 3D 예고를 보낸다. 피해는 BOMD 원본 로직이 그대로 처리.

| 원본 공격 (hitbox) | 원본 타이밍 | 렌더(RaksFx) |
|---|---|---|
| 가시 솟구침 Spike (1) | +10/+40/+70 틱 위치 확정 → +20틱(1.0초) 착탄 ×3 | 원형 r3.0 (`vb_circle` 1,000ms) → 착탄 순간 수직 빔(`vb_beam` 폭 1.55·높이 30·540ms) + 충격파(`vb_impact` 3.6) |
| 가시 파도 SpikeWave (3→4→5) | 반경 7/14/21 · 30/29/28틱 예고 | 원형 r+0.6 (1.4초) → 30틱 뒤 링 16방향 수직 빔(폭 0.85·높이 24) + 충격파 |
| 포자탄 Spore (6) | +45틱 발사 `spore_ball` → 착탄 시 30틱(1.5초) 뒤 폭발 | 발사 전 조준 원 r1.8(1.2초) · 착탄(`projectileImpacted`) 순간 원 r7.5(1.5초) + 링 16빔 + 충격파 |
| 꽃잎 칼날 Petal (2) | HP 50% 미만 전용 · +18/+42/+65 틱 3회 · 속도 0.9틱 | 직선 밴드 `vb_line`(반폭 1.5 · 반길이 8) 도달 시간 `dist/0.9` → 밴드 위 빔 5개(중심 ±4.5 ±7) |

색: 게이지는 가운데→바깥으로 차오르며 흰노랑(`0xFFF9D8`)→노랑(`0xFFD84A`)→주황(`0xFF8C1E`)→빨강(`0xFF2626`), 테두리는 황금 2중(`0xFFE9A0`/`0xFFF8D2`). 빔은 보라 광휘(`0xB36BFF`)→연보라(`0xE4C6FF`)→황금(`0xFFD45A`)→백열 코어(`0xFFF3C4`/`0xFFFFFF`) 4겹.

## 회복 패턴 제거 → 「공허 연속 포격」 대체

- 차단 ① `LivingHealEvent` 취소: `void_blossom`(태그 또는 클래스)에 대한 모든 회복을 `amount=0` + `canceled` → BOMD `CappedHeal`(전투 외 0.5/tick) 과 꽃봉오리 블록 회복(64틱마다 10) 모두 무효.
- 차단 ② 꽃봉오리/덩굴 즉시 제거: 매 2틱 아레나 8방향(반경 15 · `BlossomAction` 8기둥과 동일 좌표)의 `bosses_of_mass_destruction:void_blossom`·`vine_wall` 제거(±1 이웃 포함).
- 대체 발동: ① 꽃봉오리 발견 순간 ② HP 75% / 50% / 25% 마일스톤 ③ 2페이즈(HP 50% 이하) 유지 중 **17초(340틱)마다**.

| 발동 | 구성 | 예고 | 고정 | 간격 | 피해 |
|---|---|---|---|---|---|
| HP 75% | 조준 2 + 광역 6 = 8발 | 30틱(1.5초) | 착탄 10틱 전(0.5초) | 조준 5틱 · 광역 3틱 | 10 / 8 |
| HP 50% (2페이즈 진입) | 조준 3 + 광역 9 = 12발 | 28틱(1.4초) | 10틱 | 4 / 3 | 11 / 9 |
| 2페이즈 유지 | 조준 5 + 광역 9 = 14발 | 28틱 | 9틱 | 3 / 2 | 12 / 10 |
| HP 25% | 조준 5 + 광역 9 = 14발 | 26틱 | 8틱 | 3 / 2 | 12 / 10 |

- 피해 = 표 수치 × 난이도 배율 × 파티 배율. 타일은 정사각형 1:1 판정(`|dx|<half && |dz|<half`) — **타일 밖은 절대 안 맞는다**. 조준 타일은 고정 전까지 2틱마다 대상 위치 추적(`vbSquareKeyed`), 고정 시 `lock` 맥박.
- 착탄: 굵은 수직 빔(폭 `max(1.05, half×0.62)` ≤ 34) + 사각 충격파 + 화면 흔들림(조준 0.42 / 광역 0.30 · 150ms) + `raks_mobs:boss.slam`.
- HUD: 하단 왼쪽(기존 하단 중앙 HUD 위) 「N페이즈  공허 연속 포격  발사 n/전체  조준 n/전체  광역 n/전체」 + 진행 바. 1.4초 뒤 사라짐.

## 화면 연출

- 배너(하단 HUD 위 · 1페이즈 2.4초 / 2페이즈 3.2초 / 승리 4.2초) · 비네트 α≤0.20 · 화면 흔들림 ≤±1.6°.
- BOMD 자체 초록 보스바(이름 정확히 `공허의 꽃` / `Void Blossom`)만 `CustomizeGuiOverlayEvent$BossEventProgress` 에서 취소 → KubeJS 보스바 `rrpg_void:blossom`(「공허의 꽃  Lv.20」 보라색 notched_10)만 표시.
- 입구 제단·퇴장 포탈 위 RaksFx 포탈(`vb_pad`, `vb_exit`) 동기화 (서버가 20틱마다 제단 지표 y 전송).

## QA

- `python3 audit_qa/run_all.py` → **9/9 ALL PASS**
- `KJS_REPO=void_blossom_work/work_repo python3 void_blossom_qa/run_qa.py` → **242 checks ALL PASS**
  - 정적: 채널 `rpg:boss_void`, RaksFx 도형 번호 15~19 중복 없음, jar 내 `BomdVoidBridge`·`drawVb*`, BOMD 차단 파일 유지, 표지판 0기.
  - 서버(QuickJS 목): 아레나 v2(동굴 실루엣·천장 27·전투 r32·배리어 링 3200칸 빈틈 없음·결정 가시/이끼/포자꽃/발광 덩굴 구성·v1 잔재 청소·fill ≤32,768)/제단 생성 좌표·구성, 입장·속성·보스바, LivingHealEvent 취소, 꽃봉오리 제거, 75/50/25%·2페이즈·연속 포격 추적/고정/빔/피해/HUD, 원본 공격 5종 예고, 포자탄 착탄, 퇴장 포탈 잠금/개방, 보상·골드 7,000·복귀, OP 명령.
  - 클라(QuickJS 목): vb_* 매핑, HUD 문구·위치, 배너·비네트·흔들림, BOMD 보스바 숨김, 포탈 좌표.
