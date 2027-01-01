# 🛡️ RRPG Lv.20 직업 방어구 4세트 (16종) — raks_mobs 3D 렌더 + KubeJS 등록 (2026-12-25)

형락님 승인(`넣어`)으로 `armor20_work` 시안(20렙 갑옷 4종 — 전사·도적·궁수 `.bbmodel` 1:1 변환 + 법사 신작)을
`BroRaks/Create` `main` 에 실제 반영했다. **릴리즈 태그 없음.**

기존 4직업 기본 갑옷 v2(`255f54d` · `docs/rpg-job-armor-3d.md`)의 구조(JobArmorHookMixin → JobArmorGeoRender →
JobArmorRenderer/JobArmorGeoModel)를 그대로 확장했다.

## 신규 아이템 16종 (`kubejs:lv20_<job>_<part>`)

- 부위: `helmet` · `chestplate` · `leggings` · `boots` (KubeJS `event.create(id, 'helmet'|...)` · 가죽 재질 ArmorItem)
- 직업: `warrior` · `rogue` · `archer` · `mage`
- 이름 (ko_kr · 상점 표시 이름과 동일):

| 직업 | 투구 | 갑옷 | 바지 | 신발 | 3D 모델 색감 |
|---|---|---|---|---|---|
| 전사 `warrior` | 성전 판금 투구 | 성전 판금 갑옷 | 성전 판금 바지 | 성전 판금 신발 | 아이보리·금·청록 (Reverent Warplate 변환) |
| 도적 `rogue` | 밤그림자 두건 | 밤그림자 가죽갑옷 | 밤그림자 바지 | 밤그림자 신발 | 네이비·차콜·은 (Nightblade 변환) |
| 궁수 `archer` | 마녀사냥꾼 모자 | 마녀사냥꾼 코트 | 마녀사냥꾼 바지 | 마녀사냥꾼 신발 | 흑갈색·크림·브라스 (Witch-hunter 변환) |
| 법사 `mage` | 성운 대법관 모자 | 성운 대법관 로브 | 성운 대법관 바지 | 성운 대법관 신발 | 짙은 보라·금·시안 (성운 대법관 신작) |

- 아이템 등급 `epic`(전설) · 최대 스택 1 · 내구도 600 · 인벤토리/상점 2D 아이콘 16×16
  (`pack/kubejs/assets/kubejs/textures/item/lv20_<job>_<part>.png`, `models/item/lv20_<job>_<part>.json`)
- 3D 착용 모델: `assets/raks_mobs/geo/armor/lv20_<job>_armor.geo.json` (128×128 · 16~49큐브) +
  `textures/armor/lv20_<job>_armor.png`. 세트당 geo 1개를 4부위가 공유한다.

## 방어력 · 밸런스 (RRPG 차원 전용)

> **2027-01-01 방어력 시스템 개편으로 아래 표는 옛 수치다.** 현재 Lv.20 값은 전사 `[10,15,12,8]`=45(47.4%) · 궁수 `[8,12,10,7]`=37(42.5%) · 도적 `[7,11,8,6]`=32(39.0%) · 법사 `[6,10,7,5]`=28(35.9%) 이고 공식은 `def/(def+50)` — `docs/rpg-armor-tiers.md` · `docs/rpg-gear-stats.md` 참조. 아래는 2026-12-25 당시 기록.

기본(Lv.5) 세트 `job.armor` 와 별도로 `job.armor20` 을 둔다 (`RpgJob_Shared_v1.js`).
필요 레벨 **Lv.20** · 해당 직업 전용 · Lv.20 미만이면 그 부위 방어 효과 0(외형만).

| 직업 | 기본 Lv.5 세트 합계 | **Lv.20 세트 합계** | 부위별 (Lv.20) | 피해 감소 Lv.5 → **Lv.20** | Lv.20 풀세트 보너스 |
|---|---:|---:|---|---|---|
| 전사 warrior | 8 | **13** | 3 · 5 · 3 · 2 | 24% → **34%** | 최대 체력 **+10** |
| 궁수 archer | 6 | **10** | 2 · 4 · 2 · 2 | 19% → **29%** | 최대 체력 **+6** |
| 도적 rogue | 5 | **9** | 2 · 3 · 2 · 2 | 17% → **26%** | 최대 체력 **+4** · 치명타 **+2%p** (10% → 12%) |
| 법사 mage | 4 | **8** | 2 · 2 · 2 · 2 | 14% → **24%** | 최대 체력 **+4** |

- 피해 감소 = `방어력 / (방어력 + 25)` (`docs/rpg-gear-stats.md` 그대로).
- 풀세트 보너스 = 같은 직업 Lv.20 방어구 **4부위** · Lv.20 이상 · RRPG 차원일 때만 (`RpgJob_Server.applyJob`).
  전사 기존 패시브(최대 체력 +4, 부적 +2)는 그대로 위에 더해진다.
- 도적 치명타 +2%p 는 `J.srv.critBaseOf` 에 합산되어 기존 치명타 판정(`RpgAccessory_Server`)이 그대로 쓴다.
- 타 직업·무직이 입으면 0(외형만). 기본 세트(`kubejs:{job}_{part}`)의 스탯·ID·직업 제한·아이콘은 변경 없음.
- 레벨 미달(Lv.20 미만) 시 그 부위 방어력·세트 보너지 없음 + 액션바 안내
  `이 방어구는 Lv.20 이상 착용 가능해요 (현재 Lv.X) · RRPG에선 그 부위 방어 효과가 없어요`.

## RRPG 갑옷 상인 상점 (`RpgShop`)

- 갑옷 상인 카탈로그 **16종 → 32종** (기본 16 + Lv.20 16). 직업 탭 + 부위 필터 그대로.
- Lv.20 세트 등급 `전설`(epic) · 카드 배지 `Lv.20` · 호버 툴팁 태그 `전사 전용 · 갑옷 · Lv.20 이상`.
- 가격 (임시 · `ARMOR_PRICE_LV20_BY_DEF`):

| 방어력 | 2 | 3 | 4 | 5 |
|---|---:|---:|---:|---:|
| 부위 가격 | 120,000원 | 180,000원 | 240,000원 | 320,000원 |

| 직업 | 투구 | 갑옷 | 바지 | 신발 | 세트 합계 |
|---|---:|---:|---:|---:|---:|
| 전사 | 180,000 (3) | 320,000 (5) | 180,000 (3) | 120,000 (2) | 800,000원 |
| 궁수 | 120,000 (2) | 240,000 (4) | 120,000 (2) | 120,000 (2) | 600,000원 |
| 도적 | 120,000 (2) | 180,000 (3) | 120,000 (2) | 120,000 (2) | 540,000원 |
| 법사 | 120,000 (2) | 120,000 (2) | 120,000 (2) | 120,000 (2) | 480,000원 |

## raks_mobs 3D 렌더 확장

- `JobArmorGeoRender.modelKeyOf(item)`: `kubejs:warrior_helmet` → `warrior`,
  `kubejs:lv20_warrior_helmet` → `lv20_warrior` (접두 `lv20_`). 직업 갑옷 32종 ID 가 각각의 geo/png 로 매핑된다.
- 모델 키별 `JobArmorRenderer` 캐시. `JobArmorGeoModel(modelKey)` 가
  `geo/armor/<modelKey>_armor.geo.json` · `textures/armor/<modelKey>_armor.png` 를 읽는다.
- **glowmask 분기**: 기본 세트 4종만 `_glowmask.png` 가 있다 → `AutoGlowingGeoLayer` 부착(`glow=true`).
  Lv.20 세트 4종은 glowmask 파일이 없다 → `hasGlowmask(modelKey)=false` → 발광 레이어를 아예 붙이지 않는다
  (GeckoLib `AutoGlowingTexture` 가 없는 텍스처를 읽지 않게 안전 처리 — 로그·빈 레이어 없음).
- 슬롯별 본 가림은 `GeoArmorRenderer.applyBoneVisibilityBySlot` 그대로:
  HELMET→armorHead(+하위 `bone`/`hat`) · CHEST→armorBody(+`armorWaist`/`seg`/`seg2`)+양팔(+`bone3`) ·
  LEGS→양다리 · FEET→양부츠. 하위 본은 전부 표준 본 아래에 있어 부모가 가려지면 함께 가려진다.
- 렌더 예외 시 `tryRender=false` → 바닐라 2D 갑옷으로 안전 폴백 유지(로그 1회).
- `mods-src/raks_mobs/build.py` 재빌드 → `pack/mods/raks_mobs-1.0.0.jar` 갱신(3,675,250 B · class 54 · resource 137).

## 파일

| 파일 | 내용 |
|---|---|
| `pack/kubejs/startup_scripts/RpgJob_Shared_v1.js` | `LV20_TIER/REQ_LEVEL/SET_HP/ROGUE_SET_CRIT` · `JOBS[].armor20/gear20/gear20Names` · `gearOf` Lv.20 분기 · `jobArmorValueOf/gearReqLevelOf/isLv20Gear` · 아이템 16종 등록(v4) |
| `pack/kubejs/startup_scripts/RpgGearStats_Shared_v1.js` | `pieceDefense` Lv.20 레벨 검사 · `jobArmorReqLevelOf/jobArmorValueOf/isLv20JobArmor` |
| `pack/kubejs/server_scripts/RpgJob_Server_v1.js` | `applyJob` Lv.20 방어력·레벨 미달 0·풀세트 체력 보너스 · `lv20SetCountOf` · `critBaseOf` 도적 세트 +2%p |
| `pack/kubejs/server_scripts/RpgGearStats_Server_v1.js` | `jobArmorReqOf` · `checkLevelNotices` Lv.20 레벨 안내 |
| `pack/kubejs/client_scripts/RpgGearStats_Client_v1.js` | `levelLineFor` 직업 Lv.20 렙제 줄 · `armorLines` 레벨 부족 표시 |
| `pack/kubejs/startup_scripts/RpgShop_Shared_v1.js` | 갑옷 32종 카탈로그 · `ARMOR_PRICE_LV20_BY_DEF` · 상세 태그 |
| `pack/kubejs/assets/kubejs/{models,textures}/item/lv20_*` · `lang/*.json` | 모델 16 · 아이콘 16(16×16) · 이름 16×2 |
| `mods-src/raks_mobs/src/main/java/com/raks/mobs/client/armor/*` | `JobArmorGeoRender` 32종 매핑 · `JobArmorRenderer(model, glow)` · `JobArmorGeoModel(modelKey)` |
| `mods-src/raks_mobs/src/main/resources/assets/raks_mobs/{geo,textures}/armor/lv20_*` | geo 4 · png 4 (armor20_work 원본과 바이트 동일) |
| `pack/mods/raks_mobs-1.0.0.jar` | 재빌드 |

## 검증

`KJS_REPO=work/Create_armor20 python3 lv20armor_qa/run_qa.py` — 결과는 작업 보고 참조.
- GeoProbe(GeckoLib 4.9.6) 기본 4 + Lv.20 4 = **8/8 OK**
- 32종 ID 매핑 · glowmask 유/무 분기 · QuickJS 런타임(방어력·세트 보너스·레벨 미달·타 직업·툴팁·상점) · KubeJS 자산
- ※ 인게임 착용 화면은 이 작업 환경에서 띄울 수 없어 미확인 — 서버 접속 후 4직업 4부위 조합으로 확인 필요.
