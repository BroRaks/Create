# raks_mobs 1.0.0 — RRPG 전용 독자 몹 5종 (NeoForge 1.21.1 + GeckoLib 4.9.6)

| 엔티티 ID | 이름 | 히트박스 | 특징 |
|---|---|---|---|
| `raks_mobs:brown_sporeling` | 갈색 포자쟁이 | 0.65 × 0.95 | 소형 포자 근접 몹 · 플레이어 선공 |
| `raks_mobs:red_sporeling` | 붉은 포자쟁이 | 0.90 × 1.45 | 중형 독버섯 몹 · 플레이어 선공 + 독 부여 |
| `raks_mobs:forest_bear` | 숲 곰 | 1.10 × 1.80 | 대형 야수 · 중립(맞으면 반격) |
| `raks_mobs:forest_boar` | 숲 멧돼지 | 1.00 × 1.30 | 돌진형 야수 · 선공 (`BoarChargeGoal`) |
| `raks_mobs:spore_lord` | 균사체 포자 군주 | 3.00 × 4.50 | 거대 보스 · `Player.class` 전용 타겟 · MAX_HEALTH 16,000 · 「균사체 공포 기사왕」 |

- 5종 모두 `Monster` 상속 + `GeoEntity` (바닐라 껍데기 0%). 사운드는 25종 전부 자체 합성 OGG (좀비·피글린·철골렘 소리 0%).
- 바닐라 흰 이름표 차단: `shouldShowName()=false` + 클라 `RenderNameTagEvent` DENY (`client/NameTagHider.java`).
- 보스 `MAX_HEALTH 16000`: `RangedAttribute.maxValue` 상한(1024)을 모드 로드 시 확장. KubeJS 가상 HP(`raks_boss_hp`) 비율 동기화는 그대로 연동.

## 구성
- `src/main/java/com/raks/mobs/` — `RaksMobs`(등록) · `ModSounds`(25종) · `entity/*`(5종 + `RakMob` 공통) · `client/*`(GeckoLib 렌더러 · `RakGeoModel` · `NameTagHider`)
- `src/main/resources/assets/raks_mobs/` — `geo/entity/*.geo.json` · `animations/entity/*.animation.json` · `textures/entity/*.png` · `sounds/*.ogg` · `sounds.json` · `lang/ko_kr.json`·`en_us.json`
- `tools/generate_assets.py` — 모델·애니메이션·텍스처 생성 + 정면/측면 프리뷰 PNG (`/workspace/downloads/raks_mobs_5종_미리보기.png`)
- `tools/generate_sounds.py` — 25종 OGG 합성 (ffmpeg libvorbis)
- `build.py` — JDK 21 javac + jar → `pack/mods/raks_mobs-1.0.0.jar`

## 빌드
```bash
python3 mods-src/raks_mobs/build.py
```
- 공식 이름 MC jar(ModDevGradle `createMinecraftArtifacts` 산출 `rename_*_output.jar`) · NeoForge 21.1.268 universal · GeckoLib 4.9.6 · Gradle 캐시의 FML/bus/라이브러리 jar 로 컴파일한다. (가짜 스텁 없음)
- 사전 준비(한 번): ModDevGradle 프로젝트에서 `createMinecraftArtifacts` 실행.
