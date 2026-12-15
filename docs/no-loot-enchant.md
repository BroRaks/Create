# 🛡️ 루트·드롭·주민 거래 인첸트 장비·마법부여 책 차단 (NoLootEnchant v3)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 형락님 요청(2026-12-15)
**"인첸트되어있는 장비 안나오게"** → **"마법부여책 도 못구하게해버리고 유적이나 이런곳에 인첸트 안된 일반 미확인 갑옷 나오게"**.

바닐라 인첸트는 이미 막혀 있는데(`forge.md` — 마법부여대·모루 차단, 마력 각인으로 대체),
구조물 상자·유적·엔더시티·낚시·몹 장비 같은 **루트**로는 인첸트된 다이아 장비가 그대로 나오고,
**사서 주민**은 마법부여 책을 그대로 팔고 있었습니다. 그 길을 네 겹으로 막고,
막고 남은 갑옷은 인첸트가 없으니 자동으로 **'미확인' 장비**가 됩니다.

## 파일 세트 (v2)

| 파일 | 역할 |
|---|---|
| `kubejs/server_scripts/NoLootEnchant_v2.js` | 이 문서가 설명하는 파일 하나로 끝 (클라이언트·startup 파일 없음) |
| ~~`NoLootEnchant_v1.js`~~ | v2 에서 삭제(같은 커밋). v1 은 책을 남기는 설정이었습니다 |

## 무엇을 막나

| 경로 | 쓰는 훅 (1.21.1에 실제로 있는 것) | 하는 일 |
|---|---|---|
| **L1 루트 테이블** | `NativeEvents.onEvent(neoforge LootTableLoadEvent)` → `LootTable.DIRECT_CODEC` 왕복 → `event.setTable` | 테이블이 로드되는 순간 JSON 으로 바꿔 `enchant_randomly` · `enchant_with_levels` · `set_enchantments` 함수를 지우고, `set_components` 의 인첸트 키를 빼고, 마법부여 책 엔트리는 **일반 책**으로 바꿔 다시 테이블로 만들어 갈아끼웁니다. 상자(유적·엔더시티·요새·광산·고대도시·시련의 회랑), 낚시, 선물, 몹 장비 테이블까지 **한 번에** |
| **L2 몹 스폰** | `EntityEvents.spawned` | 몹이 들고/입고 나온 장비에서 `minecraft:enchantments`, 마법부여 책에서 `minecraft:stored_enchantments` 제거 |
| **L3 몹 드롭** | `EntityEvents.drops` | 떨어진 아이템에 남은 인첸트 제거 (최후 안전망). 떨어진 마법부여 책은 **같은 개수의 일반 책**으로 교체 |
| **L4 주민 거래** | `NativeEvents.onEvent(neoforge PlayerInteractEvent.EntityInteract)` | 상인(사서·떠돌이 상인·모드 상인)의 **실제 오퍼 목록**(`getOffers()`)에서 마법부여 책 결과 거래를 지웁니다 |

### L1 — 마법부여 책을 '일반 책'으로

바닐라 루트 테이블은 마법부여 책을 두 가지 모양으로 만듭니다.

1. `minecraft:book` + `enchant_randomly` / `enchant_with_levels` → 인첸트 함수가 붙으면 `enchanted_book` 이 됩니다.
   함수를 지우면 **인첸트 없는 일반 책**이 그대로 남습니다.
2. `minecraft:enchanted_book` + `set_components: {minecraft:stored_enchantments: …}`
   → 이름을 `minecraft:book` 으로 바꾸고 `stored_enchantments` 를 뺍니다.

`set_components` 의 `trim`(장식)·내구도·이름 같은 다른 컴포넌트는 건드리지 않고 인첸트 키만 뺍니다.
`KEEP_BOOKS = true` 로 두면 v1 처럼 책을 남기는 예전 동작으로 돌아갑니다(기본값은 `false`).

이 팩의 실제 루트 테이블 13,116개를 전부 통과시킨 결과: **37개 테이블에서 인첸트 함수 115개 제거**
(v1 은 24개 테이블 · 84개 — v1 이 '책이라서' 남긴 31개가 여기서 함께 빠집니다).
이 팩의 루트 테이블에는 `name: minecraft:enchanted_book` 직접 엔트리가 없어서 이름 변경은 0건이고,
모드가 그런 표를 넣으면 그때 이름 변경 경로가 동작합니다.

### L4 — 왜 `VillagerTradesEvent` 가 아니라 거래 창을 여는 순간인가

* `VillagerTradesEvent`(NeoForge 21.1.268)는 **완성된 오퍼가 아니라 `ItemListing`(거래를 만드는 공장)** 목록을 줍니다.
  결과 아이템을 보려면 `getOffer(entity, randomSource)` 를 대신 불러야 하는데, 엔티티·난수 없이 부르면
  일부 거래(지도·물약)가 깨질 수 있어 안전하지 않습니다.
* 반대로 거래 창을 열 때 쓰는 `Merchant#getOffers()` 는 **완성된 `MerchantOffer` 목록**
  (`MerchantOffers extends ArrayList`)이고 `getResult()` 로 결과 아이템을 바로 볼 수 있습니다.
  `PlayerInteractEvent.EntityInteract` 는 `Villager#mobInteract` → `openTradingScreen` **앞에서** 발생하므로,
  그 자리에서 지우면 화면에는 이미 정리된 목록이 뜹니다.
* 새로 뽑히는 거래도, **이미 책 거래를 만들어 NBT 에 저장해 둔 기존 주민**도 이 경로로 정리됩니다
  (거래 목록은 `VillagerTradingManager` 가 서버 데이터 로드마다 `NonNullList` 로 새로 만들어 넣습니다).
* 판정은 결과 아이템이 `minecraft:enchanted_book` 이거나 `minecraft:stored_enchantments` 를 가진 경우입니다.
  바닐라 사서의 책 거래(`VillagerTrades$EnchantBookForEmeralds`)는 `EnchantedBookItem` 을 만들므로 둘 다 걸립니다.
  일반 책(`minecraft:book`)을 사고파는 거래는 그대로 둡니다.

## 인첸트를 뗀 유적 갑옷 = '미확인' 장비

* Forge/감정 시스템은 등급을 `custom_data` 의 `fsys_grade` 에 저장하고, **없으면 `unidentified`** 로 봅니다
  (`Forge_Shared_v5.js` `gradeIdOf` → `GRADE_UNID`, `Forge_Server_v8.js` `stateOf` 기본값).
* 감정 창과 툴팁은 아이템 **id** 로 장비인지 판단합니다(`categoryOf` — helmet·chestplate·leggings·boots …).
  그래서 루트에서 인첸트만 빠진 갑옷은 그대로 인벤토리에 들어오면 '미확인' 카드가 뜨고,
  숫돌에서 감정해 등급·각인 칸을 뽑는 흐름에 들어갑니다.
* QA 에서 바닐라 갑옷 25종과 실제 루트에 등장하는 갑옷 20종이 모두 `categoryOf = armor`,
  `fsys_grade` 없음 → `gradeIdOf = unidentified` · 이름 `미확인` 인 것을 Forge_Shared_v5 실제 코드로 확인했습니다.

## 건드리지 않는 것

* **플레이어 장비** — `custom_data` 에 `fsys_` 로 시작하는 키(`fsys_grade` · `fsys_enh` · `fsys_lock` ·
  `fsys_seal1~6` …)가 하나라도 있으면 그대로 둡니다. 확인이 실패해도 보호 쪽으로 기웁니다.
  **예외는 수선(minecraft:mending) 하나뿐입니다** (아래 v3).
* **플레이어 사망 드롭** — `EntityEvents.drops` 는 플레이어에게도 오기 때문에, 플레이어면 그냥 지나갑니다.
* **일반 책** — 마법부여가 아닌 `minecraft:book` 은 루트·드롭·거래 어디서도 그대로입니다.
* **다른 컴포넌트** — `trim`·내구도·이름 등은 유지하고 인첸트 키만 뺍니다.

## v3 추가 — 수선은 보호 장비에서도 뗍니다 (2026-12-15)

형락님 지시: **"각인에 수선은 빼버려 서버에 수선은 존재안하게해야해"**

* 각인 후보표(`Forge_Shared_v5.js` `ENCH`·`KIND_ENCHANTS`)에서 `minecraft:mending` 을 뺐고,
  이 파일은 루트·몹·드롭 경로에서 수선만은 **`fsys_*` 보호 장비에서도** 뗍니다.
  (L2·L3 에서 `stripBlockedFromComponent` — 인첸트 컴포넌트를 비우고 남은 마법부여만 다시 붙입니다.)
  빠지는 것은 `minecraft:mending` 키 하나라서 다른 마법부여·강화·등급·각인 칸은 그대로입니다.
* L1 테이블 JSON 에서도 `minecraft:enchantments` · `minecraft:stored_enchantments` 안에 수선 키가
  어떤 모양으로 남아 있든 한 번 더 지웁니다(모드가 다른 함수로 넣는 경우용 마지막 그물).
* 플레이어 인벤토리·엔더 상자 쪽 정리와 `/수선정리`(OP 2) 는 **`NoMending_v1.js`** 가 맡습니다.
  접속할 때와 플레이 중 2초마다 훑어서 이미 붙어 있는 수선을 지웁니다(`forge.md` 참고).

## 로그 · 확인

* `logs/kubejs/server.log` → `[NoLootEnchant]` 로 시작하는 줄
  * 고친 테이블마다 한 줄: `[NoLootEnchant] minecraft:chests/end_city_treasure → 인첸트 14개 제거`
  * 시작 요약: `루트 정리 — 테이블 1183개 확인 · 37개 수정 · 인첸트 함수 115개 제거 · 마법부여책 0개를 일반 책으로 · 책 인첸트 유지 0개 · 실패 0개 · 000ms`
  * 실패한 테이블은 **원본 그대로 두고** 경고만 남깁니다(게임이 테이블을 건너뛰는 일이 없습니다).
* 인게임 `/루트인첸` (OP 2) — L1/L2/L3/L4 현황과 실패 목록을 채팅으로 보여 줍니다.
* 게임이 실제로 읽은 테이블을 눈으로 보려면 `/kubejs export debug` → `local/kubejs/export/` 의 JSON.

## 확인한 사실 (2026-12-15)

* `kubejs-neoforge-2101.7.2-build.381.jar`: 루트 테이블 이벤트 없음, `EntityEvents` 에 `interact` 없음,
  `NativeEvents.onEvent` 는 `(Class, Consumer)` 로 네오포지 게임 버스에 그대로 붙습니다.
* `neoforge-21.1.268-universal.jar`: `LootTableLoadEvent`(`getName`/`getTable`/`setTable`/`getRegistries`),
  `PlayerInteractEvent$EntityInteract`(`getTarget`), `PlayerEvent.getEntity`,
  `VillagerTradingManager` 가 `NonNullList` 로 만든 목록을 `VillagerTradesEvent`/`WandererTradesEvent` 로 넘김.
* 1.21.1 공식 매핑(`client.txt`): `LootTable.DIRECT_CODEC`, `RegistryOps.create`,
  `DataComponents.ENCHANTMENTS`/`STORED_ENCHANTMENTS`/`CUSTOM_DATA`, `ItemStack.isEnchanted`/`has`/`remove`/`getCount`/`setCount`,
  `CustomData.copyTag`, `LivingEntity.getAllSlots`, `ItemEntity.getItem`/`setItem`,
  `BuiltInRegistries.ITEM` + `Registry.getKey`, `MerchantOffer.getResult`, `MerchantOffers extends ArrayList`.
* KubeJS 1.21 소스: 서버 스크립트는 **데이터팩을 모으는 단계**에서 로드되므로 루트 테이블이 읽히기 **전에** 훅이 등록됩니다.
* QA(`noloot_qa/run.py`, 통과 89 · 실패 0): static · api(jar 대조) · corpus(13,116개 테이블 전수, 참조 구현과 완전 일치·멱등) ·
  runtime(L1/L2/L3/L4 목 이벤트, 보호, 플레이어 예외, 실패 경로, `KEEP_BOOKS` 스위치, `/루트인첸`) · unid(미확인 판정).
  `forge_qa/run_v14.py` · `forge_qa/run_tooltip.py` 도 ALL PASS.
* 수선 전용 QA 는 `mending_qa/run.py` (2026-12-15 ALL PASS) — 보호 장비·책에서 수선만 떨어지는지,
  L1 테이블 JSON 의 수선 키가 지워지는지, 각인 표·칸·컴포넌트에서 수선이 빠졌는지 assert 262건.

## 남은 위험 · 나중에 볼 것

* 루트 테이블 JSON 왕복은 코덱을 쓰기 때문에, 아주 특이한 모드 테이블은 encode/parse 가 실패할 수 있습니다.
  그때는 로그에 남고 그 테이블만 원본으로 남습니다(다른 테이블·게임 진행에는 영향 없음).
* 몹이 **이미 스폰된 뒤에** 장비를 주워 입는 경우(예: 좀비가 땅에 떨어진 검을 줍는 것)는 L2 가 잡지 못합니다.
  그때는 L3(드롭)에서 인첸트가 떨어지고, 플레이어가 만든 `fsys_` 장비는 그대로 보호됩니다.
* L2 에서 몹이 **들고 있는** 마법부여 책은 아이템 종류를 갈아 끼우기 어려워 `stored_enchantments` 만 뗍니다
  (빈 마법부여 책 아이템이 남을 수 있음). 바닥에 **떨어진** 책은 L3 에서 일반 책으로 교체됩니다.
* 거래 차단은 **플레이어가 상인을 우클릭하는 순간**에 걸립니다. `Player#interactOn` 을 거치지 않고
  `Merchant#getOffers()` 를 직접 읽어 자동 거래하는 모드·자동화는 이 훅을 건너뛸 수 있습니다.
  서버에 그런 모드를 넣게 되면 그때 `VillagerTradesEvent` 쪽에 `ItemListing` 클래스 이름 기반 필터를 추가로 검토합니다.
* `/give`, 크리에이티브, OP 명령으로 주는 것은 이 파일의 범위가 아닙니다.
* 모드가 `enchant_randomly`·`set_components` 가 아닌 **자체 함수**로 인첸트를 붙이는 테이블은 잡지 못합니다
  (그 모드의 함수 이름을 `BLOCKED_FUNCS` 에 추가하면 됩니다).
