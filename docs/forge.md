# ⚒ 모루 강화 · 🔮 숫돌 감정 · ◆ 마법부여대 각인 (Forge v9 · Appraise v1 · Engrave v2)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준.
**모루 우클릭 = 장비 강화, 숫돌 우클릭 = 장비 감정, 마법부여대 우클릭 = 마력 각인.**
바닐라 모루·숫돌·인챈트 화면은 열리지 않습니다(Shift+우클릭 포함).
**2026-12-15 갱신** — 감정 등급 7단계와 「진짜 마법부여」 랜덤 각인을 넣었습니다.

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/Forge_Shared_v5.js` | 등급 확률표·인첸트 후보표·강화 표·재료 아이템 등록 (startup — **게임 재시작 필요**) |
| `kubejs/server_scripts/Forge_Server_v8.js` | 강화/분해/잠금, 인첸트 컴포넌트 기록, 명령어, `global.ForgeCore` |
| `kubejs/server_scripts/Appraise_Server_v1.js` | 숫돌 우클릭·`/감정`, 등급 추첨·비용 차감 |
| `kubejs/server_scripts/Engrave_Server_v1.js` | 마법부여대 우클릭·`/각인`, 랜덤 마법부여 적용/해제 |
| `kubejs/client_scripts/Forge_Client_v14.js` | 강화 창(강화·분해·잠금 3탭) + 5타 단조 미니게임 + 아이템 툴팁 |
| `kubejs/client_scripts/Appraise_Client_v1.js` | 장비 감정 창(에메랄드·금박 감정대 · 수정구 연출) |
| `kubejs/client_scripts/Engrave_Client_v1.js` | 마력 각인 창(각인 칸 0~6 · 랜덤 각인) |
| `kubejs/assets/kubejs/textures/gui/forge_v15/` | 강화 창 텍스처 27장 |
| `kubejs/assets/kubejs/textures/gui/appraise_v1/` | 감정 창 텍스처 22장 (제이드 + 금박 + 수정구) |
| `kubejs/assets/kubejs/textures/gui/engrave_v1/` | 각인 창 텍스처 18장 (딥 네이비 + 룬) |

## 감정 등급 (숫돌 · 1회 **10,000원**)

| 등급 | 확률 | 각인 칸 | 최대 인첸트 Lv | 색 |
|---|---|---|---|---|
| 노말 normal | 44.4% | 0칸 (각인 불가) | — | 회색 |
| 고급 uncommon | 30% | 1칸 | Lv.2 | 초록 |
| 레어 rare | 15% | 2칸 | Lv.3 | 파랑 |
| 에픽 epic | 7% | 3칸 | Lv.4 | 보라 |
| 유니크 unique | 2.3% | 4칸 | Lv.5 | 주황 |
| 레전드리 legendary | 1% | 5칸 | Lv.6 | 진홍 |
| 신화 mythic | 0.3% | 6칸 | Lv.7 | 자홍 |

- 확률은 `GRADES` 표의 `weight`(0.01% 단위 정수, 합 10000) 하나로만 계산합니다.
- 감정 전에는 `unidentified`(미확인) — 각인 불가. 감정하면 등급이 새로 뽑히고,
  **재감정도 같은 10,000원**입니다. 등급이 낮아져 칸이 줄면 넘치는 칸의 각인과
  해당 마법부여가 실제 인첸트 컴포넌트에서도 함께 정리됩니다.
- 비용은 Numismatics 은행 잔액에서 먼저 빼고, 모자라면 금 주괴 1개 = 100원으로 채웁니다.
  둘 다 모자라면 감정되지 않고, 서버가 이유를 돌려줍니다.

## 각인 (마법부여대 · 1회 마력 결정 1개 + 경험치 3Lv)

- 고른 칸에 그 장비 종류에 실제로 붙는 **바닐라 마법부여** 하나가
  1 ~ min(등급 최대 Lv, 그 인첸트 최대 Lv) 레벨로 무작위로 새겨집니다.
  같은 장비의 다른 칸과 같은 인첸트는 나오지 않습니다.
- 칸을 비우는 것은 무료입니다.
- 재료가 모자라면 자수정 조각 4개 = 마력 결정 1개로 대체합니다.
- 장비 종류별 후보(`KIND_ENCHANTS`): 검·도끼·곡괭이·삽·괭이·가위·낚싯대·활·석궁·삼지창·철퇴·
  투구·흉갑·각반·부츠·방패·겉날개. (예: 수선·무한·섬세한 손길처럼 최대 1레벨인 인첸트는 1레벨 고정)

## 마법부여 API — 1.21.1 jar 바이트코드로 확인한 것만 씁니다

| 하는 일 | 호출 |
|---|---|
| 읽기 | `stack.getOrDefault(DataComponents.ENCHANTMENTS, ItemEnchantments.EMPTY)` → `keySet()` · `getLevel(Holder)` · `size()` |
| 비우기 | `stack.remove(DataComponents.ENCHANTMENTS)` (실패 시 `set(..., ItemEnchantments.EMPTY)`) |
| 붙이기 | `stack.enchant(Holder<Enchantment>, int)` — `Mutable.upgrade` 와 같은 경로 |
| Holder 얻기 | `server.registryAccess().registryOrThrow(Registries.ENCHANTMENT).getHolder(ResourceLocation)` |
| 이름/최대레벨 | `Holder.getRegisteredName()` · `Holder.value().getMaxLevel()` |

`applyEnchantComponent` 는 **우리가 관리하던 칸의 인첸트만 지우고 다시 붙입니다** —
루트·명령어로 생긴 다른 인첸트는 지우지 않습니다. 붙인 뒤 레벨을 되읽어 검증합니다.

## 저장 위치

아이템의 `minecraft:custom_data` 안에

```
fsys_enh     : 강화 수치 (0~20)
fsys_lock    : 잠금 (0/1)
fsys_grade   : 감정 등급 (unidentified/normal/uncommon/rare/epic/unique/legendary/mythic)
fsys_seal1~6 : 각인 칸 — "인첸트id@레벨" (빈 칸은 "")
```

실제 효과는 같은 아이템의 `minecraft:enchantments` 컴포넌트가 담당하므로,
툴팁·바닐라 효과·다른 모드가 모두 그대로 인식합니다.

## 명령어 (OP, 권한 2)

| 명령 | 동작 |
|---|---|
| `/강화` · `/강화 관리` · `/강화 점검` | 강화 창 / 관리자 무료 창 / 점검 토글 |
| `/감정` | 일반 감정 창 (OP여도 10,000원) |
| `/감정 관리` | 관리자 무료 감정 창 |
| `/감정 점검` | 감정만 잠그는 점검 토글 (강화·각인 점검과 별도) |
| `/각인` | 일반 각인 창 (OP여도 재료 필요) |
| `/각인 관리` | 관리자 무료 각인 창 |
| `/각인 점검` | 각인 점검 토글 |

### 관리자 무료 세션

- 무료는 **명령으로 연 관리자 창에서만** 적용됩니다(강화/감정/각인 각각 따로).
- 창을 닫거나(`forge:close` / `appraise:close` / `engrave:close`), 다른 쪽 창을 열면 세션이 풀립니다.
- 판정은 서버가 `세션 + 권한(>=2)`을 함께 확인합니다. 클라이언트가 보낸 값은 믿지 않습니다.

## 화면

- **강화 창** — 3탭(강화/분해/잠금), 5타 단조 미니게임, 확률 카드, 장비 목록.
  강화 탭 오른쪽 「각인 정보」에 등급과 칸별 마법부여가 보입니다.
- **감정 창** — 가운데 수정구가 빛을 모았다가 터지며 등급 카드가 열립니다.
  오른쪽에 등급 확률표(내 등급 강조), 아래에 비용·현재 각인·[감정하기]/[재감정].
- **각인 창** — 장비 카드 아래 각인 칸 6개(등급만큼만 열림, 나머지는 —).
  칸을 고르면 [랜덤 각인]/[교체 각인], 찬 칸은 [칸 비우기].
- 아이템 툴팁에 `[신화] 각인 6칸 · 최대 Lv.7` + 칸별 마법부여가 표시됩니다.

## 이번 갱신에서 고친 것

1. 커스텀 각인 12종(흡혈·보스·출혈·번개·3×3 채굴·자동 제련·재파종·자석·낙하·경험치)을 **전부 제거**하고
   실제 마법부여로 교체했습니다. 관련 이벤트(`EntityEvents.beforeHurt` 의 흡혈/번개,
   `BlockEvents.broken` 의 3×3·제련·재파종, `PlayerEvents.tick` 의 자석, 처치 경험치)도 걷어냈습니다.
2. 강화 수치는 그대로 속성(AttributeModifier)으로 적용하고, 속성이 안 먹는 환경에서만 피해 보정을 합니다.
3. 감정 창·각인 창을 각각 독립 화면으로 만들고 텍스처를 새로 그렸습니다.
4. `forge_qa/run_v14.py` 에 감정·각인·인첸트 단위 테스트를 더했습니다(총 266 assert).

## 아직 남은 것

- 강화 재료 5종은 상점(`Shop_Server_v12.js`)에서 살 수 있습니다.
- 감정·각인 결과의 인게임 확인(형락님 테스트) 전입니다.
