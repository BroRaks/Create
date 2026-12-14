# 🛡️ 루트·드롭 인첸트 장비 차단 (NoLootEnchant v1)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 형락님 요청(2026-12-15) **"인첸트되어있는 장비 안나오게"**.
바닐라 인첸트는 이미 막혀 있는데(`forge.md` — 마법부여대·모루 차단, 마력 각인으로 대체),
구조물 상자·유적·엔더시티·낚시·몹 장비 같은 **루트**로는 인첸트된 다이아 장비가 그대로 나와서
각인을 하지 않고도 인첸트 장비를 얻는 길이 남아 있었습니다. 그 길을 세 겹으로 막습니다.

## 파일 세트 (v1)

| 파일 | 역할 |
|---|---|
| `kubejs/server_scripts/NoLootEnchant_v1.js` | 이 문서가 설명하는 파일 하나로 끝 (클라이언트·startup 파일 없음) |

## 무엇을 막나

| 경로 | 쓰는 훅 (1.21.1에 실제로 있는 것) | 하는 일 |
|---|---|---|
| **L1 루트 테이블** | `NativeEvents.onEvent(neoforge LootTableLoadEvent)` → `LootTable.DIRECT_CODEC` 왕복 → `event.setTable` | 테이블이 로드되는 순간 JSON 으로 바꿔 `enchant_randomly` · `enchant_with_levels` · `set_enchantments` 함수를 지우고 다시 테이블로 만들어 갈아끼웁니다. 상자(유적·엔더시티·요새·광산·고대도시·시련의 회랑), 낚시, 선물, 몹 장비 테이블까지 **한 번에** 해당됩니다 |
| **L2 몹 스폰** | `EntityEvents.spawned` | 몹이 들고/입고 나온 장비에서 `minecraft:enchantments` 컴포넌트 제거 |
| **L3 몹 드롭** | `EntityEvents.drops` | 떨어진 아이템에 남은 `minecraft:enchantments` 제거 (최후 안전망) |

### 왜 LootTableLoadEvent 인가

* KubeJS 1.21.1 에는 **루트 테이블 이벤트가 없습니다.** 1.20.1 의 `ServerEvents.chestLootTables` ·
  `entityLootTables` 같은 것은 없어졌고, 대안은 데이터팩 파일 교체나 LootJS 입니다. 이 팩에는 LootJS 가 없습니다.
* 그래서 KubeJS 가 열어 둔 문인 `NativeEvents`(네오포지 이벤트 직결)로 `LootTableLoadEvent` 를 잡습니다.
  `LootTableLoadEvent`(`net.neoforged.neoforge.event`, NeoForge 21.1.268 실존)는 **루트 테이블마다 하나씩**,
  데이터팩 로드·`/reload` 때마다 발생하고 `getName` · `getTable` · `getRegistries` · `setTable` 을 줍니다.
* 테이블을 고치는 방법은 하나뿐입니다: `LootTable.DIRECT_CODEC`(데이터팩이 이 테이블을 읽을 때 쓰는 바로 그 코덱,
  `LootDataType` 이 참조하는 필드)으로 ① JSON 으로 풀고 ② 함수를 지우고 ③ 다시 테이블로 파싱해 `setTable`.
  `RegistryOps.create(JsonOps.INSTANCE, event.getRegistries())` 를 써서 인첸트 홀더까지 그대로 해석됩니다.
* 지울 함수가 없는 테이블(대부분)은 **다시 파싱하지 않고** 그대로 둡니다. 그래서 원본과 같은지는
  "함수 배열만 줄고 나머지는 그대로" 로 확인됩니다(QA 에서 13,116개 테이블 전수 비교).

## 건드리지 않는 것

* **마법부여 책** — 루트의 책 엔트리는 `minecraft:book` + `enchant_*` 로, 인첸트 함수가 붙으면
  `enchanted_book` 이 됩니다. 장비가 아니므로 그대로 둡니다. 막고 싶으면 파일 맨 위 `KEEP_BOOKS = false`.
  (책의 인첸트는 `stored_enchantments` 컴포넌트에 들어가고, `ItemStack.isEnchanted()` 는 `enchantments` 만 봅니다.
  그래서 L2/L3 가 책을 건드릴 일도 없습니다.)
* **플레이어 장비** — `custom_data` 에 `fsys_` 로 시작하는 키(`fsys_grade` · `fsys_enh` · `fsys_lock` ·
  `fsys_seal1~6` … 강화·감정·각인 시스템이 붙인 키)가 하나라도 있으면 절대 건드리지 않습니다.
  확인이 실패해도 보호 쪽으로 기웁니다.
* **플레이어 사망 드롭** — `EntityEvents.drops` 는 플레이어에게도 오기 때문에, 플레이어면 그냥 지나갑니다.
* **다른 컴포넌트** — `set_components` 안의 `trim`(장식) 같은 것은 그대로 두고 `minecraft:enchantments` 키만 뺍니다.

## 로그 · 확인

* `logs/kubejs/server.log` → `[NoLootEnchant]` 로 시작하는 줄
  * 고친 테이블마다 한 줄: `[NoLootEnchant] minecraft:chests/end_city_treasure → 인첸트 함수 14개 제거`
  * 시작 요약: `루트 정리 — 테이블 1183개 확인 · 24개 수정 · 인첸트 함수 84개 제거 · 마법부여 책 유지 14개 · 실패 0개 · 000ms`
  * 실패한 테이블은 **원본 그대로 두고** 경고만 남깁니다(게임이 테이블을 건너뛰는 일이 없습니다).
* 인게임 `/루트인첸` (OP 2) — L1/L2/L3 현황과 실패 목록을 채팅으로 보여 줍니다.
* 게임이 실제로 읽은 테이블을 눈으로 보려면 `/kubejs export debug` → `local/kubejs/export/` 의 JSON.

## 확인한 사실 (2026-12-15)

* `kubejs-neoforge-2101.7.2-build.381.jar` 바이트코드: 루트 테이블 이벤트 없음, `NativeEvents.onEvent` 는
  `(Class, Consumer<Event>)` 로 네오포지 게임 버스에 그대로 붙습니다.
* `neoforge-21.1.268-universal.jar`: `LootTableLoadEvent` 의 `getName` · `getTable` · `setTable` · `getRegistries` 확인.
* 1.21.1 공식 매핑(`client.txt`): `LootTable.DIRECT_CODEC`, `RegistryOps.create`,
  `DataComponents.ENCHANTMENTS`/`CUSTOM_DATA`, `ItemStack.isEnchanted`/`remove`/`get`,
  `CustomData.copyTag`, `LivingEntity.getAllSlots`, `ItemEntity.getItem` 확인.
  `ItemStack.isEnchanted` 바이트코드가 `DataComponents.ENCHANTMENTS`(k)와 `ItemEnchantments.EMPTY`(a)만 보는 것도 확인.
* KubeJS 1.21 소스: 서버 스크립트는 **데이터팩을 모으는 단계**(`ServerScriptManager.createPackResources`)에서 로드되므로,
  루트 테이블이 읽히기 **전에** 이 훅이 등록됩니다. 그래서 한 번 켜 두면 첫 월드 열기부터 적용됩니다.
* 이 팩의 실제 루트 테이블 13,116개(바닐라 1183 + 모드 11,933)를 전부 통과시킨 결과:
  **24개 테이블에서 장비 인첸트 함수 84개 제거 · 마법부여 책 14개 유지 · 책만 있는 13개 테이블은 그대로**.
  제거·유지 판단이 참조 구현과 완전히 일치했고, 두 번 통과시켜도 추가 변경이 없습니다(멱등).

## 남은 위험 · 나중에 볼 것

* 루트 테이블 JSON 왕복은 코덱을 쓰기 때문에, 아주 특이한 모드 테이블은 encode/parse 가 실패할 수 있습니다.
  그때는 로그에 남고 그 테이블만 원본으로 남습니다(다른 테이블·게임 진행에는 영향 없음).
* 몹이 **이미 스폰된 뒤에** 장비를 주워 입는 경우(예: 좀비가 땅에 떨어진 검을 줍는 것)는 L2 가 잡지 못합니다.
  그때는 L3(드롭)에서 인첸트가 떨어지고, 플레이어가 만든 `fsys_` 장비는 그대로 보호됩니다.
  (스폰 뒤에 갈아입히는 모드가 있다면 L2 를 `EntityEvents.death` 로도 한 번 더 걸 수 있습니다.)
* 마을 주민 거래·상점 판매처럼 루트가 아닌 경로는 이 파일의 범위가 아닙니다.
