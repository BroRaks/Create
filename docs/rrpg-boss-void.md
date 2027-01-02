# 🌸 RRPG Lv.20 초반 보스 「공허의 꽃 (Void Blossom)」 — RRPG 보스 차원 연결

`Bosses of Mass Destruction (BOMD) 1.3.3` 의 식물 보스 `bosses_of_mass_destruction:void_blossom` 을
RRPG 보스 차원(`kubejs:rrpg_boss`)의 **Lv.20 초반 보스**로 연결한다. (2026-12-29 S2-C「코어 플라즈마 버스트」 사각 장판 · P2/T2 포탈 · 커스텀 연속 포격 삭제 · **BOMD 실제 가시 좌표 1:1 믹신 치환 + 원본 `+` 십자 숨김 + 빛기둥 제거** 반영 · 1.5.70 / 2026-12-30 **포자탄 SP-B「독성 균사 격자 타일」(15×15 1장 + 독 리터칭 v2) · 꽃잎 칼날 BL-B「크리스탈 블레이드 라인」(실제 ±20° 라인 1:1 예고 + 칼날 렌더 교체)** 반영)

## 구성 파일

| 파일 | 역할 |
|---|---|
| `startup_scripts/RpgBossVoid_Shared_v1.js` | `global.RpgBossVoid` — 보스·아레나·난이도·원본 공격 수치/좌표/도우미 (S2-C 사각 장판 반폭 포함) |
| `server_scripts/RpgBossVoid_Server_v1.js` | 아레나·입구 제단 자동 건설, 입장/퇴장 포탈, 보스 소환·속성, 회복 차단(유지), 원본 공격 hitbox 상태 기록(연출 없음), 보상, OP 입장 연동(`enterFromCommand`) |
| `client_scripts/RpgBossVoid_Client_v1.js` | `rpg:boss_void` 수신 → RaksFx `vb_*` 렌더(2페이즈·승리 연출), 배너·비네트(α≤0.20)·화면 흔들림(≤±1.6°), BOMD 초록 보스바 숨김, 포탈 동기화(P2 보스 포탈 · T2 마을↔1섬 관문 포탈) |
| `mods-src/raks_mobs/.../fx/RaksFx.java` · `RaksFxRenderer.java` | 공허의 꽃 `SHAPE_VB_CIRCLE 16`(사각 장판) · `BEAM 17` · `LINE 18`(BL-B) · `IMPACT 19` · `SHAPE_VB_SPORE 20`(포자탄 SP-B) · `IMPACT_VB_SPORE 21` · `SHAPE_VB_TRAIL 22`(BL-B 궤적) + `rampRisk`·`rampSporeB` · 포탈 스킨 `style('p2'/'t2')` · `MAX_EFFECTS = 4096`(1:1 타일 동시 ~1,250장 수용) |
| `mods-src/raks_mobs/.../fx/VoidBlossomFxHook.java` | 공허의 꽃 실제 좌표 1:1 치환 훅 — 인디케이터 3종 id → S2-C 사각 타일(반폭 0.5 · 1,000/1,500ms) · `addSpike` → 착탄 충격파(1.1 · 520ms) · 빛기둥 0 · **포자탄 SP-B 15×15 1장(`onSporeBallBurst` · 1.5초 창 `spore_indicator` 숨김만)** · **꽃잎 칼날 BL-B(`planBladeVolley`/`applyBladeLine` · 실제 라인 1:1 + 도달 시각 궤적)** |
| `mods-src/raks_mobs/.../mixin/VoidBlossomIndicatorMixin.java` · `VoidBlossomClientSpikeHandlerMixin.java` · `VoidBlossomSporeBallMixin.java` · `VoidBlossomPetalBladeRendererMixin.java` | (`client`) `ClientPacketListener.handleParticleEvent` HEAD → 원본 `+` 인디케이터 패킷 취소 · BOMD `VoidBlossomClientSpikeHandler.addSpike` HEAD → 실제 가시 좌표 충격파 · BOMD `SporeBallProjectile.handleEntityEvent(byte)5` HEAD → SP-B 15×15 1장 · BOMD `PetalBladeRenderer.render` HEAD → BL-B 크리스탈 칼날 렌더 교체 |
| `mods-src/raks_mobs/.../mixin/VoidBlossomBladeActionMixin.java` · `network/VoidBladeLinePayload.java` | (`main` — 전용 서버 적용) BOMD `BladeAction.lambda$perform$5` 의 `MathUtils.lineCallback` @Redirect → 실제 ±20° 라인으로 `raks_mobs:void_blade_line` 를 64블록 내 플레이어에 S2C 브로드캐스트 → 각 클라 `RaksFx.vbLine`/`vbTrail` (원본 lineCallback 그대로 수행) |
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
- **OP 입장 명령어**: `/rrpg보스 입장 식물 [쉬움|보통|어려움]` (권한 2 · `RpgBossSpore_Server_v1.js` 명령 트리에서 이 스크립트의 `enterFromCommand` 로 연결 · 인자 없으면 공허의 꽃 기본 난이도 `쉬움`)
- **입장 UI (`client_scripts/RpgBossVoidEntryUI_Client_v1.js`)**: 제단 위 0.5초/우클릭 → 서버 `rpg:boss_void_ui` 상태 수신 → **모노 다크 글래스**(2027-01-02 추가 4번 · 440×250 · `SCALE_COMPACT 0.78` · `assets/kubejs/textures/gui/boss_glass/` 9-slice · `hero_void.png` · `rawBlit` 블렌드 가드 · `rgb<4` 0 · 텍스처 없으면 fill 폴백) 창(`입장하기` → `rpg:boss_void_act { act:'enter', diff }`). 헤더 중앙 `공허의 꽃` 타이틀 + 에메랄드 다이아몬드/헤어라인. 공허의 꽃은 자체 UI 를 그대로 유지하며 「보스 던전」 보스 선택 탭에는 넣지 않는다.
  - 창 구성은 기존 그대로 — 히어로 `공허의 꽃`/`입장 레벨 : 15`/`공허의 꽃 동굴` · 난이도 탭 `쉬움/보통/어려움` · `제한 시간/파티 인원` 칩 · `내 레벨 Lv.N` · 보상 4종 그리드(호버 툴팁) · `상시 개방` · `파티 N인` + 상태(`입장 가능`/`전투 중`/`재정비 N초`/`레벨 부족`) · `닫기`/`파티 찾기`/`제한 시간 mm:ss`/`입장하기`.
  - ⏳ **재도전 쿨타임 버튼 내 카운트다운 (2027-01-01 · 추가 22번 → 버튼 안 통합)**: 서버 상태에 `cooldown`(초) · `cooldownMs`(남은 틱×50ms) · `cooldownTotalMs` 를 싣고, 클라는 쿨타임 동안 비활성 입장 버튼(`[재정비 중]` · `B_ENTER` x330 y200 w96 h32) **안 자체**에 모래시계 아이콘(골드 하이라이트 `goldHi` 8조각) + `재정비 중 · 42초 / 재정비 중 · 1분 05초` 카운트다운 + 하단 안쪽 2px 남은 비율 막대(트랙 `0x40FFFFFF` · 채움 골드)를 그린다(버튼 위 별도 배너 없음). 보상 패널 상태(`재정비 42초`)·재정비 띠(`재정비 중 · 42초 뒤 다시 도전할 수 있습니다`)도 같은 남은 ms 로 1초마다 갱신된다. 0초가 되면 `refresh` 1회로 서버와 해제 시각을 맞춘다.

## 보스 스탯 · 난이도

보스 실제 속성(`MAX_HEALTH`·`ATTACK_DAMAGE`·`ARMOR` **0** · `ARMOR_TOUGHNESS`=난이도별 RRPG 방어 8/12/18(+레이드 +2/인) · `KNOCKBACK_RESISTANCE` 10 · `FOLLOW_RANGE` 64 · 이동 0 고정)에 직접 덮어쓴다. 2027-01-01 방어 개편 — 보스 RRPG 방어는 `ARMOR_TOUGHNESS` 에 저장하고 같은 `def/(def+50)` 곡선으로 경감한다(바닐라 `ARMOR` 는 0으로 차단).
`raks_mobs` 가 `MAX_HEALTH` 상한을 1,000,000 으로 확장. 태그 `rrpg_boss` · `rrpg_boss_void`, `persistentData`: `raks_rpg_mob_level=20`, `raks_rpg_mob_kind='boss'`, 이름 `공허의 꽃`(바닐라 이름표 숨김 · RpgLevel 이름표).

| 난이도 | 입장 Lv | HP | ATK | 피해 배율 | 골드 | 보상 |
|---|---|---|---|---|---|---|
| 쉬움 (기본) | 15 | 5,000 | 7.5 | ×0.80 | 7,000원 | 강화석 4~6 (100%) · 마력 결정 1 (30%) · 성공률 보석 20% |
| 보통 | 20 | 7,500 | 14 | ×1.0 | 12,000원 | 강화석 8~12 (100%) · 마력 결정 1~2 (45%) · 성공률 보석 25% · 파괴 방지석 8% |
| 어려움 | 20 | 11,500 | 16 | ×1.50 | 20,000원 | 강화석 12~16 (100%) · 마력 결정 2~3 (80%) · 성공률 보석 50% · 파괴 방지석 18% |

- **RRPG 방어력(`armor` · 2027-01-01)**: 쉬움 **8**(`13.8%`) · 보통 **12**(`19.4%`) · 어려움 **18**(`26.5%`) · 레이드 인원 스케일 **+2/인**(2인 +2 · 4인 +6 · 8인 +14).
- **밸런스 조정(2027-01-01 방어 개편)**: 플레이어 방어 상승(def/(def+50))만큼 보스 공격·HP 재조정 — 1방 실피해/몇 방 컷은 `docs/rpg-balance.md` §7. HP 보통 9000→7500 · 어려움 15000→11500(방어로 늘어난 실효 체력 상쇄 = 기존 TTK 유지), 공격 쉬움 ×0.60→×0.80 · 보통 ATK 12→14 · 어려움 ×1.35→×1.50.

- **실제 피해 = ATK × 피해 배율(dmgMult) × 파티 공격력 배율(atkMult)** — `RpgBossVoid_Server_v1.js` `startFight` 가 이 셋을 **한 번만** 곱해 `FIGHT.atk` 로 두고, 그 값을 보스 `ATTACK_DAMAGE` 속성과 `vbMotionHit`(VB-2 ×1.0 · VB-3 ×0.9)이 함께 쓴다. 원작 BOMD 패턴(가시 · 가시 파도 · 포자탄 직격/폭발 · 꽃잎 칼날 · 가시 반사)도 전부 `ATTACK_DAMAGE` 속성값을 읽는다(2027-01-01 수정 — 이전에는 `dmgMult` 가 VB-2·VB-3 에만 적용돼 원작 패턴에 쉬움 배율이 빠졌다 — 2027-01-01 밸런스로 쉬움 dmgMult 0.60→0.80).
  | 난이도 | 1인 | 2인(×1.12) | 4인(×1.36) | VB-3(×0.9, 보통·어려움) |
  |---|---|---|---|---|
  | 쉬움 (ATK 7.5 × 0.80) | **6.0** | 6.72 | 8.16 | – (VB 비활성) |
  | 보통 (ATK 14 × 1.00) | 14 | 15.68 | 19.04 | 12.6 / 14.11 / 17.14 |
  | 어려움 (ATK 16 × 1.50) | 24.0 | 26.88 | 32.64 | 21.6 / 24.19 / 29.38 |
- 2인 이상에서 꽃잎 칼날 · 포자탄 직격(`thrown` 투사체)은 `RpgBossPartyScale` `beforeHurt` 보정에서 **제외**한다 — 원본 모드가 `owner.getAttributeValue(ATTACK_DAMAGE)`(이미 `atkMult` 포함)를 그대로 피해로 쓰므로, 예전에는 2인 기준 8.4 × 1.12 = 9.408 이중 곱셈이 됐다(2027-01-01 수정 · 포자탄 폭발은 `shield_piercing`/message_id `mob` 이라 원래 미적용).
- 포자탄 중독(독 140틱 · 1피해/25틱)과 「공허의 개화」 100,000 즉사 피해는 고정값이라 위 배율을 곱하지 않는다.
- 파티 스케일(균사체와 동일식): HP ×1.00/1.45/1.85/2.25 (인원 추가 +0.40, 상한 3.00) · ATK ×1.0/1.1/1.2/1.3 (상한 1.6) → 20틱마다 `RpgBossPartyScale` 표(HP ×1.65/2.30/2.95 · ATK ×1.12/1.24/1.36 · 방어 **+2/인** = 2인 +2 · 4인 +6 · 8인 +14)로 정규화. 레이드 방어 보정은 `ARMOR_TOUGHNESS` 에 더한다(2027-01-01).
- **첫 처치 확정 보상**: 강화석 5 · 마력 결정 2 (`rrpg_boss_void_first_kill`).
- 처치 시 RpgLevel 경험치 2,640 자동 지급(rrpg_boss→rrpg 정규화). BOMD 원본 드롭·`soul_star`·경험치 구슬은 여전히 차단(아레나 내 `experience_orb` spawned 취소 추가).
- 시간 제한 6분 · 전원 이탈/전멸 시 보스 재정비 · 종료 후 60초 쿨다운 · 승리 시 4초 뒤 입장했던 자리로 복귀(80틱).

## 원본 BOMD 공격 패턴 → 실제 좌표 1:1 S2-C 사각 장판·충격파 (raks_mobs 믹신 · 2026-12-29)

서버 스크립트는 예측 위치 연출을 보내지 않는다. `raks_mobs` 가 BOMD 1.3.3 이 실제로 브로드캐스트하는 **바닥 `+` 십자 인디케이터 패킷**과 **실제 가시 생성 좌표(`SpikeS2CPacket`)** 를 클라이언트에서 가로채, 그 좌표 그대로 원본 `+` 십자 파티클을 숨기고 S2-C「코어 플라즈마 버스트」 사각 장판·착탄 충격파를 1:1 로 띄운다. **빛기둥(`SHAPE_VB_BEAM`)은 그리지 않는다.** 피해는 BOMD 원본 로직이 그대로 처리한다.

| BOMD 1.3.3 원본 (디컴파일 확인) | 인디케이터 파티클 패킷(`ClientboundLevelParticlesPacket`) · 좌표 | 후킹 → S2-C 렌더 |
|---|---|---|
| `SpikeAction.placeSpikes` → `Spikes.placeRift(BlockPos up)` · `SpikeAction.indicatorDelay = 20` · riftTime 20틱 | `bosses_of_mass_destruction:void_blossom_spike_indicator` · `(up.x+0.5, up.y+0.1, up.z+0.5)` · 블록 반경 2.0 원(`buildBlockCircle(2.0)` 13칸) × placement 3회 | 패킷 취소(원본 `+` 숨김) → `vbCircle(x, floor(y), z, 0.5, 1000ms)` · 착탄은 `SpikeS2CPacket` → `VoidBlossomClientSpikeHandler.addSpike(groundPos)` 에서 `vbImpact(groundPos.x+0.5, groundPos.y+1, groundPos.z+0.5, 1.1, 520ms)` |
| `SpikeWaveAction.placeRifts` → 같은 `Spikes.placeRift` · `SpikeWaveAction.indicatorDelay = 30` · riftTime 30틱 | `bosses_of_mass_destruction:void_blossom_spike_wave_indicator` · 반경 7/14/21 링 블록 전부(149/464/760칸) · 같은 좌표식 | 패킷 취소 → `vbCircle(…, 0.5, 1500ms)` · 착탄(같은 시점 `SpikeS2CPacket` → `addSpike`) → `vbImpact(…, 1.1, 520ms)` |
| `SporeBallProjectile.doExplosion` → `RiftBurst.placeRift(BlockPos up)` · `SporeBallProjectile.explosionDelay = 30` · riftTime 30틱 | `bosses_of_mass_destruction:spore_indicator` · 반경 7 원(`buildBlockCircle(7.0)` 149칸) | (**2026-12-30 SP-B**) `handleEntityEvent(byte)5` HEAD → `onSporeBallBurst` — `vbSpore(중심, 7.5, 1,500ms)` 1장 + `vbSporeImpact(중심, 7.5, 520ms, delay 1,500ms)` 1장 · 그 1.5초 창 spore_indicator 149패킷은 원본 `+` 숨김만(1×1 타일 0) |
| 꽃잎 칼날 `BladeAction` · `PetalBladeProjectile` | 바닥 인디케이터 없음(투사체 비행) · +28/+52/+75틱에 `lambda$perform$5` → `lineCallback(lineStart, lineEnd, 11, …)` | (**2026-12-30 BL-B**) `lineCallback` @Redirect → `raks_mobs:void_blade_line` S2C → 각 클라 `vbLine(중심, 1.5, 8.0, 실제 ang, dur=도달시간)` + `vbTrail(220ms, delay=도달시간)` · 투사체 렌더는 `PetalBladeRenderer.render` HEAD → `RaksFxRenderer.drawPetalBlade` (크리스탈 검신) |

- **원본 `+` 숨김**: `VoidBlossomIndicatorMixin` 이 바닐라 `ClientPacketListener.handleParticleEvent(ClientboundLevelParticlesPacket)` HEAD 에서 인디케이터 3종 id 를 확인 → `VoidBlossomFxHook.onIndicatorPacket()` 이 S2-C 를 띄우고 `ci.cancel()` 로 원본 파티클 패킷을 취소한다(다른 파티클은 그대로 통과). 세 파티클 타입은 공허의 꽃 전용이다.
- **실제 가시 좌표 1:1**: 인디케이터 패킷 좌표는 `up` 블록(피해 AABB = 그 1×1 블록 · `new AABB(up).inflate(0,4,0)`)의 중심 +0.1 이다. 반폭 `0.5` 사각 타일 = 정확히 그 블록 1×1, 높이는 `f.y = floor(y) = up.y` → RaksFx 바닥 쿼드가 `up.y+0.10` 에 그려져 원본 `+` 파티클과 같은 높이(바닥 윗면 +0.1)에 깔린다. `SpikeS2CPacket` 의 `BlockPos` 는 `up.below()`(바닥 블록)이므로 충격파 높이는 `groundPos.y+1 = up.y`.
- **`VoidBlossomClientSpikeHandlerMixin`** 이 BOMD 클라이언트 `VoidBlossomClientSpikeHandler.addSpike(BlockPos)` HEAD 를 후킹해 실제 가시가 솟는 순간·좌표에 착탄 사각 충격파를 띄운다(가시·파동). 포자 폭발은 `SpikeS2CPacket` 이 없어 riftTime 1,500ms 지연으로 맞춘다.
- **`RaksFx.MAX_EFFECTS` 192 → 4096**: 파도 링 한 번에 760장(동시 ~1,250장)이 겹쳐도 잘리지 않게 상한 확장(`addVb`·`trimEffects` 공용 상수).
- **빛기둥 전면 제거**: 서버 `fxVbBeam`·`fxVbLine`·`scheduleSpikeStrikes`·`schedulePetalStrikes`·`onWaveHitbox`·`trackSporeBall`·`tickProjectiles`·`snapZone` 삭제. `syncOriginalAttack()` 은 hitbox 상태 기록만 남긴다. 2페이즈·승리 연출의 `fxVbCircle`/`fxVbImpact` 만 유지하며, 아레나 바닥 윗면이 `AY+1`(65.0)이므로 그 높이(`FX_FLOOR_Y = AY + 1`)로 보낸다(기존 `AY` 는 바닥 블록 속에 묻혔다).
- **S2-C 사각 장판 텍스처 4종**(`assets/raks_mobs/textures/fx/`): `vb_telegraph_zone.png`(512²) · `vb_telegraph_ring.png`(512²) · `vb_impact_wave.png`(512²) · `vb_telegraph_line.png`(512×96) + 합성용 `vb_plate.png`(64², v3 make_plate) — 전부 흰 RGB + 알파 마스크(CC0 1.0 · `/workspace/void_vfx_s2v3_work/textures_square_v3/S2C_coreplasma/`) .
- **v3 합성 공식**: 존 = 어두운 판(`vb_plate`, 0x07040C·195) → `ring`(S, VB_GOLD·252) → `zone`(fr = 0.90S·(1−(1−t)²), 위험도 색 0.68+0.28t) → 선단 `ring`(흰 55% 혼합·225) → 중심 표식(`vb_plate`, 0.07S). 충격파 = `impact_square_wave`(VB_VIOLET, a×0.95) → `ring` 0.97배(0xFFF0C8, a×1.15) → 코어 `vb_plate`(0xFFF3C4, a×0.85) · 어두운 판 없음. 직선 = `line` 골드 전체 → 연금 0.88/0.965 → 차오르는 게이지(plate+line) — `telegraph_line` 은 u=길이·v=폭 매핑. 중심은 블록 격자에 스냅(RaksFx `vbCircle`: `round(x−0.5)+0.5` — 블록 중심 입력은 그대로 유지). 기존 원형 `telegraph_*` 4장과 `ringBand` 는 다른 보스용으로 그대로 보존.
- 색: 게이지는 가운데→바깥으로 차오르며 흰노랑(`0xFFF9D8`)→노랑(`0xFFD84A`)→주황(`0xFF8C1E`)→빨강(`0xFF2626`), 테두리는 황금 크리스탈 프레임(`0xFFE9A0`/`0xFFF8D2`). (빔 렌더러는 다른 곳에서 쓰지 않도록 호출 0.)

### 2026-12-30 포자탄 SP-B「독성 균사 격자 타일」 · 꽃잎 칼날 BL-B「크리스탈 블레이드 라인」

- **포자탄 SP-B** (형락님 `[SP-B 반영]` · 시안 `void_spore_s2c_work` + “안에 그림 좀더 독느낌으로” 독 리터칭 v2 `void_spb_blb_work`):
  - `VoidBlossomSporeBallMixin` (`SporeBallProjectile.handleEntityEvent(B)V` HEAD, client) → `id==5` 일 때 중심 = `blockPosition+0.5` · `floorY = blockPosition.getY()` → `RaksFx.vbSpore(중심, 7.5, 1,500ms)` 1장(15×15 = 반경 7 원 149칸 외접 · 블록 격자 스냅) + `vbSporeImpact(중심, 7.5, 520ms, delay 1,500ms)` 1장.
  - 착탄 직후 1,900ms 창(`SPORE_WINDOW_NS`, riftTime 1,500ms + 여유 400ms) 안 반폭 8.5 범위의 `spore_indicator` 패킷은 `applyIndicator` 가 `true` 반환(원본 `+` 숨김만 · 개별 1×1 타일 0장). 창 밖/만료 패킷은 기존 S2-C 1×1 폴백(안전망).
  - `drawVbSpore`: 어두운 판(0x07040C·195) → 균사 프레임(`SPB_NEON 0x7DFF9E`·245) → 독 웅덩이 격자 `zone`(fr = 0.90S·(1−(1−t)²), `rampSporeB` 에메랄드→라임→연두→밝은 라임, 0.70+0.26t) → 중심 보라 농축 독 해골 웅덩이 `pool`(0.52fr · `SPB_VIOLET 0x9B52FF` · 0.62+0.30t) → 선단 밝은 프레임(흰 40% 혼합·225).
  - `drawVbSporeImpact`: `vb_spore_impact`(독 방울 16·포자 구름 12·사각 파편 26 베이크 · `SPB_TOXIC 0x7AFF3C`) → 안쪽 2차 파면(0.78배 · `SPB_LIME`) → 프레임 0.97배(`SPB_VIOLET_HI`) → 물결 링(`ringBand` TEX_RING) → 코어(`SPB_CORE`) → **사각 블록 파편 26개**(3D 큐브 · `drawVbSporeShards`, 독 라임/보라 교차, 포물선).
  - **텍스처 v2 리터칭**: `vb_spore_zone.png`(512²) — 5×5 격자에 맞춘 끓는 독 웅덩이 20개(밝은 끓는 경계·깊이 층·기포·터지는 기포 6+), 굵은 균사 격자와 마디·굴곡 가지(혈관), 포자 점 78, 중앙 농축 웅덩이 + 독 해골&교차뼈(눈·코·이빨 구멍 뚫음). `vb_spore_pool.png`(256²) — 보라 발광 해골&교차뼈 + 끓는 웅덩이 + 기포 테두리(낮은 바탕 알파로 뒤 초록이 비치는 보라-라임 이중 톤). `vb_spore_frame.png`·`vb_spore_impact.png` 는 기존 SP-B 그대로. 외곽 frame 톤·실루엣 유지.
- **꽃잎 칼날 BL-B** (형락님 `[BL-B 반영]` · `blade_vfx_work`):
  - `VoidBlossomBladeActionMixin`(main mixins — 전용 서버 적용) `@Redirect` `lambda$perform$5(LivingEntity)V` 안 `MathUtils.lineCallback(...)` → 원본 호출은 그대로 하고, `planBladeVolley` 로 중심·바닥 높이(대상 AABB 중심 − 0.9 + 0.05 floor)·방향(`atan2(hdz,hdx) − π/2`, rectQuad 길이축 = (−sin,cos))·도달 시간(`dist(중심, 보스눈+1) / 0.9블록/틱 × 50ms`)을 계산 → `PacketDistributor.sendToPlayersNear(ServerLevel, null, 중심, 64블록, VoidBladeLinePayload)`.
  - `VoidBladeLinePayload`(`raks_mobs:void_blade_line`, 8 doubles) — `RaksMobs.registerPayloads` 에 playToClient 등록(FishShowPayload 유지). 각 클라 `VoidBlossomFxHook.applyBladeLine` → `RaksFx.vbLine(cx, floorY, cz, 1.5, 8.0, ang, flightMs, 0)` + `RaksFx.vbTrail(…, 220ms, delay=flightMs)`.
  - `drawVbLine` 개정: 차징하며 폭 3.0→1.3블록 수축(`hw×(1−0.56·shr)` · shr=`sstep(0.45,1,t)·t^1.8`) · 백열 코어 채널(0.52/0.17/0.06 halfW) · `vb_telegraph_line.png` 을 BL-B `telegraph_line.png`(512×96 · 2겹 레일·96° 클램프·중앙 크리스탈 검신·룬 다이아 3기)으로 교체.
  - `SHAPE_VB_TRAIL 22` — `drawVbTrail`: 늘어난 잔상 밴드(`vb_blade_trail.png` · `BLB_VIOLET 0xB98CFF` / `BLB_CRYSTAL 0xD9C8FF`) + 백열 코어 궤적 + **가로 크리스탈 파편 30개**(`TEX_LV5_CRYSTAL` camQuad · 밴드 길이를 따라 위·옆으로 튀어 오름).
  - `VoidBlossomPetalBladeRendererMixin`(client) — `PetalBladeRenderer.render(PetalBladeProjectile, …)` HEAD → `RaksFxRenderer.drawPetalBlade(poseStack, buffer, entity, partialTicks)` (비행 방향을 카메라 평면에 투영한 각도로 광휘 보라→크리스탈 검신→백열 코어→잔상 꼬리) 성공 시 `ci.cancel()`. 자매 렌더러 `PetalBladeParticleRenderer` 는 유지.
  - S2-C 가시 장판(`vbCircle`·`drawVbCircle`·`drawVbImpact`·`drawVbBeam`·`onSpikeBurst`)과 `RpgBossVoid_Server_v1.js` 서버 로직은 무변경. `build.py` 컴파일 클래스패스에 `BOMD-NeoForge-1.21-1.3.3.jar`·`CerbonsAPI-NeoForge-1.21-1.3.0.jar` 추가(믹신이 BOMD 타입을 직접 참조).

### 2026-12-31 같은 패턴 통짜 묶음 — 1×1 타일 N장 → 통짜 1장 (형락님 "한칸한칸 네모 → 같은 패턴이면 묶어서 하나로")

- **취지**: 바닥 장판이 블록 1칸마다 따로 그려져 한칸한칸 네모(체커보드)로 보이던 것을, 같은 패턴·같은 타이밍의 연속 칸을 **통짜 1장**(매끈한 그라데이션 채움 + 1:1 바깥 경계 + 차징 진행)으로 합친다. **판정(1블록=1셀 · 서버 피해 공식)은 100% 그대로** — 렌더링만 바뀐다.
- **VB-2 꽃잎 앞강타 3×5**: `fxVbCircle(0.5)` 15장 → `fxVbRect(중심, 반폭 X 2.5 · Z 1.5, 1,450ms)` **통짜 1장**(`SHAPE_VB_RECT 29`) · 착탄도 15장 → `fxVbRectImpact` **1장**(`IMPACT_VB_RECT 31`). 경계 = 칸 합집합 그대로 3.0 × 5.0블록.
- **VB-3 포자 난사 3×3 ×4곳**: `fxVbCircle(0.5)` 36장 → `fxVbRect(반폭 1.5, 반폭 1.5, 착탄 틱×50ms)` **4장** · 착탄 36장 → `fxVbRectImpact` 4장. 경계 각 3.0 × 3.0블록.
- **원작 BOMD 인디케이터/착탄 군집**(`VoidBlossomFxHook`): 한 틱에 몰려오는 같은 종류·같은 높이 패킷을 **80ms 디바운스** 창에서 모아 `RaksFx.vbMergedTele / vbMergedImpact`(`SHAPE_VB_MERGED 32` / `IMPACT_VB_MERGED 33`)로 **셀 합집합 통짜 1장**.
  - `SpikeAction` 가시 13패킷(block circle r2.0 · 3 placement 각각) → 13장 → **1장** · `SpikeS2CPacket → addSpike` 착탄 13겹 → **1장**.
  - `SpikeWaveAction` 가시 파도 149 / 464 / 760패킷 → 각 단계 **1장** · 착탄 149/464/760겹 → **1장**.
  - `spore_indicator` 창 밖 폴백 149패킷 → 통짜 1장 + 1,500ms 지연 통짜 충격파 1장. 창 안(SP-B 15×15 1장)은 예전처럼 `+` 숨김만.
  - 원본 `+` 취소(`ci.cancel`) · `SpikeS2CPacket` 처리 · 데미지 틱·범위 무변경. `RaksFxRenderer.render()` 가 매 프레임 `VoidBlossomFxHook.flushPending(now)` 로 창이 지난 군집을 합쳐 띄운다(디바운스 80ms ≈ 1.6틱).
- **렌더러**: `ExactTileGrid.mergeRects`(탐욕 사각형 병합 · 겹침 0) + `boundaryRuns`(합집합 외곽만 직선 구간 병합 · 내부 1×1 격자 0). `drawVbRect` = 어두운 판 → 황금 크리스탈 프레임(정확히 판정 경계) + 모서리 핀 → 가운데→바깥 위험도 그라데이션(`rampRisk`) → 진행 선단 밝은 프레임 → 중심 표식. `drawVbCluster` = 군집 중심 밝은 방사형 그라데이션 + 외곽선(황금→임박 백열).
- **VB-1 공허의 개화**: 이미 66×66 통짜 격자(`SHAPE_VB_WIPE`) + 6×6 성소 1장(`SHAPE_VB_SAFE`) — 1×1 분할 없음 그대로. **BL-B** `vbLine`/`vbTrail` = 이미 라인 1장씩. **SP-B** `vbSpore` = 이미 15×15 1장.
- **검증**: `boss_merged_aoe_qa/verify.py`(MergedProbe 36/36 · jar 보존 · JS 정적) · `raks_boss_motion_qa` 49/49 · `audit_qa/run_all.py` 9/9. Before/After 프리뷰 = `/workspace/downloads/boss_merged_aoe_preview.png`.

## ⏱️ 난이도별 패턴 발동 시간 단축 (2026-12-31)

형락님 지시: *"보통이랑 어려움은 패턴 발동시간 조금씩 더빠르게해"* — `RpgBossVoid_Shared_v1.js` 의 `PATTERN_TIME_SCALE` · `scalePatternTicks` 를 `RpgBossVoid_Server_v1.js` 가 적용해 **VB-2·VB-3의 쿨타임 · 전투 시작 유예 · 유휴 틱당 발동 확률**만 난이도별로 단축한다.

- **쉬움 = ×1.00 (100% 현행 유지)** · **보통 = ×0.85 (−15%)** · **어려움 = ×0.72 (−28%)** · 최소 하한 `PATTERN_MIN_TICKS = 60틱`(3.0초)
- **무변경(1:1 싱크 보존)**: GeckoLib 모션 클립 길이(VB-1 180 · VB-2 64 · VB-3 80틱)와 예고→착탄 틱(VB-2 29틱 = 1,450ms · VB-3 발사 20/32/44/56 · 착탄 40/52/64/76틱) — `void_blossom_extra.animation.json` 키프레임(1.45s 강타 · 1.0/1.6/2.2/2.8s 반동 · 6.0s 폭발)과 1:1 이라서 손대지 않는다. `DIFFS.normal/hard.motions` 의 쿨 값(240/180 · 280/220 · 180/140 · 220/180틱)은 **기준값**으로 남기고 서버가 배율로 환산한다.
- **VB-1 공허의 개화(2페 전멸기) = 120틱(6.0초) 그대로** — 1회성 페이즈 전환의 쿨타임은 없고, 6×6 성소까지 이동할 시간 + `raks_bloom_coil` 폭발 키프레임 6.0s·무적 120틱 판정(VB_WIPE_DUR_TICKS) 유지.
- **원작 BOMD AI 자체 공격 틱은 무변경**(모드 소스·jar 미수정) — 단축 대상은 우리 커스텀 패턴의 발동 간격·전투 템포뿐이다.

| 항목 | 쉬움 (현행 유지) | 보통 Before → After | 어려움 Before → After |
|---|---|---|---|
| VB-2 꽃잎 앞강타 쿨 (일반 / 분노) | 미발동 (0%) | 240→**204틱** (10.2초) / 180→**153틱** (7.65초) | 180→**130틱** (6.5초) / 140→**101틱** (5.05초) |
| VB-3 포자 난사 쿨 (일반 / 분노) | 미발동 (0%) | 280→**238틱** (11.9초) / 220→**187틱** (9.35초) | 220→**158틱** (7.9초) / 180→**130틱** (6.5초) |
| 전투 시작 유예 (VB-2·VB-3) | 100틱 (5.0초 · 발동 0%) | 100 → **85틱** (4.25초) | 100 → **72틱** (3.6초) |
| 유휴 틱당 전용 모션 확률 | – (쉬움 0%) | 0.20 → **0.24** (평균 대기 5.0 → 4.2틱) | 0.20 → **0.28** (5.0 → 3.6틱) |
| VB-1 공허의 개화 충전→폭발 | 120틱 (6.0초) | 무변경 6.0초 | 무변경 6.0초 |
| VB-2 예고→착탄 | – | 1,450ms (29틱) 무변경 | 1,450ms (29틱) 무변경 |
| VB-3 발사 / 착탄 틱 | – | 20/32/44/56 · 40/52/64/76틱 무변경 | 20/32/44/56 · 40/52/64/76틱 무변경 |
| 모션 클립 길이 (GeckoLib) | 180/64/80틱 | 무변경 | 무변경 |
| 원작 BOMD AI 공격 틱 | 무변경 | 무변경 | 무변경 |

- 구현: Shared `PATTERN_TIME_SCALE = { easy: 1.0, normal: 0.85, hard: 0.72 }` · PATTERN_MIN_TICKS 60 · `scalePatternTicks(diff, ticks)`(반올림 후 하한 60틱 클램프). Server 적용 지점 = `vbMotionCooldownOf` · `tryStartVoidMotion` 유예(`S.scalePatternTicks(f.diff, VB_MOTION_GRACE)`) · `vbMotionChanceOf`(`VB_MOTION_CHANCE_BY_DIFF` easy 0.20 / normal 0.24 / hard 0.28)
- 검증: `boss_tempo_qa/verify.py` → **22/22 ALL PASS** (QuickJS 실행 — 위 Before→After 전 수치 + 쉬움 100% 보존 단정)
- ※ startup 파일(`RpgBossVoid_Shared_v1.js`)이 바뀌어 서버 재시작(+ 클라 재접속 시 startup 동기화) 필요.

## 회복 패턴 차단(유지) · 커스텀 연속 포격 삭제 (2026-12-29)

- 차단 ① `LivingHealEvent` 취소: `void_blossom`(태그 또는 클래스)에 대한 모든 회복을 `amount=0` + `canceled` → BOMD `CappedHeal`(전투 외 0.5/tick) 과 꽃봉오리 블록 회복(64틱마다 10) 모두 무효. **현 상태 유지(원복 안 함).**
- 차단 ② 꽃봉오리/덩굴 즉시 제거: 매 2틱 아레나 8방향(반경 15 · `BlossomAction` 8기둥과 동일 좌표)의 `bosses_of_mass_destruction:void_blossom`·`vine_wall` 제거(±1 이웃 포함).
- **커스텀 연속 포격 패턴 (HP 75/50/25% · 17초 주기 · 사각 타일 추적/고정 · 연속 수직 빔 · 하단 HUD) 전면 삭제** — `RpgBossVoid_Shared/Server/Client` 의 `BARRAGE`·`startBarrage`·`tickBarrage`·`drawBarrage`·`lockVb`·`vb_square`·`FIGHT.barrage` 및 RaksFx `SHAPE_VB_SQUARE`/`vbSquare`/`vbSquareKeyed`/`drawVbSquare` 제거. 보스는 BOMD 기본 패턴 4종만 사용하고, HP 50% 이하에서 2페이즈 배너·연출(폭발 링·빔·흔들림)만 1회 발동한다.

## 화면 연출

- 배너(하단 HUD 위 · 1페이즈 2.4초 / 2페이즈 3.2초 / 승리 4.2초) · 비네트 α≤0.20 · 화면 흔들림 ≤±1.6°.
- BOMD 자체 초록 보스바(이름 정확히 `공허의 꽃` / `Void Blossom`)만 `CustomizeGuiOverlayEvent$BossEventProgress` 에서 취소 → KubeJS 보스바 `rrpg_void:blossom`(「공허의 꽃  Lv.20」 보라색 notched_10)만 표시.
- 입구 제단·퇴장 포탈 위 RaksFx 포탈(`vb_pad`, `vb_exit`) 동기화 (서버가 20틱마다 제단 지표 y 전송) — **P2「아케인 볼텍스」** 스킨(`portal_p2_vortex/ring/halo/column/mote.png`, style `'p2'`). 늪지 군주 퇴장 포탈(`boss_exit*`)도 같은 보스 포탈 P2 스킨을 쓴다.
- **마을↔1섬 관문 포탈 = T2「사이언 하이퍼드라이브」** (`portal_t2_*.png`, style `'t2'`) — 클라 `syncRrpgGatePortals` 가 `kubejs:rrpg` 차원에서 마을 동쪽 출발 포탈(-971.5, 65, 540.5 · r1.9 · h3.6)과 시작의 섬 관문(-496.5, 68, 269.5 · 아치 반폭에 맞춘 r · h3.6)을 매 틱 등록. `RaksFx.setPortal(id, dim, x, y, z, r, h, style)` 8인자 오버로드 — 기본 세트(5장 `portal_*`)는 그대로 보존.

## QA

- `python3 audit_qa/run_all.py` → **9/9 ALL PASS**
- 2026-12-29 S2-C·P2·T2·연속 포격 삭제 검증: `void_s2c_p2_t2_apply_work/qa/` 하네스(Java `FxHarness` 사각 quad UV·노멀·정점 수 / QuickJS 서버·클라 시나리오 / jar 클래스·리소스 보존 비교).
- 2026-12-29 실제 좌표 1:1 · 원본 `+` 숨김 · 빛기둥 제거 검증: `vb_actual_1to1_work/qa/` 하네스(`HookHarness` — 인디케이터 3종 id·좌표·높이·지속/지연·`addSpike` 1:1·빛기둥 0·`MAX_EFFECTS` 4096 / `verify.py` — jar 보존·`@Mixin` 바이트코드·서버 JS 예측 연출 0 + QuickJS).
- 2026-12-30 SP-B · BL-B 검증: `void_spb_blb_work/qa/verify.py` → **ALL PASS (172 checks)** — jar 보존(클래스 76→80 · 리소스 342→347 · 변경은 대상 파일만) · 텍스처 규격/동일성 · ASM `MixinCheckV2`(5개 믹신 `@Mixin`/`@Inject`/`@Redirect`/`@Shadow` + 핸들러 디스크립터 정확 일치) · BOMD 1.3.3 실물 jar `javap` 대상 확인 · `HookHarness` 60/60(SP-B 15×15·1.5초 창 숨김·폴백·BL-B 실제 라인 방향/도달 시간/궤적 지연·S2-C 무변경·clamp·MAX_EFFECTS) · `RodTipScreenNdcTest` 3632/0 · `RodTipSkyFixTest` 3596/0 · `audit_qa/run_all.py` ALL PASS 9/9.
- ※ 인게임 실기 미검증: SP-B 15×15 장판·독 해골 웅덩이·독 폭발(파편 26) · BL-B 라인 예고/수축/궤적/크리스탈 칼날 렌더가 실제 클라에서 보이는지는 서버 접속 후 확인 필요.

## 보스 패턴 바닥 장판 3규칙 — 주황(주의 경고) → 빨강(곧 공격) (2027-01-02)

형락님 확정: "주황색은 주의경고 단계 · 빨강은 곧 공격 · 색이 점차 바뀌어야 한다 · 차징형은 안쪽부터 차오르면서 차있는 양에 따라 주황·빨강 · 바로 때리는 건 바로 빨강".
- `RaksFxRenderer` 공용 램프 `rampWarn(t)`: 0.0 `#FF9A2E`(주황) → 1.0 `#FF2420`(빨강) 연속 보간(중간 점프 0). `warnColor(f, t)` = 예고 ≤300ms(즉시 공격)면 `IMMEDIATE_RED #FF2A22` 고정.
- ① 즉시 공격(예고 0 또는 ≤300ms): 처음부터 빨강 — Cataclysm tick 2~5(100~250ms) · BL-B 꽃잎 칼날 260ms 비행.
- ② 즉발형: 전체 판정 영역이 한 번에 깔리고 시간 진행도에 따라 주황 → 빨강 — Cataclysm 8종 `exactTele`, 공허 원작 가시/파도 군집(`vbMergedTele`), 강철 기사 내려찍기·발구르기 예고(`V_SLAM_TELE`·`V_STOMP_TELE`).
- ③ 차징형: 전체 판정 테두리 먼저 + 안쪽→바깥 차오름 + 차오른 양(진행도)에 따라 주황 → 빨강 — 공허의 개화 `vbWipe`(6초) · VB-2 3×5 `vbRect` · VB-3 3×3 `vbRect` · 포자탄 15×15 `vbSpore` · BL-B `vbLine` · KN-1 돌진 `V_RUSH_TELE` · KN-2 도약 `V_LEAP_TELE` · 사각 타일 `SHAPE_SQUARE`(드래곤·포자) · 원형/링/부채꼴/직선 레거시. `drawSquareTile` 의 조여드는 게이지(S→0.1S)는 안쪽→바깥 차오름으로 교체.
- 보존: 착탄 섬광(impact) 색 · 안전 구역(청록) · 약점 표시(에메랄드/시안) · 통짜 1장 묶음(`f50734a`) · KN-3/KN-4·원작 360° 바닥 장판 제거(`58c524a`) · 판정·수치·모션·타이밍 100% 무변경(렌더 색/채움만).
- 파일: `mods-src/raks_mobs/.../client/fx/RaksFxRenderer.java` · `pack/mods/raks_mobs-1.0.0.jar` 재빌드(변경 클래스 1개). KubeJS 서버/클라 스크립트 무변경.
- 검증: `boss_telegraph_3rules_qa/verify.py` → ALL PASS (JVM 실측 70/70 · 기존 MergedProbe 36/36 회귀 · `audit_qa/run_all.py` 9/9) · 프리뷰 `downloads/boss_telegraph_3rules_preview.png`.
