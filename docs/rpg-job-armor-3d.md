# 🛡️ RRPG 4직업 기본 갑옷 v2 (원신풍 · 마크 64×64) — raks_mobs 3D 렌더 반영 (2026-12-25)

> **2026-12-25 확장**: 같은 구조에 **Lv.20 직업 방어구 4세트 16종**(`kubejs:lv20_<job>_<part>` · `lv20_<job>_armor.geo.json` · 128×128)을 추가했다.
> `JobArmorGeoRender.modelKeyOf` 가 32종 ID 를 각 모델 키로 매핑하고, Lv.20 세트는 glowmask 파일이 없어 `JobArmorRenderer(model, glow=false)` 로
> `AutoGlowingGeoLayer` 를 붙이지 않는다. 상세는 `docs/rpg-lv20-armor.md` 참조.

형락님 승인 *"나중에수정하게 일단넣어"* 로 `armor3d_work/v2` 시안(4직업 기본 갑옷 · 원신풍 · 64×64)을
`BroRaks/Create` `mods-src/raks_mobs` 에 실제 연결했다. **릴리즈 태그 없음 · `pack/kubejs` 무변경.**

## 무엇이 바뀌나

| 항목 | 내용 |
|---|---|
| 자산 | `assets/raks_mobs/geo/armor/{warrior,rogue,archer,mage}_armor.geo.json` · `textures/armor/{job}_armor.png` · `{job}_armor_glowmask.png` (12파일 — v2 시안과 바이트 동일) |
| 대상 아이템 | 기존 KubeJS 4직업 기본 방어구 **16종 그대로**: `kubejs:{warrior,rogue,archer,mage}_{helmet,chestplate,leggings,boots}` |
| 그대로 유지 | 아이템 ID · 스탯(RpgGearStats·RpgJob armor 보정) · 직업 제한 · 레벨 제한 · 아이콘/모델(인벤 GUI 2D) · 상점/드롭 |
| 바뀌는 것 | 플레이어·NPC·아머스탠드가 그 방어구를 착용했을 때의 **인게임 3D 렌더만** GeoArmorRenderer 로 교체 (생활 월드·RRPG 모두) |
| 호환 | 구 `_glowmask` 발광은 `AutoGlowingGeoLayer` → `textures/armor/<job>_armor_glowmask.png` (GeckoLib `appendToPath` 규칙) |
| 옛 도사 방어구 4종(`shaman_*`) | 옛 세트라 대상 아님 — 기존 2D 그대로 |

## 왜 mixin 으로 연결했나 (KubeJS/GeckoLib 4.9.6 제약)

- KubeJS `event.create(id, 'helmet'|'chestplate'|'leggings'|'boots')` 는 바닐라 `ArmorItem` 을 만든다
  (`dev.latvian.mods.kubejs.item.custom.ArmorItemBuilder.createObject()` → `new ArmorItem(...)`).
  `GeoItem` 이 아니라 GeckoLib 공식 경로(`Item implements GeoItem` → `GeoRenderProvider.getGeoArmorRenderer`)를 탈 수 없다.
- GeckoLib 4.9.6 은 `HumanoidArmorLayerMixin`(@WrapWithCondition)이 `HumanoidArmorLayer.render` 의
  `renderArmorPiece(...13인자, NeoForge 패치)` 호출마다 `InternalUtil.tryRenderGeoArmorPiece(...)` 를 먼저 부른다.
  여기서 GeoItem 이 아니면 `false` → 원래 바닐라 `renderArmorPiece` 가 실행된다.
- 그래서 `JobArmorHookMixin` 이 `InternalUtil.tryRenderGeoArmorPiece` 머리에 @Inject(HEAD, cancellable):
  대상이 kubejs 4직업 기본 방어구면 `JobArmorGeoRender.tryRender` 로 GeckoLib 과 **같은 순서**로 렌더하고 `true` 를 돌려줘
  바닐라 2D 렌더를 건너뛴다.
  1. `baseModel.copyPropertiesTo(armorModel)` (플레이어 자세 → 바닐라 갑옷 모델)
  2. `partVisibilitySetter.accept(armorModel, slot)` (`HumanoidArmorLayer.setPartVisibility` 그대로)
  3. `GeoArmorRenderer.prepForRender(entity, stack, slot, armorModel, bufferSource, partialTick, limbSwing, limbSwingAmount, netHeadYaw, headPitch)`
  4. `armorModel.copyPropertiesTo(geoRenderer)`
  5. `geoRenderer.renderToBuffer(poseStack, null, packedLight, OverlayTexture.NO_OVERLAY, 0xFFFFFFFF)`
- kubejs 방어구는 `GeoItem` 이 아니라서 그대로 넣으면 `GeoArmorRenderer.actuallyRender` 의
  `checkcast GeoItem`·`getAnimatable()` 브리지 캐스트에서 터진다 → `JobArmorRenderer.prepForRender` 가
  animatable 자리에 더미 `JobArmorPlaceholderItem`(등록 안 하는 `Item implements GeoItem`)을 넣는다.
  실제 아이템은 `currentStack` 에 남아 foil·염색 색에 그대로 쓰인다.
- 렌더 중 예외가 나면 `tryRender=false` → GeckoLib 기본 흐름 → 바닐라 2D 갑옷으로 안전하게 대체(로그 1회).

## 파일

- `mods-src/raks_mobs/src/main/java/com/raks/mobs/client/armor/JobArmorGeoRender.java` — ID→직업 매핑 · 직업별 렌더러 캐시 · tryRender
- `.../client/armor/JobArmorRenderer.java` — `GeoArmorRenderer<JobArmorPlaceholderItem>` + `AutoGlowingGeoLayer` + placeholder 교체
- `.../client/armor/JobArmorGeoModel.java` — `geo/armor/<job>_armor.geo.json` · `textures/armor/<job>_armor.png` (handleAnimations no-op)
- `.../client/armor/JobArmorPlaceholderItem.java` — GeoItem 캐스트용 더미 Item(미등록)
- `.../mixin/JobArmorHookMixin.java` — `@Mixin(software.bernie.geckolib.util.InternalUtil.class)` @Inject HEAD
- `src/main/resources/raks_mobs.mixins.json` — client 목록에 `JobArmorHookMixin` 추가

## 모델 (v2 · 64×64 NEAREST · 표준 8본)

| 직업 | cubes | quads | glow px | geo |
|---|---|---|---|---|
| warrior | 17 | 102 | 4 | `geo/armor/warrior_armor.geo.json` |
| rogue | 14 | 84 | 6 | `geo/armor/rogue_armor.geo.json` |
| archer | 15 | 90 | 2 | `geo/armor/archer_armor.geo.json` |
| mage | 15 | 90 | 12 | `geo/armor/mage_armor.geo.json` |

세트당 `.geo.json` 1개를 4부위가 공유 — `GeoArmorRenderer.applyBoneVisibilityBySlot` 이
HELMET→armorHead / CHEST→armorBody+양팔 / LEGS→양다리 / FEET→양부츠 본만 보여준다.

## 검증 (2026-12-25)

- GeckoLib 4.9.6 실파서 `GeoProbe` — **jar 내부 geo 기준 4/4 OK** (`armor3d_apply_qa/probe_results.txt`)
- `armor3d_apply_qa/run_qa.py` — 77 checks ALL PASS (자산 해시·8본·64×64·glow px·mixin 대상 디스크립터 == geckolib 실제 메서드·ID 매핑 16종·`pack/kubejs` 변경 0)
- `dragon_boss_qa` 384/384 · `town_npc_qa` 689/689 · `audit_qa` 9/9 ALL PASS
- 빌드: `python3 mods-src/raks_mobs/build.py` → `pack/mods/raks_mobs-1.0.0.jar` (3,626,741 B · class 54 · resource 129)
- ※ 인게임 착용 화면은 이 작업 환경에서 띄울 수 없어 미확인 — 서버 접속 후 4직업 4부위 조합으로 확인 필요.

## Lv.20 세트 확장 (2026-12-25 · 같은 렌더 구조)

- 자산: `geo/armor/lv20_{warrior,rogue,archer,mage}_armor.geo.json` · `textures/armor/lv20_<job>_armor.png` (128×128 · glowmask 없음)
- `JobArmorGeoRender.modelKeyOf`: `kubejs:warrior_helmet` → `warrior` · `kubejs:lv20_warrior_helmet` → `lv20_warrior` (32종)
- `JobArmorGeoModel(modelKey)` · `JobArmorRenderer(model, glow)` — glow=true(기본 4종만) 일 때만 `AutoGlowingGeoLayer` 부착
- 슬롯 본 가림은 동일(하위 본 `armorWaist`·`bone`/`hat`·`seg`/`seg2`·`bone3` 전부 표준 본 아래 → 부모 숨김 시 함께 숨김)
- 검증: `lv20armor_qa/run_qa.py` (GeoProbe 8/8 · 32종 매핑 · glow 분기 · QuickJS 런타임 · KubeJS 자산)
