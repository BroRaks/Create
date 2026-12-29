# 🌸 RRPG Lv.20 초반 보스 「공허의 꽃 (Void Blossom)」 — RRPG 보스 차원 연결

`Bosses of Mass Destruction (BOMD) 1.3.3` 의 식물 보스 `bosses_of_mass_destruction:void_blossom` 을
RRPG 보스 차원(`kubejs:rrpg_boss`)의 **Lv.20 초반 보스**로 연결한다. (2026-12-29 S2-C「코어 플라즈마 버스트」 사각 장판 · P2/T2 포탈 · 커스텀 연속 포격 삭제 · **BOMD 실제 가시 좌표 1:1 믹신 치환 + 원본 `+` 십자 숨김 + 빛기둥 제거** 반영 · 1.5.70)

## 구성 파일

| 파일 | 역할 |
|---|---|
| `startup_scripts/RpgBossVoid_Shared_v1.js` | `global.RpgBossVoid` — 보스·아레나·난이도·원본 공격 수치/좌표/도우미 (S2-C 사각 장판 반폭 포함) |
| `server_scripts/RpgBossVoid_Server_v1.js` | 아레나·입구 제단 자동 건설, 입장/퇴장 포탈, 보스 소환·속성, 회복 차단(유지), 원본 공격 hitbox 상태 기록(연출 없음), 보상, OP 입장 연동(`enterFromCommand`) |
| `client_scripts/RpgBossVoid_Client_v1.js` | `rpg:boss_void` 수신 → RaksFx `vb_*` 렌더(2페이즈·승리 연출), 배너·비네트(α≤0.20)·화면 흔들림(≤±1.6°), BOMD 초록 보스바 숨김, 포탈 동기화(P2 보스 포탈 · T2 마을↔1섬 관문 포탈) |
| `mods-src/raks_mobs/.../fx/RaksFx.java` · `RaksFxRenderer.java` | 공허의 꽃 `SHAPE_VB_CIRCLE 16`(사각 장판) · `BEAM 17` · `LINE 18` · `IMPACT 19` + `rampRisk` · 포탈 스킨 `style('p2'/'t2')` · `MAX_EFFECTS = 4096`(1:1 타일 동시 ~1,250장 수용) |
| `mods-src/raks_mobs/.../fx/VoidBlossomFxHook.java` | 공허의 꽃 실제 좌표 1:1 치환 훅 — 인디케이터 3종 id → S2-C 사각 타일(반폭 0.5 · 1,000/1,500ms) · `addSpike` → 착탄 충격파(1.1 · 520ms) · 빛기둥 0 |
| `mods-src/raks_mobs/.../mixin/VoidBlossomIndicatorMixin.java` · `VoidBlossomClientSpikeHandlerMixin.java` | (`client`) `ClientPacketListener.handleParticleEvent` HEAD → 원본 `+` 인디케이터 패킷 취소 · BOMD `VoidBlossomClientSpikeHandler.addSpike` HEAD → 실제 가시 좌표 충격파 |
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

## 원본 BOMD 공격 패턴 → 실제 좌표 1:1 S2-C 사각 장판·충격파 (raks_mobs 믹신 · 2026-12-29)

서버 스크립트는 예측 위치 연출을 보내지 않는다. `raks_mobs` 가 BOMD 1.3.3 이 실제로 브로드캐스트하는 **바닥 `+` 십자 인디케이터 패킷**과 **실제 가시 생성 좌표(`SpikeS2CPacket`)** 를 클라이언트에서 가로채, 그 좌표 그대로 원본 `+` 십자 파티클을 숨기고 S2-C「코어 플라즈마 버스트」 사각 장판·착탄 충격파를 1:1 로 띄운다. **빛기둥(`SHAPE_VB_BEAM`)은 그리지 않는다.** 피해는 BOMD 원본 로직이 그대로 처리한다.

| BOMD 1.3.3 원본 (디컴파일 확인) | 인디케이터 파티클 패킷(`ClientboundLevelParticlesPacket`) · 좌표 | 후킹 → S2-C 렌더 |
|---|---|---|
| `SpikeAction.placeSpikes` → `Spikes.placeRift(BlockPos up)` · `SpikeAction.indicatorDelay = 20` · riftTime 20틱 | `bosses_of_mass_destruction:void_blossom_spike_indicator` · `(up.x+0.5, up.y+0.1, up.z+0.5)` · 블록 반경 2.0 원(`buildBlockCircle(2.0)` 13칸) × placement 3회 | 패킷 취소(원본 `+` 숨김) → `vbCircle(x, floor(y), z, 0.5, 1000ms)` · 착탄은 `SpikeS2CPacket` → `VoidBlossomClientSpikeHandler.addSpike(groundPos)` 에서 `vbImpact(groundPos.x+0.5, groundPos.y+1, groundPos.z+0.5, 1.1, 520ms)` |
| `SpikeWaveAction.placeRifts` → 같은 `Spikes.placeRift` · `SpikeWaveAction.indicatorDelay = 30` · riftTime 30틱 | `bosses_of_mass_destruction:void_blossom_spike_wave_indicator` · 반경 7/14/21 링 블록 전부(149/464/760칸) · 같은 좌표식 | 패킷 취소 → `vbCircle(…, 0.5, 1500ms)` · 착탄(같은 시점 `SpikeS2CPacket` → `addSpike`) → `vbImpact(…, 1.1, 520ms)` |
| `SporeBallProjectile.doExplosion` → `RiftBurst.placeRift(BlockPos up)` · `SporeBallProjectile.explosionDelay = 30` · riftTime 30틱 | `bosses_of_mass_destruction:spore_indicator` · 반경 7 원(`buildBlockCircle(7.0)` 149칸) | 패킷 취소 → `vbCircle(…, 0.5, 1500ms)` + `vbImpact(…, 1.1, 520ms, delay 1500ms)` |
| 꽃잎 칼날 `BladeAction` · `PetalBladeProjectile` | 바닥 인디케이터 없음(투사체 비행) | S2-C 예고 없음 — 서버 예측 `vb_line`·빔도 삭제 |

- **원본 `+` 숨김**: `VoidBlossomIndicatorMixin` 이 바닐라 `ClientPacketListener.handleParticleEvent(ClientboundLevelParticlesPacket)` HEAD 에서 인디케이터 3종 id 를 확인 → `VoidBlossomFxHook.onIndicatorPacket()` 이 S2-C 를 띄우고 `ci.cancel()` 로 원본 파티클 패킷을 취소한다(다른 파티클은 그대로 통과). 세 파티클 타입은 공허의 꽃 전용이다.
- **실제 가시 좌표 1:1**: 인디케이터 패킷 좌표는 `up` 블록(피해 AABB = 그 1×1 블록 · `new AABB(up).inflate(0,4,0)`)의 중심 +0.1 이다. 반폭 `0.5` 사각 타일 = 정확히 그 블록 1×1, 높이는 `f.y = floor(y) = up.y` → RaksFx 바닥 쿼드가 `up.y+0.10` 에 그려져 원본 `+` 파티클과 같은 높이(바닥 윗면 +0.1)에 깔린다. `SpikeS2CPacket` 의 `BlockPos` 는 `up.below()`(바닥 블록)이므로 충격파 높이는 `groundPos.y+1 = up.y`.
- **`VoidBlossomClientSpikeHandlerMixin`** 이 BOMD 클라이언트 `VoidBlossomClientSpikeHandler.addSpike(BlockPos)` HEAD 를 후킹해 실제 가시가 솟는 순간·좌표에 착탄 사각 충격파를 띄운다(가시·파동). 포자 폭발은 `SpikeS2CPacket` 이 없어 riftTime 1,500ms 지연으로 맞춘다.
- **`RaksFx.MAX_EFFECTS` 192 → 4096**: 파도 링 한 번에 760장(동시 ~1,250장)이 겹쳐도 잘리지 않게 상한 확장(`addVb`·`trimEffects` 공용 상수).
- **빛기둥 전면 제거**: 서버 `fxVbBeam`·`fxVbLine`·`scheduleSpikeStrikes`·`schedulePetalStrikes`·`onWaveHitbox`·`trackSporeBall`·`tickProjectiles`·`snapZone` 삭제. `syncOriginalAttack()` 은 hitbox 상태 기록만 남긴다. 2페이즈·승리 연출의 `fxVbCircle`/`fxVbImpact` 만 유지하며, 아레나 바닥 윗면이 `AY+1`(65.0)이므로 그 높이(`FX_FLOOR_Y = AY + 1`)로 보낸다(기존 `AY` 는 바닥 블록 속에 묻혔다).
- **S2-C 사각 장판 텍스처 4종**(`assets/raks_mobs/textures/fx/`): `vb_telegraph_zone.png`(512²) · `vb_telegraph_ring.png`(512²) · `vb_impact_wave.png`(512²) · `vb_telegraph_line.png`(512×96) + 합성용 `vb_plate.png`(64², v3 make_plate) — 전부 흰 RGB + 알파 마스크(CC0 1.0 · `/workspace/void_vfx_s2v3_work/textures_square_v3/S2C_coreplasma/`) .
- **v3 합성 공식**: 존 = 어두운 판(`vb_plate`, 0x07040C·195) → `ring`(S, VB_GOLD·252) → `zone`(fr = 0.90S·(1−(1−t)²), 위험도 색 0.68+0.28t) → 선단 `ring`(흰 55% 혼합·225) → 중심 표식(`vb_plate`, 0.07S). 충격파 = `impact_square_wave`(VB_VIOLET, a×0.95) → `ring` 0.97배(0xFFF0C8, a×1.15) → 코어 `vb_plate`(0xFFF3C4, a×0.85) · 어두운 판 없음. 직선 = `line` 골드 전체 → 연금 0.88/0.965 → 차오르는 게이지(plate+line) — `telegraph_line` 은 u=길이·v=폭 매핑. 중심은 블록 격자에 스냅(RaksFx `vbCircle`: `round(x−0.5)+0.5` — 블록 중심 입력은 그대로 유지). 기존 원형 `telegraph_*` 4장과 `ringBand` 는 다른 보스용으로 그대로 보존.
- 색: 게이지는 가운데→바깥으로 차오르며 흰노랑(`0xFFF9D8`)→노랑(`0xFFD84A`)→주황(`0xFF8C1E`)→빨강(`0xFF2626`), 테두리는 황금 크리스탈 프레임(`0xFFE9A0`/`0xFFF8D2`). (빔 렌더러는 다른 곳에서 쓰지 않도록 호출 0.)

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
