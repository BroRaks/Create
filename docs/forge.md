# ⚒ 모루 강화·수리 · 🔮 숫돌 감정 · ◆ 마법부여대 각인 (Forge v9 · Appraise v2 · Engrave v2)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준.
**모루 우클릭 = 장비 강화·수리·잠금, 숫돌 우클릭 = 장비 감정, 마법부여대 우클릭 = 마력 각인.**
바닐라 모루·숫돌·인챈트 화면은 열리지 않습니다(Shift+우클릭 포함).
**2026-12-15 갱신** — 모루 창은 탭 3종(**강화 · 수리 · 잠금**, 숫자키 1·2·3)입니다.
**2027-01-01 강화 보너스** — 무기 공격력 **+0.8/단계**(기존 +0.5) · 방어구 방어력 **+1.0/단계**(기존 +0.5 · `Forge_Shared_v5.BONUS.ATK_PER/ARMOR_PER`) — 방어력 개편 밸런스(`docs/rpg-balance.md` §7).
**강화 중 장비가 파괴되면 서버 전체 채팅에 공지가 올라갑니다** (`[강화 파괴] … +6 → +7 강화 도전 중 [레어] 다이아몬드 검이 산산조각 났습니다!`).
**6강 이상 강화에 성공하면 서버 전체 채팅에 축하 공지가 올라갑니다** (`[강화 성공] … +5 → +6 [레어] 다이아몬드 검 강화에 성공했습니다! 축하합니다!` — +5 이하 성공은 개인 알림만).
「분해」 탭은 형락님 요청("분해기능 빼버려")으로 없앴습니다 — 장비를 재료로 되돌리는 경로가 서버·클라·공통에서 모두 빠졌습니다.
같은 날 수리비를 대폭 올렸습니다 (기본가 5~10배 · 등급 배수 최대 5.5 · 강화 보정 +6%/단계 · 최소 1,000원).
수리비가 새 장비 값보다 비싸지지 않도록 **상점 장비 34종 구매가도 완전 수리비 × 2.5 이상으로 함께 올렸습니다**
(카탈로그 v14 · [economy.md](economy.md)).

**2026-12-22 v19** — 강화 골드 곡선을 1.6배 → 약 1.35배로 완만화했습니다(형락님 "지금도 강화하는데 너무 빡세네").
`COST_TABLE` 의 골드만 바뀌고 강화석 개수·확률·파괴/하락 구간·수리비(`REPAIR`)·보너스(`BONUS`)는 그대로입니다.

| 구간 | v19 골드 (이전 1.6배) | 강화석 |
|---|---|---|
| +0→+5 | 1,000 · 1,400 · 1,800 · 2,500 · 3,300 (→ 1,000 · 1,600 · 2,500 · 4,000 · 6,500) | 1·1·2·2·3 |
| +5→+10 | 4,500 · 6,000 · 8,100 · 11,000 · 18,000 (→ 10,000 · 16,000 · 26,000 · 42,000 · 67,000) | 4·5·6·8·10 |
| +10→+15 | 24,000 · 32,000 · 44,000 · 59,000 · 80,000 (→ 108,000 · 172,000 · 275,000 · 440,000 · 705,000) | 13·16·20·25·32 |
| +15→+20 | 108,000 · 145,000 · 195,000 · 260,000 · 350,000 (→ 1,130,000 · 1,800,000 · 2,890,000 · 4,620,000 · 7,400,000) | 40·50·64·80·100 |

- +0→+20 골드 합계 **19,716,600원 → 1,354,600원**. 상세 전후 체감표(빵·다이아 개수)는 [economy.md](economy.md) §0 v26.
- 같은 날 상점 강화 재료 5종 구매가도 함께 내렸습니다(카탈로그 v26): 강화석 5,000→**2,500** · 마력 결정 15,000→**7,500** ·
  성공률 보석 50,000→**20,000** · 하락 방지권 80,000→**30,000** · 파괴 방지석 150,000→**50,000** (매입가 0 유지).
  **startup 스크립트 변경이라 서버·클라이언트 모두 게임을 완전히 재시작해야 적용됩니다.**

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/Forge_Shared_v5.js` | 등급 확률표·인첸트 후보표·강화 표·재료 아이템 등록 + `global.ForgeCore = {}` 그릇 (startup — **게임 재시작 필요**) |
| `kubejs/server_scripts/Forge_Server_v9.js` | 강화/수리/잠금, 인첸트 컴포넌트 기록, 명령어, `global.ForgeCore` 속성 채우기, 바닐라 창 차단 가드 |
| `kubejs/server_scripts/Appraise_Server_v2.js` | 숫돌 우클릭·`/감정`, 등급 추첨·비용 차감 |
| `kubejs/server_scripts/Engrave_Server_v2.js` | 마법부여대 우클릭·`/각인`, 랜덤 마법부여 적용/해제 |
| `kubejs/server_scripts/NoMending_v1.js` | 수선(minecraft:mending) 차단 — 접속·2초마다 인벤토리·엔더 상자 정리, `/수선정리` |
| `kubejs/startup_scripts/NoMending_Shared_v1.js` | `global.NoMending = {}` 그릇만 만드는 startup 파일 (서버가 속성만 채움) |
| `kubejs/client_scripts/Forge_Client_v15.js` | 강화 창(강화·수리·잠금 3탭) + 5타 단조 미니게임 + 아이템 툴팁 + 바닐라 화면 가드 |
| `kubejs/client_scripts/Appraise_Client_v1.js` | 장비 감정 창(에메랄드·금박 감정대 · 수정구 연출) |
| `kubejs/client_scripts/Engrave_Client_v1.js` | 마력 각인 창(각인 칸 0~6 · 랜덤 각인) |
| `kubejs/assets/kubejs/textures/gui/forge_v15/` | 강화 창 텍스처 27장 |
| `kubejs/assets/kubejs/textures/gui/appraise_v1/` | 감정 창 텍스처 23장 (제이드 + 금박 + 수정구 + 황동 동전) |
| `kubejs/assets/kubejs/textures/gui/engrave_v1/` | 각인 창 텍스처 18장 (딥 네이비 + 룬) |

## ⚠ KubeJS 1.21 — `global` 은 startup 에서만 키를 만들 수 있습니다 (2026-12-15)

KubeJS 1.21.1(2101.7.2)부터 **server/client 스크립트는 `global` 에 새 키를 넣을 수 없습니다**.
`global.ForgeCore = { … }` 처럼 쓰면
`'global' cannot be assigned to in client or server scripts` 로 **그 스크립트 전체가 로드 실패**합니다.
2026-12-15 서버에서 이 한 줄 때문에 `Forge_Server_v8.js`(당시 파일) 가 로드되지 않아
모루 창·각인 창·감정 창이 하나도 열리지 않았습니다(로그: `[Engrave] global.ForgeCore 가 없습니다 …`).

- ✅ 키는 `Forge_Shared_v5.js`(startup)의 `global.ForgeCore = {}` 에서 만들고
- ✅ `Forge_Server_v9.js`(server)는 그 객체의 **속성만** 채웁니다
  (문서 규칙: “An object stored under a key is still an ordinary object, so a server script can change its contents”).
- ✅ `forge_qa/run_v14.py` 의 `global` 검사가 server/client 스크립트의 `global.X =` 를 막습니다.

## ⚠ 바닐라 창 차단 — `event.cancel()` 규칙 (2026-12-15 근본 수정)

형락님: "인첸트 테이블하고 모루 아직도 열면 기본 마크 창떠" · "모루는 각인창 뜨다가 꺼지면서 기본 마크 모루창으로 바뀌어"

**원인은 `event.cancel()` 을 `try/catch` 로 감싼 것이었습니다.**

- KubeJS 의 `KubeEvent.cancel()` 은 **EventExit 예외를 던져** 핸들러를 즉시 빠져나가고,
  `EventHandler` 가 그 예외를 받아 `EventResult.INTERRUPT_FALSE` 로 바꾼 뒤
  `KubeJSBlockEventHandler.rightClick` 이 `PlayerInteractEvent.RightClickBlock.setCanceled(true)` 를 부릅니다
  (이때 바이트코드상 `useBlock = TriState.FALSE`, `useItem = TriState.FALSE` 까지 같이 들어갑니다 — NeoForge 21.1.268).
- rhino 는 Java 예외를 JS `catch` 에서 그대로 잡습니다. 그래서
  `try { event.cancel() } catch (e) { event.canceled = true }` 는 **예외를 먹어** 취소를 통째로 무효화했습니다
  (`event.canceled = true` 대입도 Java 객체라 실패). 결과적으로 서버가 `AnvilBlock.useWithoutItem` 을 실행해
  바닐라 `AnvilMenu`/`EnchantmentMenu`/`GrindstoneMenu` 를 열고, 우리 창을 덮어썼습니다.
- 취소가 제대로 걸리면 `ServerPlayerGameMode.useItemOn` 이 `if (event.isCanceled()) return …` 로 **조기 반환**합니다.
  `useBlock=FALSE` 만으로는 부족합니다 — 빈손 클릭이면 `useItem` 블록을 건너뛰고 `useWithoutItem` 까지 갈 수 있습니다.

**그래서 세 겹으로 막습니다.**

| 겹 | 위치 | 하는 일 |
|---|---|---|
| 1 | `Forge_Server_v9.js` `installClickGuard()` | NeoForge 원본 `RightClickBlock`(LOWEST)에 `setUseBlock(FALSE)` · `setUseItem(FALSE)` · `setCanceled(true)` — 모루 3종 + 마법부여대 + 숫돌 |
| 2 | `BlockEvents.rightClicked` 핸들러 | 창 열기(`openForgeNormal` / `openEngrave` / `openAppraise`) → **맨 마지막에** `event.cancel()` (try/catch 금지) |
| 3 | `Forge_Client_v15.js` `registerVanillaScreenGuard()` | `ScreenEvent$Opening` 에서 **정확히 바닐라 `AnvilScreen` / `EnchantmentScreen`** 만 열리지 않게 막고, 방금 열린 바닐라 컨테이너는 서버에 닫으라고 알림 |

**규칙 (새 코드에도 그대로 적용)**

1. `event.cancel()` 은 **절대** `try/catch` 로 감싸지 않는다. 감싸면 취소가 사라진다.
2. `event.cancel()` 은 핸들러의 **마지막 문장**이다 — 그 뒤 코드는 실행되지 않는다.
3. 창은 `MAIN_HAND` 에서만 연다(양손에 대해 이벤트가 두 번 온다) — 취소는 양손 모두.
4. `forge_qa/run_v14.py` 의 `vanilla_guard` 검사가 이 규칙을 고정한다
   (감싼 cancel · 마지막이 아닌 cancel · 하드 가드 누락 · 클라 가드 누락을 모두 실패로 잡는다).

## ⚠ 패킷의 참·거짓 — `Boolean(data[key])` 금지 (2026-12-15 근본 수정)

형락님(23:43): **"각인은 이제 관리자 무료 풀렸는데 강화는 아직도 걸려있어"**
형락님(23:55): **"/강화 관리에서는 강화가 되고 /강화는 지금 안되네 무료떠있고"**

KubeJS 의 `CompoundTag` 는 `data[key]` 로 **Tag 객체**를 돌려줍니다. 숫자 0 을 담은 태그도 객체라서
`Boolean(...)` 이 **항상 true** 입니다. 즉 `Boolean(data[key])` 는 "값"이 아니라 "키가 있는지"를 보는 코드입니다.

| 자리 | 예전 동작 | 결과 |
|---|---|---|
| `Forge_Client_v15.js` `nbtBool` | 서버가 `freeAdmin: 0` 을 보내도 true | `/강화` 창에 「관리자 무료」 배지·비용 '무료' 가 계속 뜸 |
| `Forge_Server_v9.js` `nbtBool` | 클라가 보낸 `protect:0`·`luck:0`·`downProtect:0` 을 전부 "켜짐"으로 읽음 | **"파괴 방지석이 없습니다 — 보유 0개"** 로 강화가 막힘 (버튼이 안 먹힘) |
| 같음 | `lock:0` 도 "잠금"으로 읽힘 | 잠금 해제가 안 됨 |

`/강화 관리` 창은 무료 세션이라 촉매 검사를 건너뛰어 정상 동작했습니다 — 그래서 "관리에서는 되고 /강화는 안 된다"로 보였습니다.
각인·감정 창이 멀쩡했던 이유는 그 두 클라이언트가 `readPacket()` 으로 값을 **숫자로 먼저 꺼내** 쓰고 있었기 때문입니다.

**규칙**
1. 패킷 값은 반드시 `getDouble`/`getInt`/`getBoolean`/`getString` 으로 꺼내서 **값**으로 판단한다.
   `Boolean(data[key])` · `String(data[key])` 같은 원본 Tag 접근은 금지 (문자열은 따옴표까지 붙습니다).
2. 클라이언트는 `readPacket(d)` 처럼 한 번 변환해 쓰고, 원본 `event.data` 를 화면 코드로 넘기지 않는다.
3. `forge_qa/run_v14.py` 의 `packet_bool` 검사가 `Boolean(data[key])` 패턴과 `Number(d.freeAdmin) === 1` 을 막고,
   목(`test_forge/mocks.js` 의 `FakeCompound`)도 실제처럼 Tag 객체를 돌려줘서 이 함정을 QA 가 잡는다.

## ⚠ 관리자 무료 세션 — 창 번호(`win`)까지 맞아야 무료 (2026-12-15)

세션 플래그 하나만 보고 무료를 판정하던 구조는 "옛 세션이 남아 있으면 OP의 일반 창도 무료"가 될 수 있었습니다.
지금은 창마다 번호를 붙입니다.

- `openAdminForge()` → `ADMIN_WIN[pkey] += 1` (1 이상), `openForgeNormal()` → 세션 해제 + `ADMIN_WIN[pkey] = 0`
- 서버는 `forge:open_anvil` 에 `win` 을 실어 보내고, 클라는 `forge:enhance` / `forge:repair` 에 그 번호를 되돌려 보냅니다.
- `freeOf(player, win)` = 세션 && 권한 2 && `win > 0` && `win === ADMIN_WIN[pkey]`
- 그래서 세션이 남아 있어도 일반 창(win=0)은 무료가 아니고, 관리 창을 닫으면 즉시 유료로 돌아갑니다.

## 수리 (모루 · 「수리」 탭)

- 손상된(내구도가 줄어든) 장비만 수리합니다. 가득 찬 장비는 버튼이 `수리 불필요` 로 잠기고
  `수리할 필요가 없습니다 — 내구도가 가득 찼습니다` 안내가 뜹니다. 내구도가 없는 아이템은 수리 불가.
- **잠긴 장비도 수리할 수 있습니다** (잠금은 강화·각인만 막습니다). 강화 수치·감정 등급·각인 칸·
  실제 마법부여 컴포넌트는 그대로 두고 `minecraft:damage` 만 0 으로 되돌립니다.
- 수리비(원) = **기본가 × 손상 비율 × 등급 배수 × (1 + 0.06 × 강화 단계)** → 10원 단위 반올림, 최소 1,000원.
  Numismatics 은행 잔액에서 먼저 빼고, 모자라면 금 주괴 1개 = 100원으로 채웁니다.
  `/강화 관리` 로 연 관리자 창(무료 세션)에서는 0원입니다.
- **생활 '대장장이' 할인 (Life v4)** — 대장장이 레벨마다 -0.5% (Lv.1 -0.5% … Lv.50 -25%).
  최소 수리비까지 계산한 금액에 `(100 - 할인%)` 를 곱해 10원 단위로 다시 반올림합니다(최소 10원).
  서버는 `forge:open_anvil` 에 `repairDiscount`·`blacksmithLv` 를 실어 보내고, 수리 탭·완료 문구에 할인율이 표시됩니다.
  강화를 마치면 대장장이 숙련치가 오릅니다(성공 +5 · 유지/하락 +2 · 파괴 +1, 각인 완료는 +3).
- 점검 모드(`/강화 점검`)는 강화와 같은 문을 씁니다 — 점검 중 비OP는 수리도 막힙니다.

### 기본가 (`Forge_Shared_v5.js` 의 `REPAIR.FULL` — 내구도가 완전히 0 이 됐을 때)

| 재질 | 무기 | 도구 | 방어구 |
|---|---|---|---|
| 나무 | 800 | 700 | 1,000 |
| 돌 | 1,200 | 1,100 | 1,500 |
| 가죽·사슬 | 2,500 | 2,400 | 3,000 |
| 금 | 3,600 | 3,400 | 5,000 |
| 철 | 3,200 | 3,000 | 4,500 |
| 다이아몬드 | 5,000 | 5,000 | 18,000 |
| 네더라이트 | 15,000 | 15,000 | 100,000 |
| 기타 | 2,500 | 2,400 | 4,000 |

특수 장비는 따로: 겉날개 180,000 · 철퇴 25,000 · 삼지창 15,000 · 거북 등딱지 5,000 ·
석궁 4,000 · 활 3,000 · 방패 1,500 · 낚싯대 1,200 · 가위 1,000.

**2026-12-15 상향** — 형락님 요청("수리비 너무 싸다 좀더 올려줘")으로 기본가를 5~10배,
등급 배수를 최대 5.5배까지, 강화 보정을 단계당 +6% 로 올렸습니다.

**같은 날 상점가도 같이 올렸습니다** — 수리비를 올리자 값싼 장비(철·가죽·방패 등)의 수리비가
새 장비 값보다 비싸지는 역전이 생겨서, 형락님 지시("아니 상점가를 올리자")대로 `Shop_Server_v12.js` 의
장비 34종 구매가를 **완전 수리비(내구도 0%) × 2.5 이상**으로 올렸습니다(최저 시세 50% 에서도 수리비의 1.25배).
그래서 지금은 **어떤 장비도 수리비가 새 장비 값보다 비싸지 않습니다.**
등급·강화가 붙은 좋은 장비는 수리비가 완전 수리비의 몇 배로 뛰지만, 새로 사면 강화·각인이 날아가니
수리해서 쓰는 쪽이 남습니다. (장비 가격표는 [economy.md](economy.md) 참고)

### 등급 배수

| 등급 | 미확인·노말 | 고급 | 레어 | 에픽 | 유니크 | 레전드리 | 신화 |
|---|---|---|---|---|---|---|---|
| 배수 | 1.0 | 1.3 | 1.7 | 2.2 | 3.0 | 4.0 | 5.5 |

예) 다이아몬드 검 50% 손상 = 2,500원 · 레어 다이아몬드 갑옷 50% 손상 = 15,300원 ·
신화 네더라이트 검(+17) 58% 손상 = 96,660원.

## 감정 등급 (숫돌 · 1회 **10,000원**)

| 등급 | 확률 | 각인 칸 | 최대 인첸트 Lv | 색 |
|---|---|---|---|---|
| 노말 normal | 50.0% | 0칸 (각인 불가) | — | 회색 |
| 고급 uncommon | 30.0% | 1칸 | Lv.2 | 초록 |
| 레어 rare | 12.0% | 2칸 | Lv.3 | 파랑 |
| 에픽 epic | 5.5% | 3칸 | Lv.4 | 보라 |
| 유니크 unique | 1.5% | 4칸 | Lv.5 | 주황 |
| 레전드리 legendary | 0.8% | 5칸 | Lv.6 | 진홍 |
| 신화 mythic | 0.2% | 6칸 | Lv.7 | 자홍 |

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
- 칸을 비우면 각인이 지워집니다. 비우기 비용은 **10,000원**(`F.ENGRAVE_CLEAR_GOLD`)이고,
  `/각인 관리` 로 연 무료 세션에서만 0원입니다. `/각인`·마법부여대는 OP여도 10,000원을 냅니다
  (은행 잔액 → 금 주괴 1개 = 100원, 저장에 실패하면 비용을 돌려줍니다).
- **교체 각인(덮어쓰기)은 없습니다.** 이미 찬 칸에는 각인할 수 없고, 비운 뒤(10,000원) 다시 각인합니다.
  클라이언트는 찬 칸에서 [랜덤 각인]을 비활성으로 두고, 서버도 찬 칸 `engrave:roll` 을 거절합니다.
- 재료가 모자라면 자수정 조각 4개 = 마력 결정 1개로 대체합니다.
- 장비 종류별 후보(`KIND_ENCHANTS`): 검·도끼·곡괭이·삽·괭이·가위·낚싯대·활·석궁·삼지창·철퇴·
  투구·흉갑·각반·부츠·방패·겉날개. (예: 무한·섬세한 손길처럼 최대 1레벨인 인첸트는 1레벨 고정)

### 수선(minecraft:mending)은 서버에서 쓰지 않습니다

형락님 지시(2026-12-15): **"각인에 수선은 빼버려 서버에 수선은 존재안하게해야해"**

- `ENCH` · `KIND_ENCHANTS` 에서 `minecraft:mending` 을 뺐습니다 — 각인으로는 절대 나오지 않습니다.
- `BLOCKED_ENCHANTS` 목록(`Forge_Shared_v5.js`)을 칸 읽기(`parseSlotText`)·후보 뽑기(`enchantCandidates`)·
  칸 자르기(`clampSlots`)가 함께 확인합니다. 그래서 예전에 새겨진 `fsys_seal` 의 `minecraft:mending@N` 은
  **빈 칸으로 읽힙니다**(다른 칸은 그대로).
- 이미 아이템에 붙어 있는 수선은 실제로 지웁니다.
  - `Forge_Server_v9.js` — 인첸트 컴포넌트를 다시 쓸 때(`applyEnchantComponent`) `minecraft:mending` 은 남기지 않습니다.
  - `NoMending_v1.js` — 접속할 때와 플레이 중 2초마다 인벤토리·엔더 상자를 훑어
    `minecraft:enchantments` 의 수선 키만 빼고(다른 마법부여는 그대로), `fsys_seal1~6` 의 수선 칸을 `""` 로 비웁니다.
    수선만 있던 마법부여 책은 일반 책으로 바뀝니다. `/수선정리`(OP 2) 로 즉시 실행할 수 있습니다.
  - `NoLootEnchant_v2.js` — 루트·몹 장비·드롭 쪽에서 한 번 더 뗍니다(보호 장비 포함).
- 수선을 정리해도 `fsys_enh`(강화) · `fsys_grade`(등급) · `fsys_lock`(잠금) · 다른 각인 칸은 그대로입니다.
- 검증: `mending_qa/run.py` — 각인 표·칸 읽기/자르기/쓰기, 랜덤 각인 1,000회 이상, 인첸트 컴포넌트,
  인벤토리·엔더 상자 정리, 수선만 있던 마법부여 책 → 일반 책, 보호 장비(fsys_*)의 수선만 제거,
  L1 테이블 JSON 수선 키 제거까지 assert 262건(2026-12-15 ALL PASS).

## 마법부여 API — 1.21.1 jar 바이트코드로 확인한 것만 씁니다

| 하는 일 | 호출 |
|---|---|
| 읽기 | `stack.getOrDefault(DataComponents.ENCHANTMENTS, ItemEnchantments.EMPTY)` → `keySet()` · `getLevel(Holder)` · `size()` |
| 비우기 | `stack.remove(DataComponents.ENCHANTMENTS)` (실패 시 `set(..., ItemEnchantments.EMPTY)`) |
| 컴포넌트 만들기 | `stack.set(DataComponents.ENCHANTMENTS, ItemEnchantments.EMPTY)` — **붙이기 전에 반드시** |
| 붙이기 | `stack.enchant(Holder<Enchantment>, int)` (컴포넌트가 **있을 때만** 씁니다) |
| Holder 얻기 | `server.registryAccess().registryOrThrow(Registries.ENCHANTMENT).getHolder(ResourceLocation)` |
| 이름/최대레벨 | `Holder.getRegisteredName()` · `Holder.value().getMaxLevel()` |

### ⚠ 컴포넌트가 없으면 `enchant` 는 **아무 것도 쓰지 않습니다** (2026-12-15 버그의 원인)

`ItemStack#enchant(Holder, int)` → `EnchantmentHelper.updateEnchantments(stack, …)` 의 실제 바이트코드:

```
type = getComponentType(stack)          // ENCHANTMENTS (책이면 STORED_)
cur  = stack.get(type)                  // 없으면 null
if (cur == null) return ItemEnchantments.EMPTY   ← 쓰지 않고 끝난다
… Mutable 로 고쳐 stack.set(type, …)
```

그래서 **`remove` 로 비운 뒤 `enchant` 를 부르면 전부 조용히 무시**됩니다. 예전 코드가 그랬고,
`custom_data`(`fsys_seal1~6`)에만 각인이 남아 **툴팁엔 보이는데 섬세한 손길·효율 효과가 하나도 안 나왔습니다**
(형락님 2026-12-15 23:53 "각인으로 섬세한손길하고 효율이런거 붙었는데 실질적으로 효과가 나오지가 않아").

지금은 `writeEnchantLevels` 가 **(1) Holder 를 먼저 전부 찾고 (2) `remove` → `set(EMPTY)` 로 컴포넌트를
존재하게 만든 뒤 (3) `enchant` 로 하나씩 붙이고 (4) 되읽어 검증** 합니다. 붙일 것이 없으면 컴포넌트를 지웁니다.
실패는 삼키지 않고 `false` 를 돌려주며, `commitState` 는 그때 칸(`custom_data`)도 이전 값으로 되돌립니다
(호출측이 재료를 돌려주고 "저장하지 못했습니다" 를 알립니다).

`NoMending_v1.js` · `NoLootEnchant_v2.js` 도 같은 함정을 같이 고쳤습니다 — 예전에는 수선을 빼고 다시 붙이는
단계가 무시되어(검증 실패 → 원본 복구) **수선이 실제로는 지워지지 않았습니다**.

### 옛 장비 자동 복구 — `syncEnchants`

2026-12-15 이전에 각인한 장비는 칸만 있고 실제 컴포넌트가 비어 있습니다. 아래 시점에 자동으로 채웁니다.

- 접속(`PlayerEvents.loggedIn`) · 강화·각인·감정 창을 열 때 · 플레이 중 5초마다(100틱)
- `fsys_seal` 이 하나도 없는 아이템(일반 장비·다른 모드 아이템)은 **절대 건드리지 않습니다**.
- 이미 맞는 장비는 읽기만 하고 쓰지 않습니다. 수선은 복구 때도 넣지 않습니다.
- 즉시 실행: **`/각인 동기화`** (OP 2) — 확인/복구/실패 개수를 알려 줍니다.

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
| `/각인 동기화` | 각인 칸(`fsys_seal`) → 실제 `minecraft:enchantments` 즉시 보정 (OP 2) |
| `/각인 점검` | 각인 점검 토글 |

### 관리자 무료 세션

- 무료는 **명령으로 연 관리자 창에서만** 적용됩니다(강화/감정/각인 각각 따로).
- 창을 닫거나(`forge:close` / `appraise:close` / `engrave:close`), 다른 쪽 창을 열면 세션이 풀립니다.
- 판정은 서버가 `세션 + 권한(>=2)`을 함께 확인합니다. 강화는 여기에 **창 번호(win)** 까지 더해,
  일반 창(win=0)이나 옛 창 번호로 온 요청은 무료가 아닙니다. 클라이언트가 보낸 값은 믿지 않습니다.

## 화면

- **강화 창** — 3탭(강화/수리/잠금, 숫자키 1·2·3), 5타 단조 미니게임, 확률 카드, 장비 목록.
  강화 탭 오른쪽 「각인 정보」에 등급과 칸별 마법부여가 보입니다.
- **수리 탭** — 왼쪽 목록에 `내구 %`, 가운데 장비 위 내구도 막대와 3칸 띠(현재 내구도 · 손상 % · 수리 후),
  아래 콘솔에 내구도 게이지(현재 → 가득) · 수리비 · 보유 금액 · [수리하기]. `Enter`/`Space` 로도 수리합니다.
  수리되면 `anvil.use` 소리와 함께 「수리 완료」 빛무리가 잠깐 돕니다.
- **감정 창** — 가운데 수정구가 빛을 모았다가 터지며 등급 카드가 열립니다.
  오른쪽에 등급 확률표(내 등급 강조 · 머리띠에는 「감정 확률」만), 아래 콘솔에 **감정비 칩 하나**·현재 장비·[감정하기]/[재감정].
  보유 금액은 창 오른쪽 위 동전 칩 한 곳에만 있고, 콘솔에는 다시 적지 않습니다. 금액은 강화 창과 같은 **황동 동전(coin.png)** 아이콘 + `128,400원` 표기입니다.
- **각인 창** — 장비 카드 아래 각인 칸 6개(등급만큼만 열림, 나머지는 —).
  칸을 고르면 빈 칸은 [랜덤 각인], 찬 칸은 [칸 비우기 10,000원](무료 세션은 「(무료)」).
  [칸 비우기]를 누르면 바로 보내지 않고 확인 팝업(**z=600**, 화면 최상단)이 먼저 묻습니다 —
  「선택한 각인 칸을 비우시겠습니까? / 비용 10,000원 · 보유 xx,xxx원」 + [취소]/[비우기].
  [취소]·ESC·바깥 클릭은 닫기만 하고, [비우기]를 눌렀을 때만 `engrave:clear` 를 보냅니다.
- 아이템 툴팁에 `[신화] 각인 6칸 · 최대 Lv.7` + 칸별 마법부여가 표시됩니다.

## 6강 이상 강화 성공 축하 공지 (2026-12-15)

- 형락님 요청("6강부터는 성공할때 성공 축하 메시지 뜨게해줘")으로, 강화 결과가 **성공(success)** 이고
  **목표 단계가 +6 이상**(`+5 → +6` ~ `+19 → +20`)일 때 서버 전체 채팅에 축하 공지를 한 줄 올립니다
  (`announceSuccess`, `Forge_Server_v9.js` · 기준 상수 `SUCCESS_ANNOUNCE_MIN = 6`).
- 문구: `[강화 성공] 형락 님이 +5 → +6 [레어] 다이아몬드 검 강화에 성공했습니다! 축하합니다!`
  - 머리말 `[강화 성공]`(초록) · 플레이어 이름(금색) · `+N → +N+1`(노랑) · `[등급] 아이템 이름`(등급 색) ·
    `강화에 성공했습니다! 축하합니다!`(초록).
  - 미감정(`unidentified`) 아이템은 등급 꼬리표를 붙이지 않습니다.
- **+5 이하 성공(+0 → +1 ~ +4 → +5)·유지(stay)·하락(down)·파괴(destroy)에는 축하 공지가 나가지 않습니다.**
  개인 결과 알림(`forge:open_anvil` 의 `msg`)은 모든 결과에서 그대로입니다. 파괴는 위의 `[강화 파괴]` 공지가 나갑니다.
- 보내는 경로는 `announceDestroy` 와 같습니다 — `MinecraftServer.tell(Component)`, 실패하면 접속자에게 직접 `tell`.
- `forge_qa/run_v14.py` 에 정적 검사(기준 상수 6·성공 분기 한 곳에서만 호출·유지/하락/파괴 분기 미호출·문구 요소·`ForgeCore` 노출·
  폰트에 없는 특수문자 금지)와 런타임 검사(+5 이하 성공→0회, `+5 → +6`·`+6 → +7`·`+15 → +16`·`+19 → +20` 성공→1회와
  이름/단계/등급/아이템/색, 유지·하락·거절→0회, 직접 호출 경계·미감정·서버 없음)를 더했습니다(총 443 assert).
- 미리보기: `forge_qa/preview_success_notice.py` → `downloads/강화성공_공지_미리보기.png`.

## 강화 파괴 전원 공지 (2026-12-15)

- 형락님 요청("강화하다 파괴되면 채팅창에 누가 몇강시도 하다 터졋다고 공지올라오게")으로,
  강화 결과가 **파괴(destroy)** 일 때만 서버 전체 채팅에 한 줄 올립니다 (`announceDestroy`, `Forge_Server_v9.js`).
- 문구: `[강화 파괴] 형락 님이 +6 → +7 강화 도전 중 [레어] 다이아몬드 검이 산산조각 났습니다!`
  - 플레이어 이름(금색) · 시도한 단계 `+N → +N+1`(노랑) · `[등급] 아이템 이름`(등급 색) · 파괴 문구(빨강).
  - 미감정(`unidentified`) 아이템은 등급 꼬리표를 붙이지 않습니다.
  - 이름 끝 받쵬으로 조사를 고릅니다(검**이** / 방패**가**).
- **성공·유지·하락에는 나가지 않습니다.** 개인 결과 알립(`forge:open_anvil` 의 `msg`)과 아이템 파괴 처리는 그대로입니다.
- 보내는 경로는 `MinecraftServer.tell(Component)` (`player.server.tell`) — 없거나 실패하면 접속자에게 직접 `tell` 합니다.
- `forge_qa/run_v14.py` 에 정적 검사(파괴 분기 한 곳에서만 호출·문구 요소·`ForgeCore` 노출)와
  런타임 검사(파괴→공지 1회·이름/단계/등급/아이템/색·성공/유지/하락/거절→공지 0회·미감정·조사·서버 없음)를 더했습니다.

## 확률·파괴 삭제 점검 (2026-12-16)

형락님 요청("강화 확률 지금 제대로 적용잘되고있는지도 확인하고 파괴되면 장비사라지는거도 확인하고")으로
표와 실제 굴림, 파괴 시 장비 삭제를 전수 점검했습니다.

**확률 — 이상 없음 (측정값)**
- `RATE_TABLE` 20행 모두 `succ + stay + down + destroy = 100`. 성공은 단계가 오를수록 내려가고 파괴는 올라갑니다
  (+0 70/30/0/0 → +6 40/40/17/3 → +14 10/47/28/15 → +19 4/48/28/20).
- `odds()` — 촉매 8조합 × 단조 보너스 0~5 = **960조합 전부 합계 100**(=10,000bp). 파괴 방지석 ON → 파괴 0%,
  하락 방지권 ON → 하락 0%, 성공률 보석 → 성공 +10%p(최대 99, `stay` 한도). 촉매는 다른 칸을 깎지 않고 실패 칸을 흡수합니다.
- `enhanceRoll` — r=0~99 전수로 칸 수를 세면 표기 확률과 **정확히** 일치(20단계 × 8조합).
- 10만 회 `Math.random()` 굴림 83조합: 표기 대비 최대 차이 0.4%p 이내(허용 0.6%p) — 편향 없음.
- 화면(게이지·확률 카드 4종)은 `S.odds()` 값을 그대로 그리고, 서버는 같은 함수의 `enhanceRoll` 로 뽑습니다.
  클라 표시와 서버 추첨의 인자 순서도 같습니다 `(단계, 방지, 보석, 하락방지[, 보너스])`.
- 패킷의 `protect`·`luck`·`downProtect`·`bonus` 는 `nbtBool`/`nbtNum` 으로 숫자만 읽고, 실제 굴림에 반영됩니다
  (보석 `luck:1` 이면 r=40 이 성공, `luck:0` 이면 같은 r=40 이 유지 / `downProtect:1` 이면 r=80 이 유지, 없으면 하락 /
  `bonus` 는 0~5 로 잘림 — 99 를 보내도 성공률이 폭증하지 않음).

**파괴 시 삭제 — 버그 1건 발견·수정**
- ⚠ **파괴된 갑옷과 '반대편' 갑옷이 함께 사라졌습니다.** `destroyItem` 이 장비 칸을 EquipmentSlot 으로 한 번 더
  비울 때 표가 **36→머리, 37→가슴, 38→다리, 39→발** 로 뒤집혀 있었습니다. 1.21.1 플레이어 인벤토리는
  **36 발 · 37 다리 · 38 가슴 · 39 머리 · 40 왼손** 이므로, 부츠가 터지면 투구가, 흉갑이 터지면 각반이 증발했습니다.
  (파괴된 칸은 ②`inv.setItem` 이 이미 비우므로 대상 칸은 정상이었고, '다른 칸'만 지워졌습니다.)
- 수정: `EQUIP_SLOT_OF_INV` 표로 바로잡고(36 FEET · 37 LEGS · 38 CHEST · 39 HEAD · 40 OFFHAND),
  빈 칸 판정은 `slotCleared()` 로 통일했습니다 — `isEmpty()` 가 안 먹는 환경(공기 스택이 남는 경우)까지 보고,
  비우지 못했으면 `false` 를 돌려 재료를 환불하고 '결과를 저장하지 못했습니다'로 끝냅니다(장비가 유령으로 남지 않음).
- 가방 0~35 · 주손 · 왼손(40) · 갑옷 36~39 **모든 칸**에서 파괴 시 그 칸만 비고, 전체 공지(`[강화 파괴]`)는 1회 나갑니다.
- 잠금(lock) 장비는 강화 자체가 거절되고(파괴·재료 소모 없음), 파괴 방지석을 켜면 파괴 0%로 장비가 남고 방지석만 소모됩니다.

**회귀 테스트** — `forge_qa/run_v14.py`
- `probs` 섹션(`forge_qa/verify_probs.py`): 표·촉매 960조합·roll 전수·10만 회 굴림 (검사 5,154항목).
- 런타임: 화면 확률 카드 = `S.odds()` (기본·방지석·보석·하락방지·3종 동시), 인벤토리 8칸 파괴 삭제 +
  '다른 칸 무사', 방지석/잠금 차단, 패킷 플래그(`luck`·`downProtect`·`bonus` 캡) 반영.
- 목(`test_forge/mocks.js`)에 `EquipmentSlot`·`Player.setItemSlot` 을 실제 배치로 추가하고,
  갑옷 getter(36~39)도 실제와 같게 고쳤습니다 — 예전 목에는 이 경로가 없어 버그가 검사에 걸리지 않았습니다.

## 「분해」 제거 (2026-12-15)

- 형락님 요청("분해기능 빼버려")으로 모루의 「분해」 탭을 없앴습니다. 창은 **3탭(강화 · 수리 · 잠금, 숫자키 1·2·3)** 입니다.
- 클라: 분해 탭·회수 재료 패널·분해 콘솔·`분해하기` 버튼·`forge:disassemble` 송신을 걷어냈습니다.
- 서버: `runDisassemble` 삭제 — 장비가 사라지고 재료·경험치가 지급되는 경로가 없습니다.
  구버전 클라이언트가 `forge:disassemble` 을 보내면 `분해 기능은 없어졌습니다…` 안내만 하고 아이템은 그대로 둡니다.
- 공통: `SALVAGE` 표와 `salvageList()` 삭제. 강화·수리·잠금이 쓰는 표(`BONUS`·`REPAIR`·등급·인첸트)는 그대로입니다.
- 잠금 문구는 `잠김 (강화·각인 금지)` 로 — 잠금은 강화와 마력 각인만 막습니다(수리는 예전부터 가능).

## 이번 갱신에서 고친 것

-1. **`Boolean(data[key])` 함정 제거 (2026-12-15 23:43~55 형락님 보고)** — 위 항목.
   `/강화` 가 늘 '관리자 무료' 로 뜨고 그 상태로 강화가 "파괴 방지석이 없습니다" 로 막히던 문제,
   잠금 해제(lock:0)가 안 되던 문제, 관리 각인·감정 창이 늘 '유료' 로 보이던 반대 문제를 함께 고쳤습니다.
   회귀 테스트 `forge_qa/run_v14.py` (622 assert, 목도 Tag 객체를 돌려주도록 변경).

0. **모루 「수리」 탭** — 위 수리 항목. 장비 목록 패킷(`S.encodeItems`)에 `dmg|maxDmg` 두 칸을 더했고,
   옛 12칸 문자열도 그대로 읽습니다. 서버 채널 `forge:repair` 추가(점검·슬롯 검증·실제 손상 확인·골드 차감·
   내구도 복구·fsys_*/인첸트 보존 확인, 실패 시 수리비 환불).
1. 커스텀 각인 12종(흡혈·보스·출혈·번개·3×3 채굴·자동 제련·재파종·자석·낙하·경험치)을 **전부 제거**하고
   실제 마법부여로 교체했습니다. 관련 이벤트(`EntityEvents.beforeHurt` 의 흡혈/번개,
   `BlockEvents.broken` 의 3×3·제련·재파종, `PlayerEvents.tick` 의 자석, 처치 경험치)도 걷어냈습니다.
2. 강화 수치는 그대로 속성(AttributeModifier)으로 적용하고, 속성이 안 먹는 환경에서만 피해 보정을 합니다.
3. 감정 창·각인 창을 각각 독립 화면으로 만들고 텍스처를 새로 그렸습니다.
4. `forge_qa/run_v14.py` 에 수리 탭 정적·런타임 테스트(수리비 공식·내구도 복구·fsys 보존·가득 찬 장비 거절·
   돈 부족 거절·잠금 장비 수리·점검 차단·관리자 무료·3탭 레이아웃/클릭)를 더했습니다(총 416 assert).
   분해 제거 가드(탭·패킷·처리·표가 남아 있지 않은지, 구버전 패킷이 재료·경험치를 주지 않는지)도 함께 돕니다.
5. 같은 날 **강화 파괴 전원 공지**(위 항목)를 더했습니다 — 파괴에서만, 성공·유지·하락에는 나가지 않습니다.
6. 같은 날 **6강 이상 강화 성공 축하 공지**(위 항목)를 더했습니다 — 성공이고 목표 +6 이상에서만 나갑니다.
7. 2026-12-16 **파괴 시 반대편 갑옷까지 지워지던 버그**를 고쳤습니다(위 「확률·파괴 삭제 점검」) —
   36~39 갑옷 칸 ↔ EquipmentSlot 표가 뒤집혀 있었습니다.

## 도구 채굴 속도 — 아이템 ATTRIBUTE_MODIFIERS (2026-12-16)

형락님 보고: "강화가 되어있는데 채굴효율 이 없어 적혀만 있고" — 툴팁 숫자만 오르고 실제로는 빨라지지 않던 문제.

**원인 (1.21.1 `client.jar` 바이트코드 + Mojang 공식 매핑으로 확인)**
- `net.minecraft.world.entity.ai.attributes.Attributes` 의 필드는
  `BLOCK_BREAK_SPEED`(`minecraft:player.block_break_speed`, 기본 1.0) 와
  `MINING_EFFICIENCY`(`minecraft:player.mining_efficiency`, 기본 0.0) 이고,
  예전 코드가 읽던 `PLAYER_BLOCK_BREAK_SPEED` 라는 필드는 **없습니다**.
  → `McAttributes['PLAYER_BLOCK_BREAK_SPEED']` 가 undefined 라 `applyAttr()` 가 조용히 false 를 돌려주고
  아무 모디파이어도 걸리지 않았습니다 (공격력·방어력은 이름이 맞아 정상 동작).
- `Player.getDestroySpeed(BlockState)` (obf `cmx.c(dtc)`):
  `f = 도구 기본 속도` → `if (f > 1) f += MINING_EFFICIENCY` → `f *= BLOCK_BREAK_SPEED` → 물속/공중 보정.
  즉 `채굴 +X%` 는 **곱하기**인 `BLOCK_BREAK_SPEED` 의 `ADD_MULTIPLIED_BASE` 가 맞습니다.
- `BlockBehaviour$BlockStateBase.getDestroyProgress()` = `getDestroySpeed() / 경도 / (30|100)` 이라
  이 값이 그대로 블록을 캐는 속도가 됩니다.

**고친 방법**
- 도구 스택의 `DataComponents.ATTRIBUTE_MODIFIERS`(`ItemAttributeModifiers`)에
  `Entry(BLOCK_BREAK_SPEED, AttributeModifier(kubejs:forge_mine, 단계×0.06, ADD_MULTIPLIED_BASE), EquipmentSlotGroup.MAINHAND)`
  를 넣습니다. 바닐라 줄(공격력·공격 속도)은 지우지 않고 `kubejs:forge_mine` 만 지웠다 다시 넣습니다
  (강화 0 이면 우리 것만 빠져 원래 도구로 돌아갑니다). `showInTooltip` 은 원래 값을 유지합니다.
- 반영 지점 3곳: ① 창을 열 때(`sendForge` → `syncAllMine` — 예전에 강화해 둔 도구도 보정)
  ② 강화·수리·잠금 저장(`commitState` → `syncMineAttr`) ③ 10틱마다 손에 든 도구(`refreshPlayer` → `syncMainhandMine`).
- `LivingEntity.detectEquipmentUpdates()` 가 장비 스택을 컴포넌트까지 비교하므로, 컴포넌트를 고치면 다음 틱에 다시 걸립니다.
- 컴포넌트를 저장할 수 없는 환경이면 `refreshPlayer` 가 플레이어 속성 `BLOCK_BREAK_SPEED` 로 대신 겁니다
  (둘을 같이 걸면 속도가 두 배가 되므로 한쪽만 씁니다).
- 툴팁 카드(`Tooltip_Client_v1.js`)는 바닐라가 알려 주는 `블록 파괴 속도 +…` 줄을 감춥니다
  (카드의 `강화 +N  채굴 +X%` 와 같은 내용이라 두 번 보이지 않게).

**테스트** — `forge_qa/run_v14.py` 9-e 절 + 정적 `mine_attr`:
+20 → amount 1.2 · MAINHAND · ADD_MULTIPLIED_BASE, +0 이면 없음, 잘못 박힌 값 교정·바닐라 줄 보존,
틱·커밋 경로, 무기에는 안 붙음, 컴포넌트를 못 쓰면 플레이어 속성으로 대체.
목(`test_forge/mocks.js`)의 `PLAYER_BLOCK_BREAK_SPEED` 를 실제 이름으로 바꿔 같은 오타를 다시 못 넣게 했습니다.

## 감정 창 돈 표기 통일 (2026-12-16)

형락님 요청(2026-12-16 00:24) 세 가지 — 감정 창 안에서 돈이 보이는 곳을 강화 창과 같은 모양으로 맞췄습니다
(`Appraise_Client_v1.js`).

- **오른쪽 위 보유 금액** — 금 주괴 아이콘 → **황동 동전(`appraise_v1/coin.png`, 강화 창과 같은 그림)**, 표기도
  `128,400` → **`128,400원`** (`drawMoneyIcon` 헬퍼 · 텍스처가 없으면 예전처럼 금 주괴로 폴백).
- **아래 콘솔의 두 칩** — 보유(`68원`)의 금 주괴, 비용(`10,000원`)의 보라 마력 결정 → **둘 다 동전**.
  칩의 `money` 플래그가 이제 크리스탈(`drawCrystalIcon`)이 아니라 `drawMoneyIcon` 을 부릅니다.
  관리자 무료 세션은 비용 칸이 「무료」로 나옵니다(아이콘은 동전 그대로).
- **「감정 확률」 머리띠** — 오른쪽 끝의 `10,000원`(무료 세션은 「무료」)을 지웠습니다. 비용은 아래 콘솔 칩에만 있습니다.

미리보기: `downloads/Appraise_v1_돈아이콘_정리_전후.png` (수정 전/후 전체 + 세 곳 확대).
테스트: `forge_qa/run_v14.py` ALL PASS (텍스처 매니페스트가 `appraise_v1` 23장 · `coin.png` 64×64 를 확인).

## 감정 창 콘솔은 감정비 칩 하나만 (2026-12-16 00:41)

형락님 지시 — "감정에 128400원 10000원 이렇게 하지말고 감정비 10000원 만 적어줘".
콘솔 왼쪽의 두 칩(보유 `128,400원` + 비용 `10,000원`) 중 **보유 금액 칩을 지웠습니다** (`Appraise_Client_v1.js`).
보유 금액은 창 오른쪽 위 동전 칩에만 있습니다.

- 칩 문구는 **`감정비 10,000원`** (무료 세션은 `감정비 무료`, 색은 금색). 잔액이 모자라면 예전처럼 비용 칩이 붉게 나옵니다.
- 칩이 하나만 남아 콘솔 안쪽 여백을 위·아래 같게 맞췄습니다 — 칩·장비명·안내 두 줄을 한 덩어리(38px)로 보고 콘솔 높이 54/46px 모두에서
  위아래 여백이 같게(`(r.h - 38) / 2`) 놓입니다. 문구 폭은 예전 그대로(버튼 왼쪽까지)라 좁은 창에서도 안내가 잘리지 않습니다.

미리보기: `downloads/Appraise_v1_비용칩만_미리보기.png` (수정 전/후 + 콘솔 확대).
테스트: `forge_qa/run_v14.py`(사본 `run_appraise_chip.py`) ALL PASS · `forge_qa/check_appraise_fee_chip.py` ALL PASS
(감정비 칩 1개 · 보유 금액 텍스트 1곳 · 금액만 적은 칩 없음 · 좁은 창에서 안내 문구 온전 · 무료 세션 「감정비 무료」).

## 아직 남은 것

- 강화 재료 5종은 상점(`Shop_Server_v12.js`)에서 살 수 있습니다.
- 수리 탭과 감정·각인 결과, **도구 채굴 속도(위 항목)** 의 인게임 확인(형락님 테스트) 전입니다.

## ⚔ 무기 모드 교체 — Epic Fight 빼고 Better Combat · Combat Roll · Simply Swords (2026-12-16)

형락님: **"그러면 그것들로 넣고 추가된 무기들 강화가능하게하고 Epic Fight 모드랑 호환모드 빼버리고 강화에서도 빼버려"**

### 팩 모드 (`pack/mods/`)

| 빼낸 jar | 넣은 jar |
|---|---|
| `epic-fight-21.17.3.1-mc1.21.1-neoforge.jar` | `bettercombat-neoforge-2.4.0+1.21.1.jar` (Better Combat) |
| `epic-fight-auto-combat-1.1.1-hammer-fix.jar` | `combat_roll-neoforge-2.0.6+1.21.1.jar` (Combat Roll) |
| | `simplyswords-neoforge-1.70.2-1.21.1.jar` (Simply Swords) |
| | `player-animation-lib-forge-2.0.4+1.21.1.jar` (playerAnimator — Better Combat·Combat Roll 선행) |
| | `SimplyTooltips-neoforge-0.1.5.jar` (Simply Swords 1.63+ 필수 선행) |

- Epic Fight 는 본체와 호환 모드(`epicfightautocombat`) 둘뿐이었고, 다른 jar 가 Epic Fight 를 요구하지 않는다
  (`mods_qa/run.py` 가 jar 의 `neoforge.mods.toml` 을 전부 읽어 확인).
- 이미 있던 라이브러리는 그대로 씁니다 — Cloth Config 15.0.140(Better Combat 요구 `[15.0.0,)`) ·
  Architectury 13.0.12(Simply Swords 요구 `[13.0.11,)`) · Fzzy Config 0.7.7(요구 `[0.6.6,)`).
- **형락님 서버 `mods/` 에서도 위 두 Epic Fight jar 를 직접 지워야 합니다.** 패처는 팩에서 사라진 jar 를
  `mods` 삭제 구역에서 지우지만, 서버 폴더는 손대지 않습니다.

### 강화·각인·감정·툴팁 코드 (`Forge_Shared_v5.js`)

- Epic Fight 전용 규칙(`isMeleeWeaponTokens` 안의 `epicfight:glove` 판정과 그 주석)을 **지웠습니다.**
  `epicfight` 라는 이름은 kubejs 어디에도 남아 있지 않습니다(`forge_qa/run_v14.py` 가 0건을 확인).
- 대신 이름만 보고 판정하는 일반 토큰표 **`MELEE_WEAPON_TOKENS`**
  (dagger · spear · katana · tachi · glaive · halberd · scythe · cutlass · claymore · chakram ·
  twinblade · warglaive · rapier · sai · bokken · longsword · greatsword · shortsword)를 두었습니다.
  칼집(sheath/scabbard)은 무기가 아닙니다.
- **Simply Swords 무기 134종은 명시 목록 `SS_WEAPONS`** 로 잡습니다.
  유니크 무기는 이름에 sword·claymore 같은 말이 없어(`arcanethyst` · `emberlash` · `wraithfang` …)
  토큰 판정으로는 절대 잡히지 않기 때문입니다. 목록은 jar 의 아이템 태그
  (`simplyswords:swords` · light/medium/heavy_weapons · spears · uniques · runic_weapons)를 그대로 옮겼고,
  Gobber·MythicMetals 호환 무기는 그 모드가 없으면 등록되지 않아 뺐습니다.
  → `categoryOf` = `weapon`, `itemKindOf` = `sword`(Simply Swords 는 모든 무기를
  `minecraft:enchantable/sword` 태그에 넣는다) → **강화 · 수리 · 감정 · 각인 · 등급 툴팁이 모두 바닐라 장비와 같게 동작**합니다.
- 목록이 jar 와 어긋나면 `mods_qa/run.py` 가 잡습니다(무기 태그 ↔ `SS_WEAPONS` 를 그대로 대조).

### 검사

- `python3 mods_qa/run.py` — Epic Fight 흔적 0건 · 필수 모드 5종 · 필수 의존(버전 범위까지) · 중복 modId ·
  Simply Swords 무기 134종 = `SS_WEAPONS`
- `python3 forge_qa/run_v14.py` — Epic Fight 참조 0건 · Simply Swords 10종이 무기/검으로 분류되고
  강화 → 수리 → 감정 → 각인이 실제로 통과하는지(서버 패킷까지) 확인
