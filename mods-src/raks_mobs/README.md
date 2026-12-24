# raks_mobs 1.0.0 — RRPG 전용 독자 몹 5종 (NeoForge 1.21.1 + GeckoLib 4.9.6)

| 엔티티 ID | 이름 | 히트박스 | 특징 |
|---|---|---|---|
| `raks_mobs:brown_sporeling` | 갈색 포자쟁이 | 0.65 × 0.95 | 소형 포자 근접 몹 · 중립/반격(맞으면 때린 상대만 반격) |
| `raks_mobs:red_sporeling` | 붉은 포자쟁이 | 0.90 × 1.45 | 중형 독버섯 몹 · 플레이어 선공 + 독 부여 |
| `raks_mobs:forest_bear` | 숲 곰 | 1.10 × 1.80 | 대형 야수 · 중립(맞으면 반격) |
| `raks_mobs:forest_boar` | 숲 멧돼지 | 1.00 × 1.30 | 돌진형 야수 · 선공 (`BoarChargeGoal`) |
| `raks_mobs:spore_lord` | 균사체 포자 군주 | 3.50 × 5.80 | 거대 보스 · `Player.class` 전용 타겟 · MAX_HEALTH 16,000 · 넉백 완전 면역 · 「균사체 공포 기사왕」 |

- 5종 모두 `Monster` 상속 + `GeoEntity` (바닐라 껍데기 0%). 사운드는 25종 전부 자체 합성 OGG (좀비·피글린·철골렘 소리 0%).
- **하이디테일 3D 리뉴얼 (2026-12-24)**: 5종 전부 GeckoLib 3D 큐브 모델을 전면 재조각하고 면별 UV(`uv`/`uv_size`) 아틀라스 · `256×256`~`512×512` 입체 음영 도트 텍스처 · 발광 `_glowmask.png` 레이어를 적용했다. `RaksMobsClient` 의 모든 렌더러에 `AutoGlowingGeoLayer` 가 붙어 눈·포자·코어·룬·아가미가 어둠 속에서도 빛난다.
- 바닐라 흰 이름표 차단: `shouldShowName()=false` + 클라 `RenderNameTagEvent` DENY (`client/NameTagHider.java`).
- 보스 `MAX_HEALTH 16000`: `RangedAttribute.maxValue` 상한(1024)을 모드 로드 시 확장. KubeJS 가상 HP(`raks_boss_hp`) 비율 동기화는 그대로 연동.

## ⚔️ RRPG 독자 전투모션 · 납도 · 3D 참격 · 저스트 패링 (2026-12-24, `kubejs:rrpg` · `kubejs:rrpg_boss` 전용)
- Better Combat / Combat Roll / Player Animation Lib 제거에 맞춰 `raks_mobs` 가 전투 모션 렌더러를 겸한다.
- **3인칭 자세·모션** (`CombatRenderHelper` + 믹스인 3개): 스타일 14종(대검·쌍도·단검·방패·지팡이·마도서·부적·법구·부채·염주·종·활·도끼창) 별 파지·스윙. 양손 대검 ×1.50, 쌍도 교대, 도끼창 ×1.68.
- **비전투 자동 납도**: 마지막 전투 6.5초 뒤 등에 매기(대검 −38° · 지팡이 +34° · 쌍도 X 교차 · 활); 공격·가드 순간 즉시 발도(`combat.unsheathe`).
- **고해상도 3D 참격 이미지 5종** (`textures/fx/`, `RaksFx`): `slashArc` 휘어지는 참격 아크(1024×256) · `hitFlash` · `shockRing` · `critSpark` · `parryFlash` — 바닐라 파티클 대체.
- **사운드 5종 추가**(총 30종): `combat.parry`(금속 클랭) · `combat.guard`(둔탁) · `combat.unsheathe`(발도) · `combat.step`(가벼운 스텝 바람) · `combat.dodge`(천 스침+바람+착지).
- **히트스톱** `CombatHitstop`(패링 시 로컬 80ms · 최대 150ms).
- **회피기 — 왼쪽 Alt · 4방향 (2026-12-24)**: `CombatMotionClient.onDodge(eid, kind, dir, dur)` — 스텝(kind 0 · 260ms) · 구르기(kind 1 · 420ms). `CombatRenderHelper.applyDodgeTransform`(RenderLivingEvent.Pre/Post 짝) — 구르기는 진행 방향으로 전신 360° ease-in-out 회전(앞·뒤 = 좌우축, 좌·우 = 전후축), 스텝은 진행 방향으로 몸을 기울였다 복귀. `applyDodgeLimbPose` — 구르기는 팔다리를 접은 웅크림, 스텝은 방향별 대시 자세. 무적 프레임·쿨타임·임펄스는 KubeJS 서버(`RpgCombatMotion_Server_v1.js`) 담당.
- 생활 월드(오버월드·네더·엔더)에서는 모두 OFF — 바닐라 마크 그대로.
- 검증: `combat_motion_qa/run_qa.py` 11/11 · `audit_qa/run_all.py` 9/9.

## 5종 모델 요약 (2026-12-24 하이디테일)

| 몹 | 텍스처 | 큐브 / 본 | 모델 구성 | 발광(glowmask) 포인트 |
|---|---|---|---|---|
| `brown_sporeling` | 256×256 | 81 / 7 | 층진 우산 갓(4층 8각 판) · 3D 방사 아가미 살 8개 · 둥근 눈/볼터치/입 · 등 아기버섯 3송이 · 뿌리 팔다리 | 눈 홍채·하이라이트 · 갓/아기버섯 포자 반점 · 아가미 |
| `red_sporeling` | 512×512 | 105 / 7 | 선명한 붉은 독버섯 갓(4층) · 볼록한 흰 반점 돌기 · 발광 아가미 · 뒤틀린 균사 덩굴 팔(마디+포자 싹) · 등 독포자 주머니(농포 5) | 노란 눈 · 독포자 주머니 농포/맥관 · 아가미 · 덩굴 포자 싹 |
| `forest_bear` | 512×512 | 105 / 10 | 굵은 어깨 혹(3단) · 겹겹 목덜미/옆구리 털 뭉치 · 입체 주둥이+아래턱(jaw 본)+코 · 층진 귀(earL/earR) · 발톱 3개 × 4발 · 짧은 꼬리 | 호박빛 눈 홍채 |
| `forest_boar` | 512×512 | 98 / 11 | 낮고 앞으로 쏠린 경사 몸통(세로 0.80 압축) · 등줄기 갈기(mane 본, 모히칸 털 17+) · 길게 뻗은 주둥이+코 판 · 옆으로 휘어 솟은 곡선 엄니(6마디×2) · 갈라진 발굽 · 말린 꼬리(5마디 나선) | 주황 눈 홍채 |
| `spore_lord` | 512×512 | 291 / 11 | 다층 우산형 독버섯 투구 갓(5층, 직경 50px) · 3D 발광 아가미 살 36 · 외곽 프릴 18 · 흰 반점 돌기·아기버섯 · 판금 갑주(어깨 3층·가슴 룬 코어·허리/무릎 보호대) · 3단 찢긴 이끼 망토(cape→cape2→cape3) · 균사체 대검(검신·날·홈·코어·결정 3·크로스가드·픽스처) | 청록 바이저 눈 · 가슴 룬/코어 · 대검 마젠타 코어/보석 · 발광 아가미/갓 반점 · 룬 띠 |

### 애니메이션 (`idle` / `walk` / `attack` / `hurt` / `death`)
- **포자쟁이 2종**: 호흡·갓 흔들림·아기버섯/독포자 주머니 출렁임, 콩콩 걷기, 몸통 박치기/덩굴 채찍 공격, 피격, 쓰러짐.
- **숲 곰**: 어깨 호흡·귀 씰룩·꼬리 흔들기, 네 발 걷기, **뒷발로 일어서 앞발 휘두르며 내려찍기**(jaw 포효 포함), 피격, 옆으로 쓰러짐.
- **숲 멧돼지**: 낮게 숨쉬기·킁킁 냄새 맡기·귀/꼬리 떨기, 빠른 걸음, **몸을 낮게 숙이고 갈기를 세워 돌진**, 피격, 쓰러짐.
- **균사체 포자 군주**: 묵직한 호흡 + 망토 3단 세그먼트 위상차 흔들림, 중갑 보행, **대검을 높이 들어 올려 묵직하게 내려찍기**(망토 휘날림·몸통 회전 연동), 피격, 무릎 꿇고 쓰러짐.

## 구성
- `src/main/java/com/raks/mobs/` — `RaksMobs`(등록) · `ModSounds`(25종 몹 + 전투 5종) · `entity/*`(5종 + `RakMob` 공통) · `client/*`(GeckoLib 렌더러 + `AutoGlowingGeoLayer` · `RakGeoModel` · `NameTagHider`) · `client/fx/*`(독자 포탈/장판/전투 FX 렌더) · `client/combat/*`(전투모션·납도·회피·히트스톱)
- `src/main/resources/assets/raks_mobs/` — `geo/entity/*.geo.json`(면별 UV) · `animations/entity/*.animation.json` · `textures/entity/*.png` + `*_glowmask.png` · `textures/fx/*` · `sounds/*.ogg` · `sounds.json` · `lang/ko_kr.json`·`en_us.json`
- `tools/generate_assets.py` — 모델·애니메이션·텍스처(glowmask 포함) 생성 + 프리뷰 시트 (`/workspace/downloads/raks_mobs_5종_하이디테일_미리보기.png`)
- `tools/render3d.py` — 프리뷰용 소프트웨어 3D 렌더러 (원근 카메라 · 3점 방향광 · z-버퍼 · 컷아웃 알파 · glowmask 블룸)
- `tools/generate_sounds.py` — 25종 OGG 합성 (ffmpeg libvorbis)
- `build.py` — JDK 21 javac + jar → `pack/mods/raks_mobs-1.0.0.jar`

## 빌드
```bash
python3 mods-src/raks_mobs/build.py
```
- 공식 이름 MC jar(ModDevGradle `createMinecraftArtifacts` 산출 `rename_*_output.jar`) · NeoForge 21.1.268 universal · GeckoLib 4.9.6 · Gradle 캐시의 FML/bus/라이브러리 jar 로 컴파일한다. (가짜 스텁 없음)
- 사전 준비(한 번): ModDevGradle 프로젝트에서 `createMinecraftArtifacts` 실행.
