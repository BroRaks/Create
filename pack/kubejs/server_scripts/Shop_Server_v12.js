// kubejs/server_scripts/Shop_Server_v12.js
// 이전 Shop_Server_v11.js 는 지우고 넣어 주세요. (Shop_Shared_v2.js / Shop_Client_v21.js 와 함께 사용)
//
// ── v30 (2027-01-01) — 생활 상점 갑옷·방어구 품목 전부 제거 (카탈로그 v29 → v30) ──
//   형락님: "생활에 갑옷 방어구 물건들 다지워"
//   1) 바닐라 갑옷 24종(가죽·사슬·철·금·다이아몬드·네더라이트 — 각 투구/흉갑/바지/부츠) +
//      방패 · 거북 등딱지 · 겉날개 = 27종을 CATALOG_TABLE 에서 빼고, 기존 월드 상점 저장 목록에서도 지운다 (카탈로그 569 → 542종).
//   2) 분류 'armor'(갑옷) 폐지 — Shop_Shared_v2 · 이 파일 내장 사본 · Shop_Client_v21 의 카테고리 탭 10종 → 9종
//      (전체·무기·도구·포션·블록·음식·광물·강화·기타). 'armor' 로 저장된 옛 값·자동 분류는 이제 'etc'(기타).
//   3) 기존 월드: shop_catalog_ver < 30 이면 저장 목록에서 갑옷류(REMOVED_ARMOR · isArmorLikeId · 분류 'armor')를 지운다.
//      뺀 상품 id 번호는 다시 쓰지 않는다(shop_next_id 유지) · 이미 30 이상이면 다시 돌지 않는다(멱등).
//   4) 상점에서 빠진 상품은 즐겨찾기(★)에서도 정리하고, 장바구니는 클라이언트가 열 때 버린다(기존 v13 규칙).
//   5) 그대로 — 다른 생활 상점 품목 542종의 가격·재고·시세, 아이템 자체·제작·강화·수리(Forge), 장비 비교,
//      RRPG 상점(RpgShop_* · 갑옷상인 68종), 릴리즈 태그·PATCH_NOTES.txt.
//
// ── 시세 이력 (2026-12-31) — 상세 패널 시세 미니 그래프(스파크라인)용 최근 시세 스냅샷 ──
//   형락님: 개선 10종 중 15번(거래소·상점 시세 미니 그래프) 선택 → "전부 메인에 일단넣고 보고"
//   1) 품목마다 최근 시세(%) 스냅샷을 고정 큐 최대 HIST_MAX(24)개로 기록 — shop_items 각 품목 compound 의 'hist'
//      (쉼표로 이은 정수 50~200 · 예 "100,102,104" · 최대 24개 ≈ 96바이트라 persistentData 가 조금만 는다).
//   2) 기록 시점 — ① 1시간 시세 정산(runMarketTick) 때 전 품목에 한 점(정산한 시간만큼, 최대 MARKET_MAX_CATCHUP=3점)
//      ② 동적 상품 거래(구매·판매·장바구니 결제)·관리자 수정으로 시세가 실제로 바뀔 때 한 점(직전 값과 같으면 생략).
//   3) 가격·차익 규칙은 그대로 — v29 카탈로그(569종 · dynamic 0 · priceRate 100)와 구매/판매 계산은 손대지 않는다.
//      hist 가 없던 기존 저장 데이터·백업 복원 품목은 빈 이력으로 시작한다(가짜 값 채우지 않음).
//   4) shopText 13번째 필드로 이력을 함께 내려 클라이언트 상세 패널이 꺾은선 그래프로 그린다.
//      이력이 2개 미만이면 클라이언트는 그래프 없이 '시세 기록 수집 중' 만 표시한다.
//
// ── v29 (2026-12-29) — 광물 ×10 + 농사·음식·전리품·목재 등 전 카테고리 재밸런스 (카탈로그 v28 → v29) ──
//   형락님: "광물들 너무싸다 물고기벌리는시간비해서" → "약 10배 상향" 선택 · "농사하고 음식하고 상점물품들다 비교해서 해줘" /
//            "올릴꺼올려" → 낚시 10분 수익(4~8만 원) 기준으로 싸게 버려지던 카테고리를 함께 상향.
//   1) 광물(category 'mineral' 28종) ×10 — 철 주괴 200→2,000 · 금 주괴 250→2,500 · 다이아 1,200→12,000 ·
//      네더라이트 파편 2,000→20,000 · 네더라이트 주괴 8,000→80,000 · 에메랄드 2,000→20,000 (구매 전용 부싯돌 20→200).
//   2) 음식(작물·요리·씨앗·소금) 229종 ×10 — 밀 20→200 · 당근 20→200 · 빵 300→3,000 · 케이크 2,600→26,000 ·
//      황금 사과 12,000→120,000 · 모드 요리 200종 일괄 ×10 (재료·완제품 비율 그대로).
//   3) 몬스터 전리품(etc 17종) ×10 — 가죽 80→800 · 화약 80→800 · 블레이즈 막대 400→4,000 · 엔더 진주 400→4,000 등.
//   4) 목재(원목 8종·판자 8종) ×10 + 광물·유기물에서 나오는 파생 블록 36종 ×10
//      (석영/흑요석/발광석/레드스톤 램프/철창·사슬/구리 절단/프리즈마린/해저 랜턴/마그마 블록/벽돌·테라코타/
//       꿀 블록/건조 켈프 블록/양털/횃불·랜턴·모닥불·호박 등).
//   5) 그대로 — 건축 블록(조약돌·돌·유리·콘크리트·연결 유리 등) · 장비(무기·방어구·도구) · 포션 8종 ·
//      강화 재료 5종 · 초기화권 4종. (수리비·강화 골드 기준이 따로 있고, 이미 구매 중심 소모처)
//      · 차익 방지용 구매가(buyPrice)만 인상한 블록 7종(판매가 sell 은 그대로):
//        모래 700 · 붉은 모래 700 · 사암 700 · 화강암 700 · 영혼 모래 700 · 섬록암 400 · 점적석 블록 500
//        — Create 분쇄/세척/분쇄기로 광물(석영·금 조각·점토)이 나오는 통로 차단 · 양털 구매가 150→2,000 (실 4개→1,800).
//   6) 차익 전수 검사 — 바닐라 1.21.1 + 모드 jar 155종 + KubeJS 조합법 20,112건(상점 연관 6,447건)을
//      생활 숙련 판매 보너스 150% 기준으로 스캔 → 직접·다단계·확률(EV)·촉매 루프·취득비 모두 0건.
//      동적 시세는 카탈로그 569종 전부 dynamic 0 · priceRate 100 (변동 품목 0).
//   7) 기존 월드 자동 이관: shop_catalog_ver < 29 이고 저장값이 V28_PRICE_SNAPSHOT(569종) 그대로인 품목만 새 가격으로.
//      관리자가 화면에서 고친 가격은 보존 · 이미 29 이상이면 다시 돌지 않는다(멱등) · 동적 시세 품목은 priceRate 50~200 재클램프.
//   8) 가격표 사본: startup_scripts/Codex_Shared_v1.js 생활 도감 표시용 매입가 248종도 v29 와 동기화(재시작 필요).
//   9) 낚시 판매가(Fishing_Shared_v1.js) · 출석 보상 · 강화/수리 비용 · RRPG 상인 상점(RpgShop_*)은 건드리지 않았다.
//
// ── v28 (2026-12-27) — 상점 매입가·구매가 전반 2배 상향 (카탈로그 v27 → v28) ─────────
//   형락님: "상점에 판매가들 전체적으로 조금더 올려야함 낚시가 잘벌려서" → 선택 "2배 상향"
//   1) 매입가(sellPrice) > 0 품목 전부 ×2 — 506종 (밀 10→20 · 당근 10→20 · 참나무 원목 15→30 ·
//      철 주괴 100→200 · 다이아 600→1,200 · 빵 150→300 · 참나무 판자 10→20 · 포션 8종 포함).
//   2) 구매가(buyPrice) 도 같은 비율 ×2 — 매입가/구매가 비율(2배)과 차익 여유를 그대로 유지한다.
//      · 매입가·구매가 둘 다 있는 263종 중 장비 34종은 기존 규칙(구매가 >= 매입가×2)을 유지하고,
//        기준에 못 미치는 2종만 올렸다(다이아 곡괭이 12,500→14,000 · 겉날개 1,500,000→3,000,000).
//      · 매입가 0(강화 재료 5종 · 유리판류 51종 · 초기화권 4종 · 부싯돌 · 소금)은 구매가 그대로,
//        판매 전용(구매가 0) 243종은 매입가만 ×2 — 상태(판매 전용/구매 전용)는 그대로다.
//   3) 가공 차익 전수 검사 — 바닐라 1.21.1 + 모드 jar 143종 + KubeJS 조합법 19,610건(상점 연관 6,287건)을
//      생활 숙련 판매 보너스 최대 150% 기준으로 스캔 — 직접·다단계·확률(EV)·촉매 루프·취득비 기준 모두 0건.
//      동적 시세는 카탈로그 569종 전부 dynamic 0 · priceRate 100 (동적 시세 품목 0).
//   4) 기존 월드 자동 이관: shop_catalog_ver < 28 이고 저장값이 V27_PRICE_SNAPSHOT 그대로인(관리자가 손대지 않은)
//      품목만 새 v28 가격으로 바꾼다. 관리자가 화면에서 고친 가격은 보존하고, 이미 28 이상이면 다시 돌지 않는다(멱등).
//   5) 가격표 사본: startup_scripts/Codex_Shared_v1.js 생활 도감 표시용 매입가도 같은 ×2 로 동기화했다.
//   6) 낚시 판매가(Fishing_Shared_v1.js) · 출석 보상 · 강화/수리 비용은 이번 작업에서 건드리지 않았다.
//
// ── v27 (2026-12-24) — 모험가 마을 잡화상인 NPC: 초기화권 4종 복귀 ─────────
//   형락님: 모험가 마을 자체 NPC 6인방 — 잡화상인 = 포션 + 초기화권 4종.
//   1) 잡화상인 NPC 판매 품목 — RRPG 포션 8종 + 초기화권 4종을 카탈로그에 다시 넣는다.
//        [포션 8종] (RpgPotion_Shared_v1.js 아이디 · 카테고리 'potion' · 매입가/구매가)
//         · 하급 체력 kubejs:potion_hp_minor  40 / 120     · 하급 마나 kubejs:potion_mp_minor  40 / 120
//         · 중급 체력 kubejs:potion_hp_mid   110 / 320     · 중급 마나 kubejs:potion_mp_mid   110 / 320
//         · 상급 체력 kubejs:potion_hp_major 280 / 800     · 상급 마나 kubejs:potion_mp_major 280 / 800
//         · 전투의 비약 kubejs:potion_tonic_power 200 / 650 · 수호의 비약 kubejs:potion_tonic_guard 200 / 650
//        [초기화권 4종] (구매 전용 · sellPrice 0 — 사서 되팔 수 없게)
//         · 직업 초기화권 kubejs:job_reset_ticket   120,000원 (v22 값 그대로)
//         · 스탯 초기화권 kubejs:stat_reset_ticket    50,000원 (v23 값 그대로)
//         · 스킬 초기화권 kubejs:skill_reset_ticket   50,000원
//         · 전직 초기화권 kubejs:adv_change_ticket    80,000원
//      [임시 가격] — 아래 RESET_TICKET_PRICES 표와 CATALOG_TABLE 포션 8줄만 고치면 된다.
//   2) 기존 월드 자동 이관: shop_catalog_ver < 27 이면 ensureCatalog 의 신규 품목 보충 루프가
//      없는 포션·초기화권을 자동으로 넣는다 (이미 27 이상이면 다시 돌지 않는다 · 멱등).
//   3) NPC 상점 열기: ShopShared.srv.openNpcShop(player, 'weapon'|'armor'|'general')
//      — shop:open payload 에 npcShop · initCategory 를 실어 클라이언트가 해당 탭/필터로 연다.
//        weapon → 무기 탭 · armor → 갑옷 탭 · general → 잡화 필터(포션 + 초기화권 4종)
//
// ── v26 (2026-12-22) — 강화 재료 5종 구매가 인하 (카탈로그 v25 → v26) ─────────
//   형락님: "지금도 강화하는데 너무 빡세네" ("농사로는 얼마나 걸려 강화하는데")
//   1) 강화 재료 5종('enhance' 카테고리)의 구매가(buyPrice)만 인하 — 매입가(sellPrice) 0 은 그대로.
//      강화석 5,000→2,500 · 마력 결정 15,000→7,500 · 성공률 보석 50,000→20,000 ·
//      하락 방지권 80,000→30,000 · 파괴 방지석 150,000→50,000
//   2) 다른 572종의 가격·매입가/구매가 비율·재고·시세 등은 v25 그대로다.
//      (강화 골드 곡선 완만화는 startup Forge_Shared_v5.js v19 에서 함께 했다)
//   3) 기존 월드 자동 이관: shop_catalog_ver < 26 이고 저장값이 V25_PRICE_SNAPSHOT([0, oldBuy]) 그대로인
//      강화 재료만 새 가격으로 내린다. 관리자가 고친 가격은 보존하고, 이미 26 이상이면 다시 돌지 않는다(멱등).
//   4) 강화 재료 5종은 모두 sellPrice 0 — 사서 되팔거나 제작해 파는 차익 0건(백업 복원 규칙도 그대로).
//
// ── v25 (2026-12-22) — 상점 매입가 전반 5배 상향 (카탈로그 v24 → v25) ─────────
//   형락님: "상점 경제 강화비용생각해서 수정해보자" · "사람들 돈이 벌려야 강화다던하니까"
//   1) 매입가(sellPrice) > 0 품목 전부 ×5 · 구매가(buyPrice) > 0 품목도 같은 비율 ×5.
//      강화 재료 5종(구매가 5,000/15,000/50,000/80,000/150,000 · 매입 0)과 유리판류(매입 0 · 구매가 그대로),
//      판매 전용(구매 0)은 그대로다. 출석 보상·강화/수리 비용은 이번 작업에서 건드리지 않았다.
//   2) 장비 34종 구매가는 이미 새 매입가의 2배 이상이라 유지(겉날개만 800,000 → 1,500,000).
//   3) 팩의 바닐라·모드 jar 174종 + KubeJS 데이터 조합법 21,800여 개를 전수 검사
//      (제작대·용광로·석재 절단기·Create 기계톱/분쇄/혼합/압착/사출/연성/양조·Farmer's Delight·Ratatouille 등,
//       생활 숙련 판매 보너스 최대 150% 반영)에서 나온 가공 차익 구멍을 원료 구매가 상향으로 모두 막았다.
//      · 가죽 120 · 거북 껍질 800 · 블레이즈 막대 1,200 · 마그마 블록 800 · 연결 틴티드 유리 120
//      · 조약돌·돌·깊은슬레이트·응회암·자갈 35 · 모래·붉은 모래·사암류·화강암 40
//      · 원목(참나무류·정글·아카시아) 100 · 원목(검은참나무·벚나무·맹그로브) 150
//   4) 촉매(입력 그대로 반환) 무한 루프 2종 차단 — 부싯돌(자갈 절단) · 소금(끓는돌)은 매입 0 = 구매 전용.
//   5) 기존 월드 자동 이관: shop_catalog_ver < 25 이고 저장값이 V24_PRICE_SNAPSHOT 과 똑같은
//      (관리자가 손대지 않은) 품목만 새 가격으로 바꾼다. 이미 25 이상이면 다시 돌지 않는다.
//   6) 가격 감사의 숙련 보너스 상한을 실제 값(150%, LIFE_PCT_MAX)에 맞췄다(예전 1.05).
//
// ── 감사 수정 (2026-12-16) ─────────────────────────────────────────
//   1) 돈: deduct(int, ReasonHolder.IGNORED) 단일 서명만 1회 호출하고 전후 잔액
//      델타로 검증한다(다른 서명 재시도 금지). 입금도 deposit(int) 단일 서명 +
//      델타 검증, 부분/과다 입·출금은 되맞추고, 보상 실패는 거래 저널에 남긴다.
//   2) 은행 계좌 캐시는 BANK.accounts 의 현재 객체와 동일할 때만 쓴다(맵 재로드
//      뒤 고아 객체에 거래가 쌓이는 일 방지).
//   3) 아이템 ID 목록이 비어/너무 적게 읽히면 '없는 ID'로 취급하지 않는다
//      (전 품목 purge 방지 — 목록이 정상일 때만 지우고, 절반 넘게 사라지면 중단).
//   4) 가격 역전 금지: 매입가 x 1.05 < 구매가 를 관리자 등록/수정·백업 복원·
//      저장 목록 로드에서 강제한다. 백업 복원은 판매전용(엔더 진주 포함) 구매가
//      부활과 원목 옛 가격(기계톱 차익)도 되돌린다.
//   5) 장바구니/단일 구매 지급은 실제로 늘어난 개수로 검증하고, 롤백은 지급된
//      일반 아이템만 회수한다(원래 있던 인챈트/손상 장비 회수 방지).
//   6) 판매: 내구도가 닳은 장비는 판매 불가(2026-12-19 형락님 "상점에 내구도 달은 갑옷
//      장비들은 못팔게해줘"), 인챈트/각인/커스텀 데이터·내용물 든 가방은 일반가로
//      팔지 않는다(보유 수량 표시도 팔 수 있는 것만 센다).
//   7) 요청 속도 제한 + 상점 목록 캐시 + 보유 수량 1회 스캔으로 577종 전체
//      스캔 비용을 줄이고, 판매전용은 거래 시점에도 강제한다.
//   8) /상점 진단 OP 전용. 동적 시세 펌프 차익을 가격 감사에서 시뮬레이션한다.
//
// ── v21 (2026-12-16) — 상점에 추가한 모드 음식·요리·와인 판매 전용 ─────
//   형락님: "추가된 음식들 구매는 막고 판매만 가능하게해줘"
//   1) 모드 음식 217종(farmersdelight · createfood · create_confectionery · create_winery ·
//      ratatouille · ratatouille_fried_delights · delightful_creators)의 구매가를 0 으로
//      · 판매(매입가)·재고·시세는 그대로 — 상점이 사기만 하고 팔지는 않는다
//      · 화면은 '구매가: 불가' · '판매전용 상품' 으로 나오고, 구매·장바구니 결제는 서버가 거부
//      · 농사 시작용 씨앗 2종(양배추·토마토, 1/2)은 밀 씨앗처럼 구매 가능하게 남긴다
//   2) 기존 월드도 저장된 구매가와 무관하게 마이그레이션에서 0 으로 내린다(v17 이관에서
//      buyPrice = sellPrice x 2 로 들어간 값 포함). 백업 복원도 같은 규칙.
//   3) 카탈로그 버전 20 → 21.
//
// ── v19 (2026-12-15) — 상점 헛점 2개 차단 (기계톱 차익 · 동적 시세 펌프) ──
//   1) 기계톱 원목→판자 차익: Create 기계톱은 원목 1개를 판자 최대 6개로 자른다(조합대 4개).
//      기존 원목 구매가(8/10/12원)로는 판자 6개 매입(숙련 105%)이 더 비싸 자동화 무한 루프였다.
//      → 판자 매입가(플레이어 수입)는 그대로 두고 원목 구매가만 13/13/19원으로 올린다.
//        참나무류: 판자 6개 매입 floor(2x6x1.05)=12 < 13 / 검은참나무류: floor(3x6x1.05)=18 < 19.
//      기존 월드도 저장값이 v18 카탈로그 값 그대로일 때만 올린다(관리자 수정본 보존, 감사 로그로 알림).
//      가격 감사 SPLIT_RECIPES 의 원목→판자도 조합대 4개가 아닌 기계톱 최대 6개 기준으로 본다.
//   2) 동적 시세 펌프: 예전에는 거래 수량 전체에 거래 전 시세를 적용하고 시세는 거래 후
//      수량x2%씩 움직여, 50개 사서(시세 100→200%) 바로 되팔면 매입가가 구매가의 105%가 됐다.
//      → 개당 단계 적용: i번째 개는 시세 (현재 ± 2xi)% 로 계산한다(구매 +, 판매 -, 50~200% 클램프).
//        50개 구매 총액 ≈ 기준가의 149% 평균, 직후 50개 판매 총액 ≈ 매입 기준가의 151% 평균이라
//        매입/구매 비율이 최대 0.5인 카탈로그에서는 숙련 105%를 붙여도 구매 총액의 약 53%만 회수된다.
//      클라이언트 총액 표시(Shop_Client_v21.js)도 같은 단계 합산으로 맞췄다.
//   3) 카탈로그 버전 18 → 19.
//
// ── v18 (2026-12-15) — 팩에 없는 아이템 ID 정리 (상점이 안 열리던 오류) ──
//   서버 로그: Shop_Server_v12.js#1790 / Error in 'ServerEvents.tick' · 'NetworkEvents.dataReceived' · '/상점'
//              Failed to read item stack from create_confectionery:caramel: Item with ID ... does not exist!
//   1) 원인 — 카탈로그 표에 `create_confectionery:caramel` 이 있었다. 이 이름은 모드 lang 에만 있고
//      실제 아이템은 아니다(진짜 아이템은 bar_of_caramel · caramel_bucket).
//      Item.of('없는:아이디') 는 KubeRuntimeException 을 던지는데 이 Rhino 빌드에서는
//      **JS try/catch 로 잡히지 않아** tick · 패킷 · 명령어 전체가 죽었다.
//   2) 수정 — 그 줄을 실제 아이템 caramelized_marshmellow_on_a_stick(30/60) 로 교체.
//   3) 방어 — Item.getTypeList()(게임 안 모든 아이템 ID) 로 한 번 목록을 만들어
//      makeStack 이 Item.of 를 부르기 전에 존재를 확인한다. 없으면 경고만 남기고 그 품목을 건너뛴다
//      (그래서 앞으로 카탈로그에 잘못된 ID 가 하나 들어가도 상점 전체가 죽지 않는다).
//   4) 기존 월드 — 저장된 상점 목록에 남은 없는 ID 를 loadShop 에서 지운다(purgeInvalidShop).
//      카탈로그 버전 17 → 18.
//
// ── v17 (2026-12-15) — 식재료 판매 전용 · 구운 고기 제외 · 빵 30원 복구 · 모드 요리/유리 ──
//   형락님: "그러면 구매막고 판매전용으로 재료들해버려" "그러면 빵도 다시 가격 올려도 괜찮네"
//            "고기 구운거는 그냥 상점에서 빼버리자" "농작물 모드 … 가공식품들 가격넣어서 추가해줘"
//            "와인모드도" "그것들도 넣어줘" "Connected Glass 넣고"
//   1) 식재료 21종을 판매 전용으로 — buyPrice 0, sellPrice 그대로
//      · 밀·감자·당근·비트·사탕수수·호박·수박 조각·사과·달콤한 열매·카카오·달걀·우유 양동이·꿀병·
//        다시마·건조 다시마·갈색 버섯·빨간 버섯·발광 열매·네더 사마귀·열대어·복어
//      · 유저가 직접 농사·채집해서 상점에 파는 구조. 밀 씨앗(sell 1 / buy 2)은 농사 시작용으로 그대로 구매 가능
//      · 기존 월드도 저장된 구매가가 v16 기본값 그대로면 0 으로 내린다(관리자 수정본은 보존)
//   2) 구운 고기·생선 7종(cooked_*)은 상점에서 완전히 뺀다 — 사고팔 수 있는 고기는 이제 없다
//      · 기존 월드 저장 목록과 [백업 복원]에서도 삭제(생고기와 같은 규칙)
//   3) 빵 매입가를 30 으로 되돌린다(구매가 60 그대로). 밀이 판매 전용이라 밀→빵 가공이득이 사라졌기 때문
//      · 저장된 빵이 16/60(v16 값) 또는 30/60 이면 30/60 으로 맞춘다(관리자 수정본은 보존)
//   4) 요리·식품 모드 가공식품 217종('food') + Connected Glass 119종('block') 추가
//      · Farmer's Delight · Create: Winery · Create: Confectionery · Ratatouille · Fried Delights · Create: Food
//      · 원재료·농작물·반죽·부산물은 buyPrice 0(판매 전용) — 사서 상위 요리로 바꿔 되파는 이득 차단
//      · 유리판류는 바닐라와 같이 sellPrice 0(상점이 사지 않음) — 유리 1 → 유리판 16 차익 차단
//   5) 카탈로그 버전 16 → 17. 없는 품목은 자동 보충되므로 기존 월드에도 새 모드 품목이 그대로 들어간다.
//
// ── v16 (2026-12-15) — 밀→빵 가공이득 제거 · 생고기 상점 제외 · '강화' 카테고리 ─────
//   형락님: "밀로 빵만드는건 가공이득 없게하고 / 고기류는 구워진거만 구매 판매하고 생고기들은 없애자"
//            "그리고 상점 카테고리 탭에 강화 추가해서 강화석하고 판매하자"
//   1) 빵 매입가 30 → 16 (구매가 60 그대로)
//      · 밀 3개를 사면 18원(3 × 6)인데 빵이 16원이므로, 사서 구워 되팔면 2원 손해 (숙련 105% 로도 16원)
//      · 밀을 직접 농사지어 만든 빵은 여전히 밀을 그대로 파는 값(3 × 2 = 6원)보다 2.7배 — 가공 자체의 값은 남긴다
//      · 서버가 이관할 때도 저장된 빵 가격이 'v15 카탈로그 값 그대로(30/60)' 일 때만 내린다(관리자 수정본은 보존)
//   2) 날고기·날생선 7종을 상점에서 뺀다 — 구운 것만 사고판다
//      · 뺀 것: beef · porkchop · chicken · mutton · rabbit · cod · salmon
//      · 남긴 것: cooked_beef · cooked_porkchop · cooked_chicken · cooked_mutton · cooked_rabbit ·
//        cooked_cod · cooked_salmon (가격 그대로) + tropical_fish · pufferfish (구운 것이 없는 조합·물약 재료)
//      · 기존 월드 저장 데이터에서도 지운다
//   3) 카테고리 '강화' 신설 — 강화 재료 5종(강화석·마력 결정·성공률 보석·하락 방지권·파괴 방지석)을
//      '기타' 에서 '강화' 로 옮긴다(가격·재고·시세 등 나머지 값은 그대로). 새 품목을 '자동' 으로 넣어도
//      이 5종은 '강화' 로 들어간다.
//   4) 카탈로그 버전 15 → 16. 이관 로그에 뺀 품목·옮긴 카테고리·바뀐 빵 가격이 남는다.
//
// ── v14 (2026-12-15) — 전 품목 개당 거래 + 복사버그 전수 점검 ─────────────
//   형락님: "상점 묶음으로 사고 파는거 하지말고 개당으로 전부 바꿔주고 복사버그 같은거 없는지도 확인하고"
//   1) 카탈로그 290종 전부 개당(count = 1, buyPrice/sellPrice = 개당 값). DEFAULT_SHOP 도 개당.
//      · 기존 월드(shop_catalog_ver < 15)는 한 번 개당으로 환산한다 — 구매가 반올림 · 매입가 내림,
//        환산 후 매입가 >= 판매가가 되면 매입가를 낮춰 역전을 막는다(관리자 수정본도 같은 규칙).
//      · 옛 백업 파일을 복원할 때도 같은 환산을 거친다(itemFromBackup → toUnitEntry).
//   2) 1:N 조합 차익 보정 — 실(양털 1 → 실 4) 4 → 3, 유리판(유리 1 → 16칸) 매입 2 → 0.
//      통나무 → 판자, 블록 → 주괴/조각, 석영 블록 → 석영처럼 이미 손해거나 본전인 것은 그대로.
//      가격 위생 검사(auditShopPrices)를 이관·관리자 등록/수정 때 돌려 로그와 OP 채팅으로 알린다.
//   3) 복사·조작 방어
//      · 수량: 1~999 정수만 통과(0·음수·소수·NaN·Infinity·거대값은 거래 자체를 거부)
//      · 같은 틱에 같은 거래 요청이 두 번 오면 한 번만 처리(더블 클릭·패킷 중복)
//      · 구매 지급: Inventory.add 가 칸을 반만 채우고 false 를 주는 경우까지 실제로 늘어난 개수를
//        세어(예전엔 그 아이템이 공짜로 남았다) 모자라면 받은 만큼 되돌리고 전액 환불
//      · 판매: 인벤토리에서 실제로 빠진 개수만 인정(클라이언트가 보낸 개수 신뢰 안 함), 입금 실패 시 되돌려 줌
//      · 관리자 패킷(가격 수정·품목 추가/삭제·순서·백업/복원·기록 비우기)은 전부 OP 검사, 매입가 >= 판매가는 거부
//      · 점검 모드 중에는 비OP 거래·장바구니 저장도 막힌다
//   4) 화면 문구도 '묶음' → '개' (Shop_Client_v21.js 같은 커밋)
//
// ── v13 (2026-12-15) — 상점 장비 구매가 상향 + /상점 내보내기 ─────────────
//   형락님: "아니 상점가를 올리자" (일반 철·다이아 장비의 수리비가 새 장비 값보다 비싸던 문제)
//   1) 장비 34종(갑옷·도구·방패·거북 등딱지·겉날개) 구매가를 완전 수리비(REPAIR.FULL) × 2.5 이상으로 올렸습니다.
//      · 이미 상점에 들어간 월드에도 적용됩니다 — shop_catalog_ver 14 이관에서 '이전 카탈로그 값 그대로'인
//        품목만 올리고, 관리자가 화면에서 직접 고친 가격은 건드리지 않습니다(EQUIP_REPRICE_PREV).
//      · 매입가(sell)는 그대로 — 재료로 만들어 되파는 이득이 새로 생기지 않습니다.
//   2) OP 명령 /상점 내보내기 — 지금 상점 목록 전체를 kubejs/exported/shop_catalog_export.json 으로
//      내보냅니다. 게임 안에서 고친 가격을 GitHub 에 올려 공유할 때 씁니다(칸 구성은 [백업] 파일과 같음).
//
// ── v12 (2026-12-13) — 경제 장기 컨텐츠 ─────────────────────────────
//  1) 기본/보충 카탈로그 290종 (CATALOG_TABLE)
//       · 원재료(작물·축산·낚시·광물·원목)는 싸게 매입 — 갓 시작해도 몇 백 원씩 쌓인다
//       · 요리 완성품·Create 가공품은 원재료의 5~20배 값으로 매입 (황금 사과 1,200 · 케이크 260 ·
//         정밀 기구 2,500 · 블레이즈 케이크 4,000 …) → 만들수록 돈이 되는 구조
//       · 건축 블록(판자·석재·유리·테라코타·콘크리트·랜턴·구리·Create 케이싱 등) 넉넉히 추가
//       · 갑옷 세트(가죽 → 네더라이트) + 방패·거북 등딱지·겉날개, 강화 재료 5종 판매
//  2) 없는 품목만 자동 보충 — 이미 등록된 itemId 는 건드리지 않는다 (shop_catalog_ver 로 1회만)
//       · v11 기본 12종이 '손대지 않은 그대로'일 때만 가격을 새 밸런스로 맞춘다
//         (관리자가 상점에서 고친 가격·재고·시세는 그대로 둔다)
//       · 이 팩에 없는 아이템 id 는 건너뛰고 서버 로그에 남긴다
//  3) 생활 숙련 판매 보너스 — shop:sell 이 실제로 주는 금액에 적용
//       · 평균 단계 1 → 90%, 10 → 100%, 최고 단계 10단계(절대장인) 달성 시 +5%p (최대 105%)
//       · global.LifeShared 가 없거나 저장값이 깨졌으면 100%로 안전하게 동작
//  4) 가격 규칙: 모든 품목 sell(상점 매입가) < buy(상점 판매가) — 사서 되팔아 이득 보는 구멍 없음
//     강화 재료 5종은 팔기만 한다(sell 0) — 강화석 조합법으로 돈을 찍는 우회로 차단
//   패킷·저장 형식·명령어는 v11 과 완전히 같다 (클라이언트 교체 없이 그대로 호환).
//
// v11 추가: 장바구니 서버 저장 — 상점 창을 닫거나 게임을 껐다 켜고 다시 접속해도 장바구니가 남는다.
//   · 플레이어별 장바구니를 player.persistentData 의 'shop_cart' 문자열 키에 "상품ID:수량" 줄로 보관한다.
//     (예: 'a1:3\na2:1') 저장·복원은 nbtStr 로 읽어 안전하게 다룬다.
//   · 상점을 열 때(shop:open) cartText 로 함께 내려보내고, 클라이언트는 새로 열 때만 이 값으로 장바구니를 복원한다.
//   · 클라이언트가 담기·수량·빼기·비우기 때마다 보내는 shop:save_cart 를 받아 즉시 저장한다.
//     (새 패킷 채널은 Shop_Shared_v2.js 를 건드리지 않는다 — 기존 shop:buy_cart 처럼 문자열 채널명만 쓰면 된다)
//   · shop:buy_cart 결제가 성공하면 서버 장바구니도 비운다(clearCart).
//   · 장바구니는 구매 검증과 무관하게 다시 검증되므로(buy_cart 가 전 항목 재검증) 저장값은 표시용이다.
//     길이·줄 수·수량은 서버에서 한 번 더 잘라 저장한다(최대 64종 · 1~999묶음 · 4096자).
//   나머지 기능·패킷·저장 형식은 v10 과 완전히 같다.
//
// v10 수정(치명): 실제 서버에서 "은행 터미널에는 돈이 있는데 상점은 잔액 0, 판매하면 은행 계좌를 찾지 못함" 현상.
//   2026-12-23: Create: Numismatics 제거 — 화폐는 자체 '원' 지갑(global['RaksWallet'])으로 바뀌었다.
//     (예전 v10 은행 연동 기록은 git 히스토리 참고 — 아래 경로 설명은 옛 Numismatics 계좌 기준)
//     getOrCreateAccount(UUID, BankAccount.Type) / accounts(Map) / BankSavedData 는 모두 존재하고 시그니처도 맞다.
//   그런데도 계좌를 못 찾았으므로, 한 가지 호출 경로에만 의존하지 않고 아래 순서로 전부 시도한다.
//     (자세한 내용은 파일 아래쪽 "v10 은행 연동" 주석 참고)
//   실패할 때 catch (e) {} 로 조용히 삼키던 부분을 전부 없애고, 어느 단계에서 무엇이 실패했는지 로그에 남긴다.
//   새 명령: /상점 진단  → 클래스 로드·BANK·계좌 수·내 UUID·조회 경로·잔액을 채팅과 서버 로그로 보여 준다.
//   나머지 기능·패킷·저장 형식은 v9 과 완전히 같다.
// 필요: kubejs/startup_scripts/Shop_Shared_v2.js + Wallet_Shared_v1.js/Wallet_Server_v1.js + Shop_Client_v21.js (v9 이후 클라이언트 모두 호환)
// v9 추가:
//  13) 1시간마다 동적 시세 자동 변동 — 지난 1시간 동안 쌓인 거래량(구매/판매 묶음)을 반영해
//        순매수면 오르고 순매도면 내리며, 거래가 없어도 ±5% 자연 변동과 100% 쪽 회귀가 일어난다.
//        서버가 꺼져 있던 시간은 최대 3회분만 정산하고(폭주 방지), 결과는 50~200%로 자른다.
//        시세가 바뀌면 상점 화면을 열어 둔 클라이언트에게 shop:market_update 로 조용히 밀어 주고,
//        채팅 공지는 하지 않고 서버 로그만 한 줄 남긴다.
//        기존 동작(거래 시 즉시 ±2%/묶음)은 그대로 유지된다.
// v8 수정(치명): (옛) Numismatics 1.1.x 에서 은행 결제가 항상 실패하던 문제.
//   1.1.x 는 ReasonHolder.empty() 가 없고 deduct(int) 1인자도 없다( deduct(int, ReasonHolder) 만 존재 ).
//   → ReasonHolder.IGNORED(1.1.x) → new ReasonHolder() → deduct(int)(1.0.x) 순서로 시도하도록 바꿈
//   → 입금은 int 범위를 넘으면 나눠서 여러 번 넣도록 바꿈. 그 외 동작·패킷·저장 형식은 v7 과 동일.
// v4~v6 기능 유지: 수량 구매/판매, 전부 팔기, 재고(무제한), 상품 수정/삭제,
//          유저별 즐겨찾기, 거래 기록(최근 100건), 인챈트·커스텀 데이터(components) 저장/지급/차감
// v7 추가:
//   5번) 동적 시세 — 상품 필드 dynamic(0=고정,1=변동) / priceRate(50~200, 기본 100).
//        적용가 = Math.max(1, Math.round(base * priceRate / 100)),
//        변동 상품은 구매 시 +2%/묶음, 판매 시 -2%/묶음 (50~200 사이로 유지)
//   6번) 일반 유저 거래기록 — 비OP 에게는 본인 기록만 logsText 로 내려보낸다
//   8번) 장바구니 결제 — shop:buy_cart (모든 항목을 먼저 검증하고, 하나라도 실패하면 아무것도 바꾸지 않음)
//   9번) 노출 순서 이동(shop:admin_move) + 배지(badge: ''/hot/pick)
//  12번) 상품 목록 JSON 백업/복원 (config/kubejs_shop_backup.json)
(() => {
  // 경제 감사 로그 (2026-12-22) — 기록만, 실패해도 거래에 영향 없음
  function auditLog(entry) {
    try { if (global.EconAudit) global.EconAudit.log(entry) } catch (eEA) {}
  }
  // startup_scripts/Shop_Shared_v2.js 가 없을 때만 쓰는 내장 사본 (v12.1)
  function shopFallbackShared() {
    var CATEGORIES = [
    { id: 'all', label: '전체' },
    { id: 'weapon', label: '무기' },
    { id: 'tool', label: '도구' },
    { id: 'potion', label: '포션' },
    { id: 'block', label: '블록' },
    { id: 'food', label: '음식' },
    { id: 'mineral', label: '광물' },
    { id: 'enhance', label: '강화' },
    { id: 'etc', label: '기타' }
  ]
  function classifyItemId(itemId) {
    var id = String(itemId || '').toLowerCase()
    if (id.indexOf('enhance_stone') >= 0 || id.indexOf('magic_crystal') >= 0 || id.indexOf('luck_gem') >= 0 || id.indexOf('down_protect') >= 0 || id.indexOf('protect_stone') >= 0) return 'enhance'
    if (id.indexOf('potion') >= 0 || id.indexOf('tipped_arrow') >= 0 || id.indexOf('experience_bottle') >= 0 || id.indexOf('honey_bottle') >= 0) return 'potion'
    if (id.indexOf('sword') >= 0 || id.indexOf('bow') >= 0 || id.indexOf('crossbow') >= 0 || id.indexOf('trident') >= 0 || id.indexOf('mace') >= 0 || id.indexOf('shield') >= 0 || id.indexOf('arrow') >= 0) return 'weapon'
    // v30: 'armor'(갑옷) 카테고리 폐지 — 갑옷류를 새로 등록해도 이제 'etc'(기타)로 분류된다
    if (id.indexOf('helmet') >= 0 || id.indexOf('cap') >= 0 || id.indexOf('chestplate') >= 0 || id.indexOf('tunic') >= 0 || id.indexOf('leggings') >= 0 || id.indexOf('pants') >= 0 || id.indexOf('boots') >= 0 || id.indexOf('elytra') >= 0) return 'etc'
    if (id.indexOf('pickaxe') >= 0 || id.indexOf('axe') >= 0 || id.indexOf('shovel') >= 0 || id.indexOf('hoe') >= 0 || id.indexOf('shears') >= 0 || id.indexOf('fishing_rod') >= 0 || id.indexOf('flint_and_steel') >= 0 || id.indexOf('brush') >= 0 || id.indexOf('compass') >= 0 || id.indexOf('clock') >= 0 || id.indexOf('spyglass') >= 0 || id.indexOf('wrench') >= 0) return 'tool'
    if (id.indexOf('apple') >= 0 || id.indexOf('bread') >= 0 || id.indexOf('steak') >= 0 || id.indexOf('beef') >= 0 || id.indexOf('porkchop') >= 0 || id.indexOf('chicken') >= 0 || id.indexOf('mutton') >= 0 || id.indexOf('rabbit') >= 0 || id.indexOf('carrot') >= 0 || id.indexOf('potato') >= 0 || id.indexOf('melon') >= 0 || id.indexOf('berry') >= 0 || id.indexOf('berries') >= 0 || id.indexOf('stew') >= 0 || id.indexOf('soup') >= 0 || id.indexOf('cookie') >= 0 || id.indexOf('cake') >= 0 || id.indexOf('pie') >= 0 || id.indexOf('chorus_fruit') >= 0 || id.indexOf('milk') >= 0 || id.indexOf('cod') >= 0 || id.indexOf('salmon') >= 0 || id.indexOf('kelp') >= 0 || id.indexOf('beetroot') >= 0) return 'food'
    if (id.indexOf('diamond') >= 0 || id.indexOf('emerald') >= 0 || id.indexOf('ingot') >= 0 || id.indexOf('nugget') >= 0 || id.indexOf('raw_') >= 0 || id.indexOf('_ore') >= 0 || id.indexOf('coal') >= 0 || id.indexOf('redstone') >= 0 || id.indexOf('lapis') >= 0 || id.indexOf('quartz') >= 0 || id.indexOf('amethyst') >= 0 || id.indexOf('netherite') >= 0 || id.indexOf('debris') >= 0 || id.indexOf('spur') >= 0 || id.indexOf('bevel') >= 0 || id.indexOf('sprocket') >= 0 || id.indexOf('cog') >= 0 || id.indexOf('crown') >= 0 || id.indexOf('sun') >= 0) return 'mineral'
    if (id.indexOf('stone') >= 0 || id.indexOf('dirt') >= 0 || id.indexOf('grass') >= 0 || id.indexOf('planks') >= 0 || id.indexOf('log') >= 0 || id.indexOf('wood') >= 0 || id.indexOf('glass') >= 0 || id.indexOf('brick') >= 0 || id.indexOf('sand') >= 0 || id.indexOf('gravel') >= 0 || id.indexOf('wool') >= 0 || id.indexOf('concrete') >= 0 || id.indexOf('terracotta') >= 0 || id.indexOf('obsidian') >= 0 || id.indexOf('deepslate') >= 0 || id.indexOf('block') >= 0 || id.indexOf('slab') >= 0 || id.indexOf('stairs') >= 0 || id.indexOf('wall') >= 0 || id.indexOf('fence') >= 0 || id.indexOf('torch') >= 0 || id.indexOf('lantern') >= 0 || id.indexOf('door') >= 0 || id.indexOf('chest') >= 0 || id.indexOf('barrel') >= 0) return 'block'
    return 'etc'
  }
  function formatMoney(n) {
    var num = Math.floor(Number(n) || 0)
    if (num >= 100000000) {
      var eok = Math.floor(num / 100000000)
      var manRest = Math.floor((num % 100000000) / 10000)
      return manRest > 0 ? (eok + '억 ' + manRest + '만') : (eok + '억')
    }
    if (num >= 1000000) {
      return Math.floor(num / 10000) + '만'
    }
    var s = String(num)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }
    return { CATEGORIES: CATEGORIES, classifyItemId: classifyItemId, formatMoney: formatMoney }
  }
  var SHARED = global.ShopShared
  if (!SHARED) {
    // v12.1 수정: startup 스크립트가 없어도 /상점 명령과 상점 창은 살아 있어야 한다.
    //   (예전에는 여기서 return 해서 명령 등록까지 통째로 사라졌다)
    console.error('[Shop] startup_scripts/Shop_Shared_v2.js 를 찾지 못해 내장 기본값으로 동작합니다. 서버를 다시 켜면 원래대로 돌아옵니다.')
    SHARED = shopFallbackShared()
  }

  var CONFIG = {
    OP_LEVEL: 2,
    BACKUP_PATH: 'config/kubejs_shop_backup.json',
    EXPORT_PATH: 'kubejs/exported/shop_catalog_export.json',
    DYNAMIC_MIN_PCT: 50,
    DYNAMIC_MAX_PCT: 200
  }

  var MAX_QTY = 999
  var MAX_LOGS = 100
  var MAX_CART_LINES = 64
  // v11: 장바구니 서버 저장 (플레이어 persistentData)
  var CART_KEY = 'shop_cart'
  var CART_TEXT_MAX = 4096
  var RATE_MIN = CONFIG.DYNAMIC_MIN_PCT
  var RATE_MAX = CONFIG.DYNAMIC_MAX_PCT
  var RATE_STEP = 2
  // 시세 이력(스파크라인) — 품목별 최근 시세(%) 스냅샷 고정 큐. 넘치면 가장 오래된 점부터 버린다
  var HIST_MAX = 24

  // ── v9: 1시간 자동 시세 변동 ──────────────────────────────
  var MARKET_INTERVAL_MS = 3600000 // 1시간
  var MARKET_CHECK_TICKS = 1200    // 60초(20tick/s * 60) 마다 시각만 확인
  var MARKET_MAX_CATCHUP = 3       // 서버가 꺼져 있었을 때 최대 3시간분만 정산
  var MARKET_DRIFT_PCT = 5         // 거래가 없어도 ±5% 자연 변동
  var MARKET_VOLUME_STEP = 1       // 순매수/순매도 1묶음당 ±1%
  var MARKET_VOLUME_CAP = 15       // 거래량 압력은 한 시간에 ±15% 까지
  var MARKET_PULL_RATIO = 0.2      // 100% 쪽으로 편차의 20% 회귀
  var MARKET_MAX_VOLUME = 1000000
  var MARKET_TICK_KEY = 'shop_last_tick'
  // 감사 수정: 가격 상한(int 범위) · 거래 저널 키 · 상점 목록 캐시
  var PRICE_MAX = 2147483647
  var JOURNAL_KEY = 'shop_tx_journal'
  var JOURNAL_MAX_LINES = 200
  var SHOP_CACHE = { ready: false, server: null, list: null, text: null }
  var shopTextWarned = false   // 목록이 너무 클 때 경고를 한 번만
  // 점검 모드 플래그 (server.persistentData boolean — 재시작 후에도 유지)
  var MAINTENANCE_KEY = 'shop_maintenance'

  var McCompoundTag = Java.loadClass('net.minecraft.nbt.CompoundTag')
  var McListTag = Java.loadClass('net.minecraft.nbt.ListTag')

  // ══════════════════════════════════════════════════════════════════
  // 화폐 — 자체 '원' 지갑 (global['RaksWallet'] · server.persistentData 'raks_wallet')
  //   2026-12-23: Create: Numismatics 제거에 따라 지갑으로 전환.
  //   아래 "자체 원 지갑" 자리의 njInit / getBankAccount / balanceOf / depositExact / deductMoney
  //   헬퍼가 예전 계좌 자리를 대신한다 (핸들 = { server, uuid }).
  // ══════════════════════════════════════════════════════════════════
  var NJ = {
    warned: {}
  }

  njInit()

  // 백업 파일용: JsonIO 우선, 안 되면 java.nio.file
  var GsonJsonParser = null
  try {
    GsonJsonParser = Java.loadClass('com.google.gson.JsonParser')
  } catch (e) {
    GsonJsonParser = null
  }

  var FilesApi = null
  var PathsApi = null
  var CharsetsApi = null
  try { FilesApi = Java.loadClass('java.nio.file.Files') } catch (e1) { FilesApi = null }
  try { PathsApi = Java.loadClass('java.nio.file.Paths') } catch (e2) { PathsApi = null }
  try { CharsetsApi = Java.loadClass('java.nio.charset.StandardCharsets') } catch (e3) { CharsetsApi = null }
  if (!FilesApi || !PathsApi || !CharsetsApi) {
    try {
      if (!FilesApi) FilesApi = java.nio.file.Files
      if (!PathsApi) PathsApi = java.nio.file.Paths
      if (!CharsetsApi) CharsetsApi = java.nio.charset.StandardCharsets
    } catch (e4) {}
  }

  // v14: 전 품목 개당 거래 — count 는 항상 1 (예전 '묶음' 값은 개당으로 환산해 둔다)
  //   예) 빵은 묶음 16개일 때 32/8 이었으므로 개당 2/0, 철 주괴는 16개 128/48 이었으므로 개당 8/3
  //   '손대지 않은 v11 씨앗' 판정(isUntouchedSeed)도 이 개당 값과 비교한다
  //   v17: 구운 고기(s2 cooked_beef)는 상점에서 빠졌다 — 기본 11종
  var DEFAULT_SHOP = [
    { id: 's1', itemId: 'minecraft:bread', count: 1, buyPrice: 10, sellPrice: 0, category: 'food', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's3', itemId: 'minecraft:golden_apple', count: 1, buyPrice: 640, sellPrice: 160, category: 'food', rarity: 'rare', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's4', itemId: 'minecraft:torch', count: 1, buyPrice: 5, sellPrice: 0, category: 'block', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's5', itemId: 'minecraft:oak_log', count: 1, buyPrice: 5, sellPrice: 0, category: 'block', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's6', itemId: 'minecraft:cobblestone', count: 1, buyPrice: 5, sellPrice: 0, category: 'block', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's7', itemId: 'minecraft:iron_ingot', count: 1, buyPrice: 40, sellPrice: 15, category: 'mineral', rarity: 'uncommon', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's8', itemId: 'minecraft:gold_ingot', count: 1, buyPrice: 60, sellPrice: 20, category: 'mineral', rarity: 'uncommon', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's9', itemId: 'minecraft:diamond', count: 1, buyPrice: 1280, sellPrice: 480, category: 'mineral', rarity: 'rare', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's10', itemId: 'minecraft:ender_pearl', count: 1, buyPrice: 120, sellPrice: 30, category: 'etc', rarity: 'uncommon', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's11', itemId: 'minecraft:iron_pickaxe', count: 1, buyPrice: 320, sellPrice: 80, category: 'tool', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's12', itemId: 'minecraft:iron_sword', count: 1, buyPrice: 320, sellPrice: 80, category: 'weapon', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' }
  ]

  // v25 — v11 시드 시절 DEFAULT_SHOP 값 [개당 환산 후 매입가, 구매가] (레거시 월드의 '손대지 않은 시드' 판별용)
  //   DEFAULT_SHOP 은 v25 값으로 맞췄고, 아주 오래된 월드(v11 시절 상점이 손대지 않은 시드)도
  //   아래 값과 똑같다면 isUntouchedSeed 가 '손대지 않은 기본값'으로 보고 새 카탈로그 값으로 갱신한다.
  var LEGACY_SEED_SHOP = [
    { itemId: 'minecraft:bread', buyPrice: 2, sellPrice: 0, category: 'food', rarity: 'common' },
    { itemId: 'minecraft:golden_apple', buyPrice: 128, sellPrice: 32, category: 'food', rarity: 'rare' },
    { itemId: 'minecraft:torch', buyPrice: 1, sellPrice: 0, category: 'block', rarity: 'common' },
    { itemId: 'minecraft:oak_log', buyPrice: 1, sellPrice: 0, category: 'block', rarity: 'common' },
    { itemId: 'minecraft:cobblestone', buyPrice: 1, sellPrice: 0, category: 'block', rarity: 'common' },
    { itemId: 'minecraft:iron_ingot', buyPrice: 8, sellPrice: 3, category: 'mineral', rarity: 'uncommon' },
    { itemId: 'minecraft:gold_ingot', buyPrice: 12, sellPrice: 4, category: 'mineral', rarity: 'uncommon' },
    { itemId: 'minecraft:diamond', buyPrice: 256, sellPrice: 96, category: 'mineral', rarity: 'rare' },
    { itemId: 'minecraft:ender_pearl', buyPrice: 24, sellPrice: 6, category: 'etc', rarity: 'uncommon' },
    { itemId: 'minecraft:iron_pickaxe', buyPrice: 64, sellPrice: 16, category: 'tool', rarity: 'common' },
    { itemId: 'minecraft:iron_sword', buyPrice: 64, sellPrice: 16, category: 'weapon', rarity: 'common' }
  ]

  // ══════════════════════════════════════════════════════════════
  // v12 — 기본/보충 카탈로그
  //
  //   원재료는 싸게, 가공품은 비싸게. 표 한 줄 = [아이템ID, 1, 개당 매입가, 개당 판매가, 분류, 등급]
  //     · 매입가(sell) = 상점이 플레이어에게서 사는 값, 판매가(buy) = 상점이 파는 값
  //     · v14 부터 둘째 칸은 항상 1 — 모든 품목을 개당으로 거래한다(예전 '묶음' 표기는 없앴다)
  //       상품의 buyPrice/sellPrice 도 개당 가격 그대로다
  //     · 매입가 < 판매가 를 지켜서, 사서 되팔아 이득 보는 구멍을 만들지 않는다
  //     · 강화 재료 5종은 매입가 0 — 상점이 팔기만 한다
  //     · 유리판(매입 0)은 유리 1개 → 유리판 16개로 불리는 1:N 차익을 막으려고 사지 않는다
  //     · 실 매입 3 — 양털 1개(15) → 실 4개로 불려 파는 차익을 막는다(4 × 3 = 12 < 15)
  //   이 표는 '없는 품목만' 채운다. 이미 상점에 있는 itemId 는 손대지 않는다.
  //   13 (2026-12-14) — 잘못된 아이템 ID 수정분(scute→turtle_scute, raw_cod→cod 등)이 기존 월드에도
  //     실제로 보충되도록 버전을 올린다. 저장된 버전이 13 미만이면 한 번 더 빈 품목만 채운다.
  //   14 (2026-12-15) — 장비 34종 구매가 상향(수리비 < 새 장비 값). 이미 상점에 들어간 장비는
  //     '이전 카탈로그 값 그대로'일 때만 새 값으로 올린다(EQUIP_REPRICE_PREV).
  //     관리자가 상점 화면에서 직접 고친 값은 건드리지 않는다.
  //   15 (2026-12-15) — 전 품목 개당 거래로 전환. 저장된 count > 1 품목은 단가 = 가격 / count 로
  //     환산한다(판매가 내림·구매가 반올림, 역전 방지). 관리자 수정본도 같은 규칙으로 환산한다.
  //   16 (2026-12-15) — 빵 매입가 30 → 16(밀 3개 구매 18원보다 싸게), 날고기·날생선 7종 제거,
  //     강화 재료 5종 카테고리 'etc' → 'enhance'. 기존 월드 저장 데이터에도 한 번에 적용한다.
  //   17 (2026-12-15) — 식재료 판매 전용 · 구운 고기 제외 · 빵 30원 복구 · 모드 요리 217종 + 연결 유리 119종.
  //   18 (2026-12-15) — 이 팩에 **없는 아이템 ID** 를 카탈로그에서 걷어낸다.
  //     · create_confectionery:caramel 은 모드 lang 에만 있는 이름이라 실제 아이템이 아니다
  //       → Item.of 가 예외를 던져 ServerEvents.tick · /상점이 통째로 죽었다(2026-12-15 서버 로그).
  //       같은 자리는 실제 아이템 caramelized_marshmellow_on_a_stick 으로 대체(30/60 유지).
  //     · 기존 월드 저장 목록에 남아 있던 없는 ID 도 loadShop 에서 지운다(purgeInvalidShop).
  //   19 (2026-12-15) — 기계톱 원목→판자 차익 차단: 원목 8종 구매가 상향(8/10/12 → 13/13/19).
  //     · 저장값이 v18 카탈로그 값 그대로일 때만 올린다(관리자 수정본 보존).
  //   20 (2026-12-16) — 엔더 진주(minecraft:ender_pearl) 판매 전용: 구매 불가(buyPrice 0), 매입가 40 그대로.
  //     · 형락님 "엔더진주 못사게 막아". 저장된 구매가가 무엇이든 0 으로 내린다(매입가·재고·시세는 보존).
  //   21 (2026-12-16) — 상점에 추가한 모드 음식·요리·와인 판매 전용: 구매 불가(buyPrice 0), 매입가 그대로.
  //     · 형락님 "추가된 음식들 구매는 막고 판매만 가능하게해줘"
  //     · farmersdelight · createfood · create_confectionery · create_winery · ratatouille ·
  //       ratatouille_fried_delights · delightful_creators 의 'food' 품목 217종 (바닐라 음식은 그대로)
  //     · 농사 시작용 씨앗 2종(양배추·토마토)은 밀 씨앗처럼 구매 가능하게 남긴다
  //   22 (2026-12-21) — 직업 초기화권(kubejs:job_reset_ticket) 판매 추가 (기타 탭 · 120,000원 · 판매 전용 아님).
  //     · 직업 1회 선택 제한과 함께 생기는 유일한 직업 변경 수단 — 기존 상점 이관 때 없는 품목만 추가된다.
  //   23 (2026-12-21) — 스탯 초기화권(kubejs:stat_reset_ticket) 판매 추가 (기타 탭 · 50,000원 · 판매 전용 아님).
  //     · 무료 스탯 초기화 제거 뒤 스탯 재분배 수단 — 직업 초기화권(120,000원)보다 낮은 가격.
  //   30 (2027-01-01) — 생활 상점 갑옷·방어구 27종 판매 제외 (형락님 "생활에 갑옷 방어구 물건들 다지워").
  //     · 바닐라 갑옷 24종(가죽·사슬·철·금·다이아몬드·네더라이트) + 방패 · 거북 등딱지 · 겉날개 = 27종 삭제(카탈로그 569 → 542종).
  //     · 카테고리 'armor'(갑옷) 탭 폐지(10 → 9종) · 기존 월드 저장 목록·즐겨찾기에서도 제거 · 아이템·제작·강화·RRPG 상점은 그대로.
  //   29 (2026-12-29) — 광물 ×10 + 농사·음식·전리품·목재·파생 블록 ×10 (카탈로그 v28 → v29).
  //     · 광물 28 · 음식 229 · 전리품 17 · 목재 16 · 파생 블록 36 ×10 · 차익 방지용 구매가만 인상 7종.
  //     · 건축 블록·장비·포션·강화·초기화권 유지 · V28_PRICE_SNAPSHOT 그대로인 품목만 이관(관리자 수정본 보존) · 150% 기준 차익 0건.
  //   28 (2026-12-27) — 매입가·구매가 전반 2배 상향(카탈로그 v27 → v28).
  //     · sellPrice > 0 506종 ×2 · buyPrice 도 같은 비율 ×2(장비 34종 기준 유지 · 다이아 곡괭이·겉날개만 상향) · 판매/구매 전용 상태 그대로.
  //     · V27_PRICE_SNAPSHOT 그대로인 품목만 이관(관리자 수정본 보존) · 150% 숙련 기준 가공 차익 0건 재확인.
  //   26 (2026-12-22) — 강화 재료 5종 구매가 인하(강화 골드 1.35배 곡선과 함께).
  //     · 강화석 2,500 · 마력 결정 7,500 · 성공률 보석 20,000 · 하락 방지권 30,000 · 파괴 방지석 50,000 (매입 0 그대로)
  //     · V25_PRICE_SNAPSHOT([0, oldBuy]) 그대로인 강화 재료만 이관 — 관리자 수정본은 보존한다.
  //   25 (2026-12-22) — 매입가 전반 5배 상향 + 구매가 같은 비율 상향, 150% 숙련 기준 가공 차익 전수 차단.
  //     · 장비 구매가·강화 재료 구매가·유리판 판매 불가·판매 전용 구매 불가는 그대로.
  //     · V24_PRICE_SNAPSHOT 으로 v24 에서 손대지 않은 품목만 이관하고 관리자 수정본은 보존한다.
  //   24 (2026-12-21) — 초기화권 2종을 상점 판매 목록에서 뺀다 (형락님 "초기화권 지금은 아직 상점에 팔지말고").
  //     · v22/v23 으로 카탈로그·기존 월드 상점에 들어간 직업/스탯 초기화권을 지운다.
  //     · 아이템 자체·우클릭 기능·/give 는 그대로 — 판매만 멈춘다. 뺀 id 번호는 다시 쓰지 않는다.
  // ══════════════════════════════════════════════════════════════
  var CATALOG_VERSION = 30
  var CATALOG_KEY = 'shop_catalog_ver'

  // v27 — 초기화권 4종 [임시 가격] (구매 전용 · sellPrice 0)
  //   ※ 가격을 바꾸려면 아래 buyPrice 숫자만 고치고 CATALOG_VERSION 을 한 번 올린다.
  //     (이미 상점에 들어간 기존 월드의 가격은 관리자 화면에서 고치는 값이 우선한다)
  var RESET_TICKET_PRICES = {
    'kubejs:job_reset_ticket': 120000,   // 직업 초기화권
    'kubejs:stat_reset_ticket': 50000,   // 스탯 초기화권
    'kubejs:skill_reset_ticket': 50000,  // 스킬 초기화권
    'kubejs:adv_change_ticket': 80000    // 전직 초기화권
  }
  var RESET_TICKET_IDS = {
    'kubejs:job_reset_ticket': true,
    'kubejs:stat_reset_ticket': true,
    'kubejs:skill_reset_ticket': true,
    'kubejs:adv_change_ticket': true
  }

  // NPC 상점 모드 — 마지막으로 연 NPC 상점 ('weapon'|'armor'|'general'|'') · 플레이어 UUID 키
  //   v30: 갑옷 탭 폐지 — 'armor' 키로 열어도 전체 탭으로 열린다(현재 모험가 마을 상인은 RRPG 상점 RpgShop_* 을 연다)
  var NPC_SHOP = {}
  var NPC_SHOP_KEYS = { weapon: true, armor: true, general: true }

  // v24 — 상점 판매 목록에서 빼는 초기화권 2종
  var REMOVED_RESET_TICKETS = {
    'kubejs:job_reset_ticket': '직업 초기화권',
    'kubejs:stat_reset_ticket': '스탯 초기화권'
  }

  // v16 — 상점에서 빼는 날고기·날생선 (사서 구워 되팔면 이득이 났다)
  var REMOVED_RAW_MEAT = {
    'minecraft:beef': '소고기',
    'minecraft:porkchop': '돼지고기',
    'minecraft:chicken': '닭고기',
    'minecraft:mutton': '양고기',
    'minecraft:rabbit': '토끼고기',
    'minecraft:cod': '날대구',
    'minecraft:salmon': '날연어'
  }

  // v16 — '강화' 카테고리로 옮기는 강화 재료 5종 (카테고리만 바꾸고 가격·재고 등은 그대로)
  var ENHANCE_CATEGORY = 'enhance'
  var ENHANCE_ITEM_IDS = {
    'kubejs:enhance_stone': true,
    'kubejs:magic_crystal': true,
    'kubejs:luck_gem': true,
    'kubejs:down_protect': true,
    'kubejs:protect_stone': true
  }

  // v16 — 빵 재값 이관용 'v15 카탈로그 값' [매입가(sell), 판매가(buy)].
  //   저장된 빵이 정확히 이 값 그대로(관리자가 손대지 않은 상태)일 때만 새 매입가로 내린다.
  var BREAD_REPRICE_PREV = [30, 60]

  // v17 — 판매 전용(구매 불가)으로 바꾸는 식재료 21종.
  //   값은 [v16 카탈로그 매입가(sell), 구매가(buy)] — 저장된 값이 이것 그대로(관리자가 손대지 않음)일 때만 구매를 막는다.
  var SELL_ONLY_PREV = {
    'minecraft:wheat': [2, 6],
    'minecraft:potato': [2, 6],
    'minecraft:carrot': [2, 6],
    'minecraft:beetroot': [2, 6],
    'minecraft:sugar_cane': [2, 6],
    'minecraft:pumpkin': [8, 20],
    'minecraft:melon_slice': [2, 5],
    'minecraft:apple': [5, 12],
    'minecraft:sweet_berries': [2, 6],
    'minecraft:cocoa_beans': [4, 10],
    'minecraft:egg': [3, 8],
    'minecraft:milk_bucket': [10, 25],
    'minecraft:honey_bottle': [8, 20],
    'minecraft:kelp': [1, 3],
    'minecraft:dried_kelp': [3, 8],
    'minecraft:brown_mushroom': [4, 10],
    'minecraft:red_mushroom': [4, 10],
    'minecraft:glow_berries': [6, 15],
    'minecraft:nether_wart': [6, 15],
    'minecraft:tropical_fish': [8, 20],
    'minecraft:pufferfish': [10, 25],
  }

  // v17 — 'mineral'(광물·주괴·보석·광물 블록) 28종도 판매 전용.
  //   형락님 "철주괴 금주괴 다이아 이런거 구매는 못하고 판매전용으로" — sellPrice 는 저장값 그대로.
  //   광물은 '구매 불가'가 규칙이므로 저장된 구매가가 무엇이든 0 으로 내린다(매입가·재고·시세는 보존).
  var SELL_ONLY_MINERAL = {
    'minecraft:coal': [8, 20],
    'minecraft:charcoal': [6, 15],
    'minecraft:raw_iron': [12, 30],
    'minecraft:raw_gold': [15, 38],
    'minecraft:raw_copper': [8, 20],
    'minecraft:lapis_lazuli': [8, 20],
    'minecraft:redstone': [5, 14],
    'minecraft:quartz': [8, 20],
    'minecraft:amethyst_shard': [12, 30],
    'minecraft:flint': [4, 10],
    'minecraft:clay_ball': [3, 8],
    'minecraft:emerald': [200, 500],
    'minecraft:diamond': [120, 300],
    'minecraft:iron_ingot': [20, 50],
    'minecraft:gold_ingot': [25, 60],
    'minecraft:copper_ingot': [10, 25],
    'minecraft:gold_nugget': [3, 7],
    'minecraft:netherite_scrap': [200, 500],
    'minecraft:netherite_ingot': [800, 2000],
    'minecraft:iron_block': [180, 450],
    'minecraft:gold_block': [225, 560],
    'minecraft:copper_block': [90, 230],
    'minecraft:lapis_block': [72, 180],
    'minecraft:coal_block': [80, 200],
    'minecraft:redstone_block': [45, 110],
    'minecraft:emerald_block': [1800, 4500],
    'minecraft:diamond_block': [1080, 2700],
    'minecraft:netherite_block': [7200, 18000],
  }

  // v17 — 상점에서 완전히 빼는 구운 고기·생선 7종 (사고팔 수 있는 고기는 이제 없다)
  var REMOVED_COOKED = {
    'minecraft:cooked_beef': '스테이크',
    'minecraft:cooked_porkchop': '구운 돼지고기',
    'minecraft:cooked_chicken': '구운 닭고기',
    'minecraft:cooked_mutton': '구운 양고기',
    'minecraft:cooked_rabbit': '구운 토끼고기',
    'minecraft:cooked_cod': '구운 대구',
    'minecraft:cooked_salmon': '구운 연어'
  }

  // v30 — 생활 상점에서 빼는 갑옷·방어구 27종 (형락님 "생활에 갑옷 방어구 물건들 다지워")
  //   아이템 자체·제작·강화·수리(Forge)·RRPG 갑옷상인(RpgShop_*)은 그대로 — 생활 상점 판매 목록에서만 뺀다.
  //   값은 로그·내보내기용 표시 이름.
  var REMOVED_ARMOR = {
    'minecraft:leather_helmet': '가죽 모자',
    'minecraft:leather_chestplate': '가죽 튜닉',
    'minecraft:leather_leggings': '가죽 바지',
    'minecraft:leather_boots': '가죽 부츠',
    'minecraft:chainmail_helmet': '사슬 투구',
    'minecraft:chainmail_chestplate': '사슬 흉갑',
    'minecraft:chainmail_leggings': '사슬 바지',
    'minecraft:chainmail_boots': '사슬 부츠',
    'minecraft:iron_helmet': '철 투구',
    'minecraft:iron_chestplate': '철 흉갑',
    'minecraft:iron_leggings': '철 바지',
    'minecraft:iron_boots': '철 부츠',
    'minecraft:golden_helmet': '금 투구',
    'minecraft:golden_chestplate': '금 흉갑',
    'minecraft:golden_leggings': '금 바지',
    'minecraft:golden_boots': '금 부츠',
    'minecraft:diamond_helmet': '다이아몬드 투구',
    'minecraft:diamond_chestplate': '다이아몬드 흉갑',
    'minecraft:diamond_leggings': '다이아몬드 바지',
    'minecraft:diamond_boots': '다이아몬드 부츠',
    'minecraft:netherite_helmet': '네더라이트 투구',
    'minecraft:netherite_chestplate': '네더라이트 흉갑',
    'minecraft:netherite_leggings': '네더라이트 바지',
    'minecraft:netherite_boots': '네더라이트 부츠',
    'minecraft:shield': '방패',
    'minecraft:turtle_helmet': '거북 등딱지',
    'minecraft:elytra': '겉날개'
  }

  // v30 — 이름만으로도 갑옷류인지 알아본다. 관리자가 분류를 다르게 등록했거나 'armor' 로 저장된
  //   옛 품목까지 v30 이관에서 빠지도록(생활 상점에는 갑옷·방어구를 다시 들이지 않는다).
  function isArmorLikeId(itemId) {
    var id = String(itemId || '').toLowerCase()
    if (REMOVED_ARMOR[id]) return true
    if (id.indexOf('helmet') >= 0 || id.indexOf('chestplate') >= 0 || id.indexOf('leggings') >= 0) return true
    if (id.indexOf('boots') >= 0 || id.indexOf('elytra') >= 0 || id.indexOf('shield') >= 0) return true
    if (id.indexOf('horse_armor') >= 0 || id.indexOf('wolf_armor') >= 0) return true
    return false
  }

  // v17 — 상점에서 완전히 빼는 Create 품목 35종 (형락님 "Create 는 다빼자")
  var REMOVED_CREATE = {
    'create:andesite_alloy': true, 'create:zinc_ingot': true, 'create:brass_ingot': true,
    'create:brass_sheet': true, 'create:iron_sheet': true, 'create:copper_sheet': true,
    'create:golden_sheet': true, 'create:sturdy_sheet': true, 'create:cogwheel': true,
    'create:large_cogwheel': true, 'create:shaft': true, 'create:belt_connector': true,
    'create:andesite_casing': true, 'create:copper_casing': true, 'create:brass_casing': true,
    'create:industrial_iron_block': true, 'create:brass_block': true, 'create:zinc_block': true,
    'create:fluid_pipe': true, 'create:brass_funnel': true, 'create:andesite_funnel': true,
    'create:track': true, 'create:precision_mechanism': true, 'create:electron_tube': true,
    'create:brass_hand': true, 'create:crushing_wheel': true, 'create:millstone': true,
    'create:mechanical_press': true, 'create:encased_fan': true, 'create:mechanical_mixer': true,
    'create:deployer': true, 'create:mechanical_pump': true, 'create:steam_engine': true,
    'create:copper_backtank': true, 'create:blaze_cake': true
  }

  // v17 — 빵 매입가 복구용 'v16 값' [매입가(sell), 판매가(buy)].
  //   저장된 빵이 16/60(v16) 또는 30/60(v15 이전) 그대로면 30/60 으로 맞춘다.
  var BREAD_RAISE_PREV = [16, 60]

  // v20 — 엔더 진주 판매 전용(구매 불가). 형락님 "엔더진주 못사게 막아".
  //   광물과 같은 '구매 불가 규칙' 품목 — 저장된 구매가가 무엇이든 0 으로 내린다(매입가·재고·시세는 보존).
  var SELL_ONLY_PEARL = {
    'minecraft:ender_pearl': true
  }

  // v25 — 촉매(입력 그대로 반환) 무한 루프 차단으로 '구매 전용'(sell 0 · buy > 0)으로 바꾼 품목.
  //   · minecraft:flint — Farmer's Delight 자갈 절단: 자갈 1개를 그대로 돌려받으면서 10% 확률로 부싯돌이 나온다
  //     → 자갈 한 개만 있으면 소모가 없어 부싯돌을 무한히 얻을 수 있었다 (부싯돌 매입가 0 으로 차단)
  //   · ratatouille:salt — 끓는돌 + 물 → 소금 + 끓는돌 (끓는돌 반환) → 소금을 무한히 얻을 수 있었다 (매입가 0)
  //   구매는 가능(상점 구매가 유지)하고 판매만 막는다 — 유리판류와 같은 '구매 전용' 상태.
  var PURCHASE_ONLY_IDS = {
    'minecraft:flint': true,
    'ratatouille:salt': true
  }
  function isPurchaseOnlyItem(itemId) { return !!PURCHASE_ONLY_IDS[String(itemId)] }

  // v21 — 상점에 추가한 모드 음식·요리·와인 판매 전용(구매 불가).
  //   형락님 "추가된 음식들 구매는 막고 판매만 가능하게해줘" (2026-12-16)
  //   · 판매는 그대로 — 매입가(sellPrice)·재고·시세는 건드리지 않고 구매가(buyPrice)만 0 으로 내린다
  //   · 저장된 구매가가 무엇이든 0 으로 내린다(관리자가 화면에서 고친 값도 '구매 불가'가 규칙)
  //   · 바닐라(minecraft:) 음식은 그대로 둔다 — 빵·케이크처럼 사서 쓰는 품목은 이번 요청 범위가 아니다
  var MOD_FOOD_NAMESPACES = {
    'farmersdelight': true,
    'createfood': true,
    'create_winery': true,
    'vinery': true,
    'ratatouille': true,
    'ratatouille_fried_delights': true,
    'delightful_creators': true
  }
  // 농사 시작용 씨앗 2종 — 밀 씨앗(1/2)처럼 구매 가능하게 남긴다(씨앗이 없으면 그 작물을 시작할 수 없다)
  var MOD_STARTER_SEEDS = {
    'farmersdelight:cabbage_seeds': true,
    'farmersdelight:tomato_seeds': true
  }

  // 이 품목이 '추가한 모드 음식(판매 전용)'인가 — 모드 네임스페이스 + 상점 분류 'food'
  function isSellOnlyModFood(itemId, category) {
    var id = String(itemId)
    if (isPurchaseOnlyItem(id)) return false  // v25: 구매 전용 품목(부싯돌·소금)은 판매 전용 계산에서 제외
    var cut = id.indexOf(':')
    if (cut <= 0) return false
    if (!MOD_FOOD_NAMESPACES[id.substring(0, cut)]) return false
    if (MOD_STARTER_SEEDS[id]) return false
    return String(category) === 'food'
  }

  // v19 — 기계톱 차익 차단용 원목 'v18 카탈로그 값' [매입가(sell), 구매가(buy)].
  //   저장값이 이것 그대로일 때만 구매가를 새 카탈로그 값(13/13/19)으로 올린다.
  var LOG_REPRICE_PREV = {
    'minecraft:oak_log': [3, 8],
    'minecraft:spruce_log': [3, 8],
    'minecraft:birch_log': [3, 8],
    'minecraft:jungle_log': [4, 10],
    'minecraft:acacia_log': [4, 10],
    'minecraft:dark_oak_log': [5, 12],
    'minecraft:cherry_log': [5, 12],
    'minecraft:mangrove_log': [5, 12]
  }

  var CATALOG_TABLE = [
    // ── 원재료 (날것) (67종) ──
    //   v16: 날고기·날생선(beef·porkchop·chicken·mutton·rabbit·cod·salmon)은 상점에서 뺐습니다.
    //   v17: 작물·달걀·우유·꿀·버섯 등 식재료 21종은 buyPrice 0 = 판매 전용(직접 농사·채집해서 파는 구조).
    //        밀 씨앗만 농사 시작용으로 구매 가능(1/2).
    ['minecraft:wheat', 1, 200, 0, 'food', 'common'],
    ['minecraft:wheat_seeds', 1, 100, 200, 'food', 'common'],
    ['minecraft:potato', 1, 200, 0, 'food', 'common'],
    ['minecraft:carrot', 1, 200, 0, 'food', 'common'],
    ['minecraft:beetroot', 1, 200, 0, 'food', 'common'],
    ['minecraft:sugar_cane', 1, 200, 0, 'food', 'common'],
    ['minecraft:pumpkin', 1, 800, 0, 'food', 'common'],
    ['minecraft:melon_slice', 1, 200, 0, 'food', 'common'],
    ['minecraft:apple', 1, 500, 0, 'food', 'common'],
    ['minecraft:sweet_berries', 1, 200, 0, 'food', 'common'],
    ['minecraft:cocoa_beans', 1, 400, 0, 'food', 'common'],
    ['minecraft:egg', 1, 300, 0, 'food', 'common'],
    ['minecraft:milk_bucket', 1, 1000, 0, 'food', 'common'],
    ['minecraft:honey_bottle', 1, 800, 0, 'food', 'common'],
    ['minecraft:kelp', 1, 100, 0, 'food', 'common'],
    ['minecraft:dried_kelp', 1, 300, 0, 'food', 'common'],
    ['minecraft:brown_mushroom', 1, 400, 0, 'food', 'common'],
    ['minecraft:red_mushroom', 1, 400, 0, 'food', 'common'],
    ['minecraft:glow_berries', 1, 600, 0, 'food', 'common'],
    ['minecraft:nether_wart', 1, 600, 0, 'food', 'common'],
    ['minecraft:tropical_fish', 1, 800, 0, 'food', 'common'],
    ['minecraft:pufferfish', 1, 1000, 0, 'food', 'common'],
    ['minecraft:leather', 1, 800, 2400, 'etc', 'common'],
    ['minecraft:rabbit_hide', 1, 600, 1500, 'etc', 'common'],
    ['minecraft:string', 1, 300, 1000, 'etc', 'common'],
    ['minecraft:feather', 1, 200, 600, 'etc', 'common'],
    ['minecraft:white_wool', 1, 600, 2000, 'block', 'common'],
    ['minecraft:ink_sac', 1, 400, 1000, 'etc', 'common'],
    ['minecraft:bone', 1, 400, 1000, 'etc', 'common'],
    ['minecraft:gunpowder', 1, 800, 2000, 'etc', 'common'],
    ['minecraft:slime_ball', 1, 800, 2000, 'etc', 'common'],
    ['minecraft:blaze_rod', 1, 4000, 24000, 'etc', 'uncommon'],
    //   v20: 엔더 진주는 구매 불가(판매 전용) — 매입 40 그대로, 구매 0
    ['minecraft:ender_pearl', 1, 4000, 0, 'etc', 'uncommon'],
    ['minecraft:magma_cream', 1, 6000, 15000, 'etc', 'uncommon'],
    ['minecraft:ghast_tear', 1, 12000, 30000, 'etc', 'rare'],
    ['minecraft:prismarine_shard', 1, 1200, 3000, 'etc', 'common'],
    ['minecraft:prismarine_crystals', 1, 1400, 3500, 'etc', 'common'],
    ['minecraft:nautilus_shell', 1, 6000, 15000, 'etc', 'uncommon'],
    ['minecraft:turtle_scute', 1, 4000, 16000, 'etc', 'uncommon'],
    ['minecraft:phantom_membrane', 1, 5000, 12000, 'etc', 'uncommon'],
    ['minecraft:coal', 1, 800, 0, 'mineral', 'common'],
    ['minecraft:charcoal', 1, 600, 0, 'mineral', 'common'],
    ['minecraft:raw_iron', 1, 1200, 0, 'mineral', 'common'],
    ['minecraft:raw_gold', 1, 1500, 0, 'mineral', 'common'],
    ['minecraft:raw_copper', 1, 800, 0, 'mineral', 'common'],
    ['minecraft:lapis_lazuli', 1, 800, 0, 'mineral', 'common'],
    ['minecraft:redstone', 1, 500, 0, 'mineral', 'common'],
    ['minecraft:quartz', 1, 800, 0, 'mineral', 'common'],
    ['minecraft:amethyst_shard', 1, 1200, 0, 'mineral', 'common'],
    ['minecraft:flint', 1, 0, 200, 'mineral', 'common'],
    ['minecraft:clay_ball', 1, 300, 0, 'mineral', 'common'],
    ['minecraft:emerald', 1, 20000, 0, 'mineral', 'rare'],
    ['minecraft:diamond', 1, 12000, 0, 'mineral', 'rare'],
    ['minecraft:iron_ingot', 1, 2000, 0, 'mineral', 'uncommon'],
    ['minecraft:gold_ingot', 1, 2500, 0, 'mineral', 'uncommon'],
    ['minecraft:copper_ingot', 1, 1000, 0, 'mineral', 'common'],
    ['minecraft:gold_nugget', 1, 300, 0, 'mineral', 'common'],
    ['minecraft:netherite_scrap', 1, 20000, 0, 'mineral', 'rare'],
    ['minecraft:netherite_ingot', 1, 80000, 0, 'mineral', 'epic'],
    ['minecraft:oak_log', 1, 300, 2000, 'block', 'common'],  // v19: 기계톱 판자 6개 차익 차단,
    ['minecraft:spruce_log', 1, 300, 2000, 'block', 'common'],  // v19: 기계톱 판자 6개 차익 차단,
    ['minecraft:birch_log', 1, 300, 2000, 'block', 'common'],  // v19: 기계톱 판자 6개 차익 차단,
    ['minecraft:jungle_log', 1, 400, 2000, 'block', 'common'],  // v19: 기계톱 판자 6개 차익 차단,
    ['minecraft:acacia_log', 1, 400, 2000, 'block', 'common'],  // v19: 기계톱 판자 6개 차익 차단,
    ['minecraft:dark_oak_log', 1, 500, 3000, 'block', 'common'],  // v19: 기계톱 판자 6개 차익 차단,
    ['minecraft:cherry_log', 1, 500, 3000, 'block', 'common'],  // v19: 기계톱 판자 6개 차익 차단,
    ['minecraft:mangrove_log', 1, 500, 3000, 'block', 'common'],  // v19: 기계톱 판자 6개 차익 차단,
    // ── 가공품 · 요리 (12종) ──
    //   v16: 빵 매입가 30 → 16 이었으나, v17 에서 밀이 판매 전용이 되어 가공이득이 사라져 30 으로 복구(구매가 60 그대로).
    //   v17: 구운 고기·생선 7종(cooked_*)은 상점에서 완전히 뺐습니다.
    ['minecraft:bread', 1, 3000, 6000, 'food', 'common'],
    ['minecraft:cookie', 1, 800, 2000, 'food', 'common'],
    ['minecraft:pumpkin_pie', 1, 10000, 22000, 'food', 'uncommon'],
    ['minecraft:cake', 1, 26000, 60000, 'food', 'uncommon'],
    ['minecraft:mushroom_stew', 1, 7000, 16000, 'food', 'uncommon'],
    ['minecraft:beetroot_soup', 1, 10000, 22000, 'food', 'uncommon'],
    ['minecraft:rabbit_stew', 1, 14000, 30000, 'food', 'uncommon'],
    ['minecraft:baked_potato', 1, 1500, 3500, 'food', 'common'],
    ['minecraft:golden_apple', 1, 120000, 280000, 'food', 'rare'],
    ['minecraft:golden_carrot', 1, 9000, 20000, 'food', 'uncommon'],
    ['minecraft:honey_block', 1, 20000, 45000, 'block', 'uncommon'],
    ['minecraft:dried_kelp_block', 1, 10000, 22000, 'block', 'common'],
    // ── 건축 블록 (123종) ──
    ['minecraft:oak_planks', 1, 200, 500, 'block', 'common'],
    ['minecraft:spruce_planks', 1, 200, 500, 'block', 'common'],
    ['minecraft:birch_planks', 1, 200, 500, 'block', 'common'],
    ['minecraft:jungle_planks', 1, 200, 500, 'block', 'common'],
    ['minecraft:acacia_planks', 1, 200, 500, 'block', 'common'],
    ['minecraft:dark_oak_planks', 1, 300, 700, 'block', 'common'],
    ['minecraft:cherry_planks', 1, 300, 700, 'block', 'common'],
    ['minecraft:mangrove_planks', 1, 300, 700, 'block', 'common'],
    ['minecraft:cobblestone', 1, 10, 70, 'block', 'common'],
    ['minecraft:stone', 1, 20, 70, 'block', 'common'],
    ['minecraft:smooth_stone', 1, 20, 50, 'block', 'common'],
    ['minecraft:stone_bricks', 1, 30, 70, 'block', 'common'],
    ['minecraft:mossy_stone_bricks', 1, 40, 100, 'block', 'common'],
    ['minecraft:cracked_stone_bricks', 1, 40, 100, 'block', 'common'],
    ['minecraft:chiseled_stone_bricks', 1, 40, 100, 'block', 'common'],
    ['minecraft:andesite', 1, 20, 60, 'block', 'common'],
    ['minecraft:diorite', 1, 20, 400, 'block', 'common'],
    ['minecraft:granite', 1, 20, 700, 'block', 'common'],
    ['minecraft:polished_andesite', 1, 30, 70, 'block', 'common'],
    ['minecraft:polished_diorite', 1, 30, 70, 'block', 'common'],
    ['minecraft:polished_granite', 1, 30, 70, 'block', 'common'],
    ['minecraft:tuff', 1, 20, 70, 'block', 'common'],
    ['minecraft:polished_tuff', 1, 30, 70, 'block', 'common'],
    ['minecraft:tuff_bricks', 1, 40, 100, 'block', 'common'],
    ['minecraft:chiseled_tuff', 1, 40, 100, 'block', 'common'],
    ['minecraft:calcite', 1, 30, 80, 'block', 'common'],
    ['minecraft:dripstone_block', 1, 40, 500, 'block', 'common'],
    ['minecraft:deepslate', 1, 20, 60, 'block', 'common'],
    ['minecraft:cobbled_deepslate', 1, 20, 70, 'block', 'common'],
    ['minecraft:polished_deepslate', 1, 30, 70, 'block', 'common'],
    ['minecraft:deepslate_bricks', 1, 40, 100, 'block', 'common'],
    ['minecraft:deepslate_tiles', 1, 40, 100, 'block', 'common'],
    ['minecraft:blackstone', 1, 30, 80, 'block', 'common'],
    ['minecraft:polished_blackstone', 1, 40, 90, 'block', 'common'],
    ['minecraft:polished_blackstone_bricks', 1, 40, 100, 'block', 'common'],
    ['minecraft:chiseled_polished_blackstone', 1, 40, 100, 'block', 'common'],
    ['minecraft:basalt', 1, 30, 80, 'block', 'common'],
    ['minecraft:sandstone', 1, 20, 700, 'block', 'common'],
    ['minecraft:cut_sandstone', 1, 30, 80, 'block', 'common'],
    ['minecraft:smooth_sandstone', 1, 30, 80, 'block', 'common'],
    ['minecraft:red_sandstone', 1, 20, 80, 'block', 'common'],
    ['minecraft:sand', 1, 20, 700, 'block', 'common'],
    ['minecraft:red_sand', 1, 20, 700, 'block', 'common'],
    ['minecraft:gravel', 1, 20, 70, 'block', 'common'],
    ['minecraft:dirt', 1, 10, 30, 'block', 'common'],
    ['minecraft:obsidian', 1, 2500, 6000, 'block', 'uncommon'],
    ['minecraft:crying_obsidian', 1, 4000, 10000, 'block', 'uncommon'],
    ['minecraft:netherrack', 1, 10, 30, 'block', 'common'],
    ['minecraft:nether_bricks', 1, 60, 150, 'block', 'common'],
    ['minecraft:end_stone', 1, 30, 80, 'block', 'common'],
    ['minecraft:purpur_block', 1, 120, 300, 'block', 'uncommon'],
    ['minecraft:magma_block', 1, 1500, 16000, 'block', 'uncommon'],
    ['minecraft:soul_sand', 1, 50, 700, 'block', 'common'],
    ['minecraft:bricks', 1, 500, 1200, 'block', 'common'],
    ['minecraft:glass', 1, 30, 80, 'block', 'common'],
    ['minecraft:glass_pane', 1, 0, 5, 'block', 'common'],
    ['minecraft:tinted_glass', 1, 120, 300, 'block', 'uncommon'],
    ['minecraft:white_stained_glass', 1, 40, 100, 'block', 'common'],
    ['minecraft:black_stained_glass', 1, 40, 100, 'block', 'common'],
    ['minecraft:gray_stained_glass', 1, 40, 100, 'block', 'common'],
    ['minecraft:red_stained_glass', 1, 40, 100, 'block', 'common'],
    ['minecraft:blue_stained_glass', 1, 40, 100, 'block', 'common'],
    ['minecraft:lime_stained_glass', 1, 40, 100, 'block', 'common'],
    ['minecraft:cyan_stained_glass', 1, 40, 100, 'block', 'common'],
    ['minecraft:yellow_stained_glass', 1, 40, 100, 'block', 'common'],
    ['minecraft:purple_stained_glass', 1, 40, 100, 'block', 'common'],
    ['minecraft:terracotta', 1, 300, 800, 'block', 'common'],
    ['minecraft:white_terracotta', 1, 400, 1000, 'block', 'common'],
    ['minecraft:black_terracotta', 1, 400, 1000, 'block', 'common'],
    ['minecraft:gray_terracotta', 1, 400, 1000, 'block', 'common'],
    ['minecraft:red_terracotta', 1, 400, 1000, 'block', 'common'],
    ['minecraft:blue_terracotta', 1, 400, 1000, 'block', 'common'],
    ['minecraft:white_concrete_powder', 1, 40, 100, 'block', 'common'],
    ['minecraft:black_concrete_powder', 1, 40, 100, 'block', 'common'],
    ['minecraft:gray_concrete_powder', 1, 40, 100, 'block', 'common'],
    ['minecraft:red_concrete_powder', 1, 40, 100, 'block', 'common'],
    ['minecraft:blue_concrete_powder', 1, 40, 100, 'block', 'common'],
    ['minecraft:lime_concrete_powder', 1, 40, 100, 'block', 'common'],
    ['minecraft:cyan_concrete_powder', 1, 40, 100, 'block', 'common'],
    ['minecraft:white_concrete', 1, 50, 120, 'block', 'common'],
    ['minecraft:black_concrete', 1, 50, 120, 'block', 'common'],
    ['minecraft:gray_concrete', 1, 50, 120, 'block', 'common'],
    ['minecraft:red_concrete', 1, 50, 120, 'block', 'common'],
    ['minecraft:blue_concrete', 1, 50, 120, 'block', 'common'],
    ['minecraft:lime_concrete', 1, 50, 120, 'block', 'common'],
    ['minecraft:cyan_concrete', 1, 50, 120, 'block', 'common'],
    ['minecraft:quartz_block', 1, 4000, 10000, 'block', 'uncommon'],
    ['minecraft:smooth_quartz', 1, 4500, 11000, 'block', 'uncommon'],
    ['minecraft:chiseled_quartz_block', 1, 4500, 11000, 'block', 'uncommon'],
    ['minecraft:prismarine', 1, 1500, 3500, 'block', 'uncommon'],
    ['minecraft:prismarine_bricks', 1, 2000, 4500, 'block', 'uncommon'],
    ['minecraft:dark_prismarine', 1, 2000, 4500, 'block', 'uncommon'],
    ['minecraft:sea_lantern', 1, 3500, 8000, 'block', 'uncommon'],
    ['minecraft:torch', 1, 200, 500, 'block', 'common'],
    ['minecraft:soul_torch', 1, 300, 700, 'block', 'common'],
    ['minecraft:lantern', 1, 1200, 3000, 'block', 'common'],
    ['minecraft:soul_lantern', 1, 1600, 3800, 'block', 'common'],
    ['minecraft:campfire', 1, 1500, 3500, 'block', 'common'],
    ['minecraft:soul_campfire', 1, 2000, 4500, 'block', 'common'],
    ['minecraft:jack_o_lantern', 1, 1200, 3000, 'block', 'common'],
    ['minecraft:redstone_lamp', 1, 4000, 9000, 'block', 'uncommon'],
    ['minecraft:sea_pickle', 1, 80, 200, 'block', 'common'],
    ['minecraft:end_rod', 1, 3000, 7000, 'block', 'uncommon'],
    ['minecraft:glowstone', 1, 2000, 5000, 'block', 'uncommon'],
    ['minecraft:shroomlight', 1, 200, 500, 'block', 'uncommon'],
    ['minecraft:ochre_froglight', 1, 450, 1100, 'block', 'uncommon'],
    ['minecraft:verdant_froglight', 1, 450, 1100, 'block', 'uncommon'],
    ['minecraft:pearlescent_froglight', 1, 450, 1100, 'block', 'uncommon'],
    ['minecraft:iron_bars', 1, 600, 1500, 'block', 'common'],
    ['minecraft:chain', 1, 600, 1500, 'block', 'common'],
    ['minecraft:iron_block', 1, 18000, 0, 'mineral', 'uncommon'],
    ['minecraft:gold_block', 1, 22500, 0, 'mineral', 'uncommon'],
    ['minecraft:copper_block', 1, 9000, 0, 'mineral', 'common'],
    ['minecraft:lapis_block', 1, 7200, 0, 'mineral', 'uncommon'],
    ['minecraft:coal_block', 1, 8000, 0, 'mineral', 'common'],
    ['minecraft:redstone_block', 1, 4500, 0, 'mineral', 'common'],
    ['minecraft:emerald_block', 1, 180000, 0, 'mineral', 'rare'],
    ['minecraft:diamond_block', 1, 108000, 0, 'mineral', 'rare'],
    ['minecraft:netherite_block', 1, 720000, 0, 'mineral', 'epic'],
    ['minecraft:cut_copper', 1, 1200, 3000, 'block', 'common'],
    ['minecraft:exposed_cut_copper', 1, 1500, 3800, 'block', 'common'],
    ['minecraft:weathered_cut_copper', 1, 1800, 4500, 'block', 'common'],
    ['minecraft:oxidized_cut_copper', 1, 2200, 5500, 'block', 'common'],
    // ── Create 가공품 · 기계 — v17: 35종 전부 상점에서 뺐습니다 (형락님 "Create 는 다빼자").
    //    요리 모드(create_winery · createfood · create_ratatouille)는 아래 v17 구역에 그대로 있습니다.
    // ── 장비 (도구 · 무기) (7종) ──
    //   v30 (2027-01-01) — 형락님 "생활에 갑옷 방어구 물건들 다지워": 갑옷 27종(가죽·사슬·철·금·다이아몬드·네더라이트 각 4부위 24종 +
    //     방패 · 거북 등딱지 · 겉날개)은 상점 판매 목록에서 뺐다(REMOVED_ARMOR · 기존 월드도 v30 이관에서 제거). 아래 도구 5종 · 무기 2종은 그대로다.
    //   v13 (2026-12-15) — 형락님 "아니 상점가를 올리자"
    //     모루 수리비(Forge_Shared_v5 REPAIR.FULL — 내구도 0% 기준)가 새 장비 값보다 비싸져서
    //     '고쳐 쓰는 것보다 새로 사는 게 싼' 품목이 생겼습니다. 수리비는 그대로 두고 상점 구매가를 올립니다.
    //     · 규칙: 구매가 >= 그 장비의 완전 수리비 × 2.5 (최저 시세 50% 에서도 수리비의 1.25배)
    //       - 가죽·사슬(수리 3,000) 7,500 ~ 15,000 / 철(도구 3,000 · 검 3,200 · 갑옷 4,500) 7,500 · 8,000 · 12,000~22,000
    //       - 금(갑옷 5,000) 13,000 ~ 24,000 / 다이아(도구·검 5,000 · 갑옷 18,000) 12,500 · 45,000~72,000
    //       - 네더라이트(갑옷 100,000) 250,000~450,000 — 기존 값이 이미 기준 이상이라 깎지 않고 유지
    //       - 방패(수리 1,500) 3,800 · 거북 등딱지(5,000) 12,500 · 겉날개(180,000) 800,000 유지
    //     · 매입가(sell)는 손대지 않았습니다 — 재료로 만들어 되파는 이득이 새로 생기지 않게.
    ['minecraft:iron_pickaxe', 1, 1200, 7500, 'tool', 'common'],
    ['minecraft:iron_axe', 1, 1200, 7500, 'tool', 'common'],
    ['minecraft:iron_shovel', 1, 450, 7500, 'tool', 'common'],
    ['minecraft:iron_hoe', 1, 900, 7500, 'tool', 'common'],
    ['minecraft:iron_sword', 1, 900, 8000, 'weapon', 'common'],
    ['minecraft:diamond_pickaxe', 1, 7000, 14000, 'tool', 'rare'],
    ['minecraft:diamond_sword', 1, 5000, 12500, 'weapon', 'rare'],
    // ── 강화 재료 (5종) — v16: 카테고리 'enhance'(강화) 로 이동 · v26: 구매가 인하 ──
    ['kubejs:enhance_stone', 1, 0, 2500, 'enhance', 'uncommon'],
    ['kubejs:magic_crystal', 1, 0, 7500, 'enhance', 'rare'],
    ['kubejs:luck_gem', 1, 0, 20000, 'enhance', 'rare'],
    ['kubejs:down_protect', 1, 0, 30000, 'enhance', 'rare'],
    ['kubejs:protect_stone', 1, 0, 50000, 'enhance', 'epic'],
    // v27 — 잡화상인 NPC 포션 8종 (RpgPotion_Shared_v1.js · 카테고리 'potion')
    //   [임시 가격: 매입가 sellPrice, 구매가 buyPrice] — 숫자만 바꾸면 된다
    ['kubejs:potion_hp_minor', 1, 80, 240, 'potion', 'common'],
    ['kubejs:potion_hp_mid', 1, 220, 640, 'potion', 'uncommon'],
    ['kubejs:potion_hp_major', 1, 560, 1600, 'potion', 'rare'],
    ['kubejs:potion_mp_minor', 1, 80, 240, 'potion', 'common'],
    ['kubejs:potion_mp_mid', 1, 220, 640, 'potion', 'uncommon'],
    ['kubejs:potion_mp_major', 1, 560, 1600, 'potion', 'rare'],
    ['kubejs:potion_tonic_power', 1, 400, 1300, 'potion', 'rare'],
    ['kubejs:potion_tonic_guard', 1, 400, 1300, 'potion', 'rare'],
    // (v22/v23 초기화권 2종은 v24 에서 빠졌다가 v27(2026-12-24)에 4종으로 돌아왔다 — 잡화상인 NPC)
    //   [임시 가격] buyPrice 만 바꾸면 된다 (sellPrice 0 = 구매 전용 · 되팔기 불가)
    ['kubejs:job_reset_ticket', 1, 0, RESET_TICKET_PRICES['kubejs:job_reset_ticket'], 'etc', 'rare'],
    ['kubejs:stat_reset_ticket', 1, 0, RESET_TICKET_PRICES['kubejs:stat_reset_ticket'], 'etc', 'uncommon'],
    ['kubejs:skill_reset_ticket', 1, 0, RESET_TICKET_PRICES['kubejs:skill_reset_ticket'], 'etc', 'uncommon'],
    ['kubejs:adv_change_ticket', 1, 0, RESET_TICKET_PRICES['kubejs:adv_change_ticket'], 'etc', 'rare'],
    // ══════════════════════════════════════════════════════════════
    // v17 — 모드 아이템: 요리·식품 가공식품 217종('food') + 연결 유리 119종('block')
    //   · 원재료(농작물·포도·반죽·부산물)와 반제품은 sellPrice 만 있고 buyPrice 0 = 판매 전용
    //     (사서 상위 요리로 바꿔 되파는 이득을 막는다)
    //   · 만들기 쉬운 것(단순 굽기·혼합·1단계)은 싸게, 냄비 다중 재료 요리·정식·디저트·
    //     발효·숙성 와인은 비싸게. v21 부터는 가공식품도 buyPrice 0 = 판매 전용(구매 불가)
    //     · v17~v20 은 buyPrice = sellPrice x 2 였다. 형락님 "추가된 음식들 구매는 막고 판매만"
    //     · 씨앗 2종(양배추·토마토, 1/2)만 구매 가능 — 밀 씨앗과 같은 농사 시작용
    //   · 아이템 ID 는 각 모드 jar 의 assets/<mod>/models/item 과 lang/en_us.json 으로 확인했다
    //   · 씨앗 2종만 구매 가능(농사 시작용, 밀 씨앗과 같은 1/2)
    // ══════════════════════════════════════════════════════════════
    // ── Create: Winery (와인) ──
    ['create_winery:champaign', 1, 16000, 0, 'food', 'rare'], // Champaign
    ['create_winery:bordeaux', 1, 13000, 0, 'food', 'rare'], // Bordeaux
    ['create_winery:zinfandel', 1, 11000, 0, 'food', 'uncommon'], // Zinfandel
    ['create_winery:cabernet_sauvignon', 1, 10500, 0, 'food', 'uncommon'], // Cabernet Sauvignon
    ['create_winery:merlot', 1, 10000, 0, 'food', 'uncommon'], // Merlot
    ['create_winery:pinot_noir', 1, 9500, 0, 'food', 'uncommon'], // Pinot Noir
    ['create_winery:rose', 1, 9500, 0, 'food', 'uncommon'], // Rosé
    ['create_winery:chardonnay', 1, 9000, 0, 'food', 'uncommon'], // Chardonnay
    ['create_winery:riesling', 1, 8500, 0, 'food', 'uncommon'], // Riesling
    ['create_winery:cider', 1, 5000, 0, 'food', 'common'], // Cider
    ['create_winery:grape_juice', 1, 2000, 0, 'food', 'common'], // Grape Juice
    ['create_winery:apple_must', 1, 1600, 0, 'food', 'common'], // Apple Must
    ['create_winery:apple_juice', 1, 1400, 0, 'food', 'common'], // Apple Juice
    ['create_winery:red_grapes', 1, 800, 0, 'food', 'common'], // Red Grapes
    ['create_winery:white_grapes', 1, 800, 0, 'food', 'common'], // White Grapes
    ['create_winery:red_grape_pomace', 1, 300, 0, 'food', 'common'], // Red Grape Pomace
    ['create_winery:white_grape_pomace', 1, 300, 0, 'food', 'common'], // White Grape Pomace
    // ── Create: Food ──
    ['createfood:cheesecake', 1, 12000, 0, 'food', 'rare'], // Cheesecake
    ['createfood:meat_pie', 1, 11000, 0, 'food', 'uncommon'], // Meat Pie
    ['createfood:berry_pie', 1, 10000, 0, 'food', 'uncommon'], // Sweet Berry Pie
    ['createfood:smores_pie', 1, 10000, 0, 'food', 'uncommon'], // S'mores Pie
    ['createfood:cheeseburger', 1, 9000, 0, 'food', 'uncommon'], // Cheeseburger
    ['createfood:chicken_burger', 1, 8500, 0, 'food', 'uncommon'], // Chicken Burger
    ['createfood:hamburger', 1, 8500, 0, 'food', 'uncommon'], // Hamburger
    ['createfood:mutton_stew_bowl', 1, 7000, 0, 'food', 'uncommon'], // Mutton Stew
    ['createfood:pork_stew_bowl', 1, 7000, 0, 'food', 'uncommon'], // Pork Stew
    ['createfood:shakshuka_bowl', 1, 7000, 0, 'food', 'uncommon'], // Shakshuka
    ['createfood:vegetable_burger', 1, 7000, 0, 'food', 'uncommon'], // Vegetable Burger
    ['createfood:fish_chowder_bowl', 1, 6500, 0, 'food', 'uncommon'], // Fish Chowder
    ['createfood:hot_dog', 1, 6500, 0, 'food', 'uncommon'], // Hot Dog
    ['createfood:macaroni_bowl', 1, 6000, 0, 'food', 'uncommon'], // Macaroni
    ['createfood:panna_cotta_bowl', 1, 6000, 0, 'food', 'uncommon'], // Panna Cotta
    ['createfood:pasta_plate', 1, 6000, 0, 'food', 'uncommon'], // Pasta
    ['createfood:scotch_egg', 1, 6000, 0, 'food', 'uncommon'], // Scotch Egg
    ['createfood:kelp_soup_bowl', 1, 5500, 0, 'food', 'common'], // Kelp Soup
    ['createfood:nacho_bowl', 1, 5500, 0, 'food', 'common'], // Nachos
    ['createfood:rice_pudding_bowl', 1, 5500, 0, 'food', 'common'], // Rice Pudding
    ['createfood:sausages', 1, 5500, 0, 'food', 'common'], // Sausages
    ['createfood:pemmican', 1, 5000, 0, 'food', 'common'], // Pemmican
    ['createfood:cannoli', 1, 4500, 0, 'food', 'common'], // Cannoli
    ['createfood:cream_cheese', 1, 4500, 0, 'food', 'common'], // Cream Cheese
    ['createfood:fishcake', 1, 4500, 0, 'food', 'common'], // Fishcake
    ['createfood:milkshake_bottle', 1, 4500, 0, 'food', 'common'], // Milkshake
    ['createfood:mozzarella_sticks', 1, 4500, 0, 'food', 'common'], // Mozzarella Sticks
    ['createfood:protein_bar', 1, 4500, 0, 'food', 'common'], // Protein Bar
    ['createfood:sausage_patty', 1, 4500, 0, 'food', 'common'], // Sausage Patty
    ['createfood:breakfast_bar', 1, 4000, 0, 'food', 'common'], // Breakfast Bar
    ['createfood:cooked_beef_cuts', 1, 4000, 0, 'food', 'common'], // Cooked Beef Cuts
    ['createfood:fish_sticks', 1, 4000, 0, 'food', 'common'], // Fish Sticks
    ['createfood:rabbit_jerky', 1, 4000, 0, 'food', 'common'], // Rabbit Jerky
    ['createfood:yogurt_bowl', 1, 4000, 0, 'food', 'common'], // Yogurt
    ['createfood:beef_meatball', 1, 3500, 0, 'food', 'common'], // Beef Meatball
    ['createfood:custard_bottle', 1, 3500, 0, 'food', 'common'], // Custard
    ['createfood:donut_sugar', 1, 3500, 0, 'food', 'common'], // Donut
    ['createfood:ricotta', 1, 3500, 0, 'food', 'common'], // Ricotta
    ['createfood:tortilla_chip_bowl', 1, 3500, 0, 'food', 'common'], // Tortilla Chips
    ['createfood:trail_mix', 1, 3500, 0, 'food', 'common'], // Trail Mix
    ['createfood:hash_browns', 1, 3200, 0, 'food', 'common'], // Hash Browns
    ['createfood:butterscotch', 1, 3000, 0, 'food', 'common'], // Butterscotch
    ['createfood:caramel', 1, 3000, 0, 'food', 'common'], // Caramel
    ['createfood:cheese_pizza_slice', 1, 3000, 0, 'food', 'common'], // Slice of Pizza
    ['createfood:fruit_leather', 1, 3000, 0, 'food', 'common'], // Fruit Leather
    ['createfood:gravy_bottle', 1, 3000, 0, 'food', 'common'], // Gravy
    ['createfood:scone', 1, 3000, 0, 'food', 'common'], // Scone
    ['createfood:sour_cream_bottle', 1, 3000, 0, 'food', 'common'], // Sour Cream
    ['createfood:tater_tots', 1, 3000, 0, 'food', 'common'], // Tater Tots
    ['createfood:toffee', 1, 3000, 0, 'food', 'common'], // Toffee
    ['createfood:yogurt_bottle', 1, 3000, 0, 'food', 'common'], // Yogurt
    ['createfood:cheesecake_slice', 1, 2800, 0, 'food', 'common'], // Slice of Cheesecake
    ['createfood:potato_chips', 1, 2800, 0, 'food', 'common'], // Potato Chips
    ['createfood:meat_pie_slice', 1, 2600, 0, 'food', 'common'], // Slice of Meat Pie
    ['createfood:french_toast_slice', 1, 2500, 0, 'food', 'common'], // French Toast
    ['createfood:fried_egg_plate', 1, 2500, 0, 'food', 'common'], // Fried Egg
    ['createfood:pretzel_stick', 1, 2500, 0, 'food', 'common'], // Pretzel Stick
    ['createfood:taco_sauce_bottle', 1, 2500, 0, 'food', 'common'], // Taco Sauce
    ['createfood:berry_pie_slice', 1, 2400, 0, 'food', 'common'], // Slice of Sweet Berry Pie
    ['createfood:heavy_cream_bottle', 1, 2400, 0, 'food', 'common'], // Heavy Cream
    ['createfood:smores_pie_slice', 1, 2400, 0, 'food', 'common'], // Slice of S'mores Pie
    ['createfood:biscuit', 1, 2200, 0, 'food', 'common'], // Biscuit
    ['createfood:butter', 1, 2200, 0, 'food', 'common'], // Butter
    ['createfood:macaroni', 1, 2200, 0, 'food', 'common'], // Macaroni
    ['createfood:marshmallow', 1, 2200, 0, 'food', 'common'], // Marshmallow
    ['createfood:pasta', 1, 2200, 0, 'food', 'common'], // Pasta
    ['createfood:pita_chips', 1, 2200, 0, 'food', 'common'], // Pita Chips
    ['createfood:pumpernickel_bread', 1, 2200, 0, 'food', 'common'], // Pumpernickel Bread
    ['createfood:apple_juice_bottle', 1, 2000, 0, 'food', 'common'], // Apple Juice
    ['createfood:boiled_egg', 1, 1800, 0, 'food', 'common'], // Boiled Egg
    ['createfood:pita_bread', 1, 1800, 0, 'food', 'common'], // Pita Bread
    ['createfood:shortbread_cookie', 1, 1800, 0, 'food', 'common'], // Shortbread
    ['createfood:graham_cracker', 1, 1400, 0, 'food', 'common'], // Graham Cracker
    ['createfood:bun', 1, 1200, 0, 'food', 'common'], // Bun
    ['createfood:cheese_slice', 1, 1200, 0, 'food', 'common'], // Slice of Cheese
    ['createfood:toast_slice', 1, 1200, 0, 'food', 'common'], // Toast Slice
    ['createfood:bread_slice', 1, 800, 0, 'food', 'common'], // Bread Slice
    // ── Farmer's Delight ──
    ['farmersdelight:honey_glazed_ham', 1, 17000, 0, 'food', 'rare'], // Plate of Honey Glazed Ham
    ['farmersdelight:smoked_ham', 1, 15000, 0, 'food', 'rare'], // Smoked Ham
    ['farmersdelight:roast_chicken', 1, 14000, 0, 'food', 'rare'], // Plate of Roast Chicken
    ['farmersdelight:shepherds_pie', 1, 14000, 0, 'food', 'rare'], // Plate of Shepherd's Pie
    ['farmersdelight:sweet_berry_cheesecake', 1, 11500, 0, 'food', 'uncommon'], // Sweet Berry Cheesecake
    ['farmersdelight:ham', 1, 11000, 0, 'food', 'uncommon'], // Ham
    ['farmersdelight:apple_pie', 1, 10000, 0, 'food', 'uncommon'], // Apple Pie
    ['farmersdelight:chocolate_pie', 1, 10000, 0, 'food', 'uncommon'], // Chocolate Pie
    ['farmersdelight:steak_and_potatoes', 1, 9000, 0, 'food', 'uncommon'], // Steak and Potatoes
    ['farmersdelight:stuffed_pumpkin', 1, 9000, 0, 'food', 'uncommon'], // Bowl of Stuffed Pumpkin
    ['farmersdelight:pasta_with_meatballs', 1, 8500, 0, 'food', 'uncommon'], // Pasta with Meatballs
    ['farmersdelight:pasta_with_mutton_chop', 1, 8500, 0, 'food', 'uncommon'], // Pasta with Mutton Chop
    ['farmersdelight:ratatouille', 1, 8000, 0, 'food', 'uncommon'], // Ratatouille
    ['farmersdelight:beef_stew', 1, 7500, 0, 'food', 'uncommon'], // Beef Stew
    ['farmersdelight:dumplings', 1, 7500, 0, 'food', 'uncommon'], // Dumplings
    ['farmersdelight:squid_ink_pasta', 1, 7500, 0, 'food', 'uncommon'], // Squid Ink Pasta
    ['farmersdelight:cabbage_rolls', 1, 7000, 0, 'food', 'uncommon'], // Cabbage Rolls
    ['farmersdelight:fried_rice', 1, 7000, 0, 'food', 'uncommon'], // Fried Rice
    ['farmersdelight:hamburger', 1, 7000, 0, 'food', 'uncommon'], // Hamburger
    ['farmersdelight:vegetable_noodles', 1, 7000, 0, 'food', 'uncommon'], // Vegetable Noodles
    ['farmersdelight:baked_cod_stew', 1, 6500, 0, 'food', 'uncommon'], // Baked Cod Stew
    ['farmersdelight:fish_stew', 1, 6500, 0, 'food', 'uncommon'], // Fish Stew
    ['farmersdelight:noodle_soup', 1, 6500, 0, 'food', 'uncommon'], // Noodle Soup
    ['farmersdelight:chicken_soup', 1, 6000, 0, 'food', 'uncommon'], // Chicken Soup
    ['farmersdelight:gleaming_salad', 1, 6000, 0, 'food', 'uncommon'], // Bowl of Gleaming Salad
    ['farmersdelight:stuffed_potato', 1, 6000, 0, 'food', 'uncommon'], // Stuffed Potato
    ['farmersdelight:fruit_salad', 1, 5500, 0, 'food', 'common'], // Fruit Salad
    ['farmersdelight:mushroom_rice', 1, 5500, 0, 'food', 'common'], // Mushroom Rice
    ['farmersdelight:mutton_wrap', 1, 5500, 0, 'food', 'common'], // Mutton Wrap
    ['farmersdelight:pumpkin_soup', 1, 5500, 0, 'food', 'common'], // Pumpkin Soup
    ['farmersdelight:vegetable_soup', 1, 5500, 0, 'food', 'common'], // Vegetable Soup
    ['farmersdelight:bacon_and_eggs', 1, 5000, 0, 'food', 'common'], // Bacon and Eggs
    ['farmersdelight:barbecue_stick', 1, 5000, 0, 'food', 'common'], // Barbecue on a Stick
    ['farmersdelight:glow_berry_custard', 1, 5000, 0, 'food', 'common'], // Glow Berry Custard
    ['farmersdelight:nether_salad', 1, 5000, 0, 'food', 'common'], // Nether Salad
    ['farmersdelight:onion_soup', 1, 5000, 0, 'food', 'common'], // Onion Soup
    ['farmersdelight:bone_broth', 1, 4500, 0, 'food', 'common'], // Bone Broth
    ['farmersdelight:cod_roll', 1, 4500, 0, 'food', 'common'], // Cod Roll
    ['farmersdelight:salmon_roll', 1, 4500, 0, 'food', 'common'], // Salmon Roll
    ['farmersdelight:chicken_sandwich', 1, 4400, 0, 'food', 'common'], // Chicken Sandwich
    ['farmersdelight:kelp_roll', 1, 4200, 0, 'food', 'common'], // Kelp Roll
    ['farmersdelight:bacon_sandwich', 1, 4000, 0, 'food', 'common'], // Bacon Sandwich
    ['farmersdelight:mixed_salad', 1, 4000, 0, 'food', 'common'], // Mixed Salad
    ['farmersdelight:roasted_mutton_chops', 1, 4000, 0, 'food', 'common'], // Roasted Mutton Chops
    ['farmersdelight:egg_sandwich', 1, 3400, 0, 'food', 'common'], // Egg Sandwich
    ['farmersdelight:apple_cider', 1, 3000, 0, 'food', 'common'], // Apple Cider
    ['farmersdelight:sweet_berry_cheesecake_slice', 1, 2800, 0, 'food', 'common'], // Slice of Sweet Berry Cheesecake
    ['farmersdelight:hot_cocoa', 1, 2600, 0, 'food', 'common'], // Hot Cocoa
    ['farmersdelight:apple_pie_slice', 1, 2400, 0, 'food', 'common'], // Slice of Apple Pie
    ['farmersdelight:chocolate_pie_slice', 1, 2400, 0, 'food', 'common'], // Slice of Chocolate Pie
    ['farmersdelight:pumpkin_pie_slice', 1, 2400, 0, 'food', 'common'], // Slice of Pumpkin Pie
    ['farmersdelight:cake_slice', 1, 2200, 0, 'food', 'common'], // Slice of Cake
    ['farmersdelight:melon_juice', 1, 1800, 0, 'food', 'common'], // Melon Juice
    ['farmersdelight:tomato_sauce', 1, 1800, 0, 'food', 'common'], // Tomato Sauce
    ['farmersdelight:beef_patty', 1, 1600, 0, 'food', 'common'], // Beef Patty
    ['farmersdelight:cooked_bacon', 1, 1600, 0, 'food', 'common'], // Cooked Bacon
    ['farmersdelight:cooked_mutton_chops', 1, 1600, 0, 'food', 'common'], // Cooked Mutton Chops
    ['farmersdelight:cooked_salmon_slice', 1, 1600, 0, 'food', 'common'], // Cooked Salmon Slice
    ['farmersdelight:cooked_chicken_cuts', 1, 1400, 0, 'food', 'common'], // Cooked Chicken Cuts
    ['farmersdelight:cooked_cod_slice', 1, 1400, 0, 'food', 'common'], // Cooked Cod Slice
    ['farmersdelight:honey_cookie', 1, 1400, 0, 'food', 'common'], // Honey Cookie
    ['farmersdelight:melon_popsicle', 1, 1400, 0, 'food', 'common'], // Melon Popsicle
    ['farmersdelight:raw_pasta', 1, 1400, 0, 'food', 'common'], // Raw Pasta
    ['farmersdelight:sweet_berry_cookie', 1, 1400, 0, 'food', 'common'], // Sweet Berry Cookie
    ['farmersdelight:milk_bottle', 1, 1200, 0, 'food', 'common'], // Milk Bottle
    ['farmersdelight:cooked_rice', 1, 1000, 0, 'food', 'common'], // Cooked Rice
    ['farmersdelight:fried_egg', 1, 1000, 0, 'food', 'common'], // Fried Egg
    ['farmersdelight:kelp_roll_slice', 1, 1000, 0, 'food', 'common'], // Kelp Roll Slice
    ['farmersdelight:pie_crust', 1, 800, 0, 'food', 'common'], // Pie Crust
    ['farmersdelight:wheat_dough', 1, 600, 0, 'food', 'common'], // Wheat Dough
    ['farmersdelight:cabbage', 1, 500, 0, 'food', 'common'], // Cabbage
    ['farmersdelight:tomato', 1, 500, 0, 'food', 'common'], // Tomato
    ['farmersdelight:onion', 1, 400, 0, 'food', 'common'], // Onion
    ['farmersdelight:rice', 1, 400, 0, 'food', 'common'], // Rice
    ['farmersdelight:cabbage_leaf', 1, 200, 0, 'food', 'common'], // Cabbage Leaf
    ['farmersdelight:pumpkin_slice', 1, 200, 0, 'food', 'common'], // Pumpkin Slice
    ['farmersdelight:cabbage_seeds', 1, 100, 200, 'food', 'common'], // Cabbage Seeds
    ['farmersdelight:tomato_seeds', 1, 100, 200, 'food', 'common'], // Tomato Seeds
    // ── Create: Ratatouille ──
    ['ratatouille:sausage', 1, 6500, 0, 'food', 'uncommon'], // Sausage
    ['ratatouille:raw_sausage', 1, 4500, 0, 'food', 'common'], // Raw Sausage
    ['ratatouille:cocoa_butter', 1, 1200, 0, 'food', 'common'], // Cocoa Butter
    ['ratatouille:cocoa_powder', 1, 1000, 0, 'food', 'common'], // Cocoa Powder
    ['ratatouille:salt', 1, 0, 400, 'food', 'common'], // Salt
    ['ratatouille:wheat_kernels', 1, 300, 0, 'food', 'common'], // Wheat Kernels
    // ── Ratatouille: Fried Delights (튀김·패스트푸드) ──
    ['ratatouille_fried_delights:burger', 1, 9500, 0, 'food', 'uncommon'], // Burger
    ['ratatouille_fried_delights:chocolate_sundae', 1, 7000, 0, 'food', 'uncommon'], // Chocolate Sundae
    ['ratatouille_fried_delights:hot_dog', 1, 6500, 0, 'food', 'uncommon'], // Hot Dog
    ['ratatouille_fried_delights:boba_cup', 1, 6000, 0, 'food', 'uncommon'], // Boba Cup
    ['ratatouille_fried_delights:ice_cream', 1, 6000, 0, 'food', 'uncommon'], // Ice Cream
    ['ratatouille_fried_delights:chocolate_donut', 1, 5500, 0, 'food', 'common'], // Chocolate Donut
    ['ratatouille_fried_delights:creamy_donut', 1, 5500, 0, 'food', 'common'], // Creamy Donut
    ['ratatouille_fried_delights:fried_apple_pie', 1, 5500, 0, 'food', 'common'], // Fried Apple Pie
    ['ratatouille_fried_delights:vanilla_cone', 1, 5500, 0, 'food', 'common'], // Vanilla Cone
    ['ratatouille_fried_delights:fried_donut', 1, 5000, 0, 'food', 'common'], // Fried Donut
    ['ratatouille_fried_delights:cheese', 1, 4500, 0, 'food', 'common'], // Cheese
    ['ratatouille_fried_delights:cola', 1, 4500, 0, 'food', 'common'], // Cola
    ['ratatouille_fried_delights:pancake', 1, 4500, 0, 'food', 'common'], // Pancake
    ['ratatouille_fried_delights:chicken_nuggets', 1, 4200, 0, 'food', 'common'], // Chicken Nuggets
    ['ratatouille_fried_delights:onion_rings', 1, 3600, 0, 'food', 'common'], // Onion Rings
    ['ratatouille_fried_delights:french_fries', 1, 3500, 0, 'food', 'common'], // French Fries
    ['ratatouille_fried_delights:butter', 1, 2200, 0, 'food', 'common'], // Butter
    ['ratatouille_fried_delights:cheese_slice', 1, 1200, 0, 'food', 'common'], // Cheese Slice
    ['ratatouille_fried_delights:breadcrumb', 1, 600, 0, 'food', 'common'], // Breadcrumb
    // ── Connected Glass (연결 유리·유리판) — 블록은 바닐라 유리 수준,
    //    유리판은 sell 0(상점이 사지 않음) = 유리 1 → 유리판 16 차익 차단 ──
    ['connectedglass:borderless_glass', 1, 40, 100, 'block', 'common'], // Connecting Glass
    ['connectedglass:borderless_glass_black', 1, 40, 100, 'block', 'common'], // Connecting Black Stained Glass
    ['connectedglass:borderless_glass_blue', 1, 40, 100, 'block', 'common'], // Connecting Blue Stained Glass
    ['connectedglass:borderless_glass_brown', 1, 40, 100, 'block', 'common'], // Connecting Brown Stained Glass
    ['connectedglass:borderless_glass_cyan', 1, 40, 100, 'block', 'common'], // Connecting Cyan Stained Glass
    ['connectedglass:borderless_glass_gray', 1, 40, 100, 'block', 'common'], // Connecting Gray Stained Glass
    ['connectedglass:borderless_glass_green', 1, 40, 100, 'block', 'common'], // Connecting Green Stained Glass
    ['connectedglass:borderless_glass_light_blue', 1, 40, 100, 'block', 'common'], // Connecting Light Blue Stained Glass
    ['connectedglass:borderless_glass_light_gray', 1, 40, 100, 'block', 'common'], // Connecting Light Gray Stained Glass
    ['connectedglass:borderless_glass_lime', 1, 40, 100, 'block', 'common'], // Connecting Lime Stained Glass
    ['connectedglass:borderless_glass_magenta', 1, 40, 100, 'block', 'common'], // Connecting Magenta Stained Glass
    ['connectedglass:borderless_glass_orange', 1, 40, 100, 'block', 'common'], // Connecting Orange Stained Glass
    ['connectedglass:borderless_glass_pink', 1, 40, 100, 'block', 'common'], // Connecting Pink Stained Glass
    ['connectedglass:borderless_glass_purple', 1, 40, 100, 'block', 'common'], // Connecting Purple Stained Glass
    ['connectedglass:borderless_glass_red', 1, 40, 100, 'block', 'common'], // Connecting Red Stained Glass
    ['connectedglass:borderless_glass_white', 1, 40, 100, 'block', 'common'], // Connecting White Stained Glass
    ['connectedglass:borderless_glass_yellow', 1, 40, 100, 'block', 'common'], // Connecting Yellow Stained Glass
    ['connectedglass:clear_glass', 1, 40, 100, 'block', 'common'], // Clear Glass
    ['connectedglass:clear_glass_black', 1, 40, 100, 'block', 'common'], // Clear Black Stained Glass
    ['connectedglass:clear_glass_blue', 1, 40, 100, 'block', 'common'], // Clear Blue Stained Glass
    ['connectedglass:clear_glass_brown', 1, 40, 100, 'block', 'common'], // Clear Brown Stained Glass
    ['connectedglass:clear_glass_cyan', 1, 40, 100, 'block', 'common'], // Clear Cyan Stained Glass
    ['connectedglass:clear_glass_gray', 1, 40, 100, 'block', 'common'], // Clear Gray Stained Glass
    ['connectedglass:clear_glass_green', 1, 40, 100, 'block', 'common'], // Clear Green Stained Glass
    ['connectedglass:clear_glass_light_blue', 1, 40, 100, 'block', 'common'], // Clear Light Blue Stained Glass
    ['connectedglass:clear_glass_light_gray', 1, 40, 100, 'block', 'common'], // Clear Light Gray Stained Glass
    ['connectedglass:clear_glass_lime', 1, 40, 100, 'block', 'common'], // Clear Lime Stained Glass
    ['connectedglass:clear_glass_magenta', 1, 40, 100, 'block', 'common'], // Clear Magenta Stained Glass
    ['connectedglass:clear_glass_orange', 1, 40, 100, 'block', 'common'], // Clear Orange Stained Glass
    ['connectedglass:clear_glass_pink', 1, 40, 100, 'block', 'common'], // Clear Pink Stained Glass
    ['connectedglass:clear_glass_purple', 1, 40, 100, 'block', 'common'], // Clear Purple Stained Glass
    ['connectedglass:clear_glass_red', 1, 40, 100, 'block', 'common'], // Clear Red Stained Glass
    ['connectedglass:clear_glass_white', 1, 40, 100, 'block', 'common'], // Clear White Stained Glass
    ['connectedglass:clear_glass_yellow', 1, 40, 100, 'block', 'common'], // Clear Yellow Stained Glass
    ['connectedglass:scratched_glass', 1, 40, 100, 'block', 'common'], // Scratched Glass
    ['connectedglass:scratched_glass_black', 1, 40, 100, 'block', 'common'], // Scratched Black Stained Glass
    ['connectedglass:scratched_glass_blue', 1, 40, 100, 'block', 'common'], // Scratched Blue Stained Glass
    ['connectedglass:scratched_glass_brown', 1, 40, 100, 'block', 'common'], // Scratched Brown Stained Glass
    ['connectedglass:scratched_glass_cyan', 1, 40, 100, 'block', 'common'], // Scratched Cyan Stained Glass
    ['connectedglass:scratched_glass_gray', 1, 40, 100, 'block', 'common'], // Scratched Gray Stained Glass
    ['connectedglass:scratched_glass_green', 1, 40, 100, 'block', 'common'], // Scratched Green Stained Glass
    ['connectedglass:scratched_glass_light_blue', 1, 40, 100, 'block', 'common'], // Scratched Light Blue Stained Glass
    ['connectedglass:scratched_glass_light_gray', 1, 40, 100, 'block', 'common'], // Scratched Light Gray Stained Glass
    ['connectedglass:scratched_glass_lime', 1, 40, 100, 'block', 'common'], // Scratched Lime Stained Glass
    ['connectedglass:scratched_glass_magenta', 1, 40, 100, 'block', 'common'], // Scratched Magenta Stained Glass
    ['connectedglass:scratched_glass_orange', 1, 40, 100, 'block', 'common'], // Scratched Orange Stained Glass
    ['connectedglass:scratched_glass_pink', 1, 40, 100, 'block', 'common'], // Scratched Pink Stained Glass
    ['connectedglass:scratched_glass_purple', 1, 40, 100, 'block', 'common'], // Scratched Purple Stained Glass
    ['connectedglass:scratched_glass_red', 1, 40, 100, 'block', 'common'], // Scratched Red Stained Glass
    ['connectedglass:scratched_glass_white', 1, 40, 100, 'block', 'common'], // Scratched White Stained Glass
    ['connectedglass:scratched_glass_yellow', 1, 40, 100, 'block', 'common'], // Scratched Yellow Stained Glass
    ['connectedglass:tinted_borderless_glass', 1, 50, 240, 'block', 'uncommon'], // Connecting Tinted Glass
    ['connectedglass:tinted_borderless_glass_black', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Black Stained Glass
    ['connectedglass:tinted_borderless_glass_blue', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Blue Stained Glass
    ['connectedglass:tinted_borderless_glass_brown', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Brown Stained Glass
    ['connectedglass:tinted_borderless_glass_cyan', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Cyan Stained Glass
    ['connectedglass:tinted_borderless_glass_gray', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Gray Stained Glass
    ['connectedglass:tinted_borderless_glass_green', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Green Stained Glass
    ['connectedglass:tinted_borderless_glass_light_blue', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Light Blue Stained Glass
    ['connectedglass:tinted_borderless_glass_light_gray', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Light Gray Stained Glass
    ['connectedglass:tinted_borderless_glass_lime', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Lime Stained Glass
    ['connectedglass:tinted_borderless_glass_magenta', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Magenta Stained Glass
    ['connectedglass:tinted_borderless_glass_orange', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Orange Stained Glass
    ['connectedglass:tinted_borderless_glass_pink', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Pink Stained Glass
    ['connectedglass:tinted_borderless_glass_purple', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Purple Stained Glass
    ['connectedglass:tinted_borderless_glass_red', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Red Stained Glass
    ['connectedglass:tinted_borderless_glass_white', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted White Stained Glass
    ['connectedglass:tinted_borderless_glass_yellow', 1, 50, 120, 'block', 'uncommon'], // Connecting Tinted Yellow Stained Glass
    ['connectedglass:borderless_glass_black_pane', 1, 0, 3, 'block', 'common'], // Connecting Black Stained Glass Pane
    ['connectedglass:borderless_glass_blue_pane', 1, 0, 3, 'block', 'common'], // Connecting Blue Stained Glass Pane
    ['connectedglass:borderless_glass_brown_pane', 1, 0, 3, 'block', 'common'], // Connecting Brown Stained Glass Pane
    ['connectedglass:borderless_glass_cyan_pane', 1, 0, 3, 'block', 'common'], // Connecting Cyan Stained Glass Pane
    ['connectedglass:borderless_glass_gray_pane', 1, 0, 3, 'block', 'common'], // Connecting Gray Stained Glass Pane
    ['connectedglass:borderless_glass_green_pane', 1, 0, 3, 'block', 'common'], // Connecting Green Stained Glass Pane
    ['connectedglass:borderless_glass_light_blue_pane', 1, 0, 3, 'block', 'common'], // Connecting Light Blue Stained Glass Pane
    ['connectedglass:borderless_glass_light_gray_pane', 1, 0, 3, 'block', 'common'], // Connecting Light Gray Stained Glass Pane
    ['connectedglass:borderless_glass_lime_pane', 1, 0, 3, 'block', 'common'], // Connecting Lime Stained Glass Pane
    ['connectedglass:borderless_glass_magenta_pane', 1, 0, 3, 'block', 'common'], // Connecting Magenta Stained Glass Pane
    ['connectedglass:borderless_glass_orange_pane', 1, 0, 3, 'block', 'common'], // Connecting Orange Stained Glass Pane
    ['connectedglass:borderless_glass_pane', 1, 0, 3, 'block', 'common'], // Connecting Glass Pane
    ['connectedglass:borderless_glass_pink_pane', 1, 0, 3, 'block', 'common'], // Connecting Pink Stained Glass Pane
    ['connectedglass:borderless_glass_purple_pane', 1, 0, 3, 'block', 'common'], // Connecting Purple Stained Glass Pane
    ['connectedglass:borderless_glass_red_pane', 1, 0, 3, 'block', 'common'], // Connecting Red Stained Glass Pane
    ['connectedglass:borderless_glass_white_pane', 1, 0, 3, 'block', 'common'], // Connecting White Stained Glass Pane
    ['connectedglass:borderless_glass_yellow_pane', 1, 0, 3, 'block', 'common'], // Connecting Yellow Stained Glass Pane
    ['connectedglass:clear_glass_black_pane', 1, 0, 3, 'block', 'common'], // Clear Black Stained Glass Pane
    ['connectedglass:clear_glass_blue_pane', 1, 0, 3, 'block', 'common'], // Clear Blue Stained Glass Pane
    ['connectedglass:clear_glass_brown_pane', 1, 0, 3, 'block', 'common'], // Clear Brown Stained Glass Pane
    ['connectedglass:clear_glass_cyan_pane', 1, 0, 3, 'block', 'common'], // Clear Cyan Stained Glass Pane
    ['connectedglass:clear_glass_gray_pane', 1, 0, 3, 'block', 'common'], // Clear Gray Stained Glass Pane
    ['connectedglass:clear_glass_green_pane', 1, 0, 3, 'block', 'common'], // Clear Green Stained Glass Pane
    ['connectedglass:clear_glass_light_blue_pane', 1, 0, 3, 'block', 'common'], // Clear Light Blue Stained Glass Pane
    ['connectedglass:clear_glass_light_gray_pane', 1, 0, 3, 'block', 'common'], // Clear Light Gray Stained Glass Pane
    ['connectedglass:clear_glass_lime_pane', 1, 0, 3, 'block', 'common'], // Clear Lime Stained Glass Pane
    ['connectedglass:clear_glass_magenta_pane', 1, 0, 3, 'block', 'common'], // Clear Magenta Stained Glass Pane
    ['connectedglass:clear_glass_orange_pane', 1, 0, 3, 'block', 'common'], // Clear Orange Stained Glass Pane
    ['connectedglass:clear_glass_pane', 1, 0, 3, 'block', 'common'], // Clear Glass Pane
    ['connectedglass:clear_glass_pink_pane', 1, 0, 3, 'block', 'common'], // Clear Pink Stained Glass Pane
    ['connectedglass:clear_glass_purple_pane', 1, 0, 3, 'block', 'common'], // Clear Purple Stained Glass Pane
    ['connectedglass:clear_glass_red_pane', 1, 0, 3, 'block', 'common'], // Clear Red Stained Glass Pane
    ['connectedglass:clear_glass_white_pane', 1, 0, 3, 'block', 'common'], // Clear White Stained Glass Pane
    ['connectedglass:clear_glass_yellow_pane', 1, 0, 3, 'block', 'common'], // Clear Yellow Stained Glass Pane
    ['connectedglass:scratched_glass_black_pane', 1, 0, 3, 'block', 'common'], // Scratched Black Stained Glass Pane
    ['connectedglass:scratched_glass_blue_pane', 1, 0, 3, 'block', 'common'], // Scratched Blue Stained Glass Pane
    ['connectedglass:scratched_glass_brown_pane', 1, 0, 3, 'block', 'common'], // Scratched Brown Stained Glass Pane
    ['connectedglass:scratched_glass_cyan_pane', 1, 0, 3, 'block', 'common'], // Scratched Cyan Stained Glass Pane
    ['connectedglass:scratched_glass_gray_pane', 1, 0, 3, 'block', 'common'], // Scratched Gray Stained Glass Pane
    ['connectedglass:scratched_glass_green_pane', 1, 0, 3, 'block', 'common'], // Scratched Green Stained Glass Pane
    ['connectedglass:scratched_glass_light_blue_pane', 1, 0, 3, 'block', 'common'], // Scratched Light Blue Stained Glass Pane
    ['connectedglass:scratched_glass_light_gray_pane', 1, 0, 3, 'block', 'common'], // Scratched Light Gray Stained Glass Pane
    ['connectedglass:scratched_glass_lime_pane', 1, 0, 3, 'block', 'common'], // Scratched Lime Stained Glass Pane
    ['connectedglass:scratched_glass_magenta_pane', 1, 0, 3, 'block', 'common'], // Scratched Magenta Stained Glass Pane
    ['connectedglass:scratched_glass_orange_pane', 1, 0, 3, 'block', 'common'], // Scratched Orange Stained Glass Pane
    ['connectedglass:scratched_glass_pane', 1, 0, 3, 'block', 'common'], // Scratched Glass Pane
    ['connectedglass:scratched_glass_pink_pane', 1, 0, 3, 'block', 'common'], // Scratched Pink Stained Glass Pane
    ['connectedglass:scratched_glass_purple_pane', 1, 0, 3, 'block', 'common'], // Scratched Purple Stained Glass Pane
    ['connectedglass:scratched_glass_red_pane', 1, 0, 3, 'block', 'common'], // Scratched Red Stained Glass Pane
    ['connectedglass:scratched_glass_white_pane', 1, 0, 3, 'block', 'common'], // Scratched White Stained Glass Pane
    ['connectedglass:scratched_glass_yellow_pane', 1, 0, 3, 'block', 'common'], // Scratched Yellow Stained Glass Pane
  ]


  // v29 — v28 카탈로그 기본값 스냅샷 [매입가(sell), 구매가(buy)] (569종 전부)
  //   v29 이관에서 '저장된 값이 이 스냅샷 그대로 = 관리자가 손대지 않은 품목'일 때만 새 v29 가격으로 올린다.
  //   관리자가 상점 화면에서 직접 고친 가격은 이 스냅샷과 다르므로 그대로 보존된다.
  var V28_PRICE_SNAPSHOT = {
    'minecraft:wheat': [20, 0], 'minecraft:wheat_seeds': [10, 20], 'minecraft:potato': [20, 0], 'minecraft:carrot': [20, 0],
    'minecraft:beetroot': [20, 0], 'minecraft:sugar_cane': [20, 0], 'minecraft:pumpkin': [80, 0], 'minecraft:melon_slice': [20, 0],
    'minecraft:apple': [50, 0], 'minecraft:sweet_berries': [20, 0], 'minecraft:cocoa_beans': [40, 0], 'minecraft:egg': [30, 0],
    'minecraft:milk_bucket': [100, 0], 'minecraft:honey_bottle': [80, 0], 'minecraft:kelp': [10, 0], 'minecraft:dried_kelp': [30, 0],
    'minecraft:brown_mushroom': [40, 0], 'minecraft:red_mushroom': [40, 0], 'minecraft:glow_berries': [60, 0], 'minecraft:nether_wart': [60, 0],
    'minecraft:tropical_fish': [80, 0], 'minecraft:pufferfish': [100, 0], 'minecraft:leather': [80, 240], 'minecraft:rabbit_hide': [60, 150],
    'minecraft:string': [30, 100], 'minecraft:feather': [20, 60], 'minecraft:white_wool': [60, 150], 'minecraft:ink_sac': [40, 100],
    'minecraft:bone': [40, 100], 'minecraft:gunpowder': [80, 200], 'minecraft:slime_ball': [80, 200], 'minecraft:blaze_rod': [400, 2400],
    'minecraft:ender_pearl': [400, 0], 'minecraft:magma_cream': [600, 1500], 'minecraft:ghast_tear': [1200, 3000], 'minecraft:prismarine_shard': [120, 300],
    'minecraft:prismarine_crystals': [140, 350], 'minecraft:nautilus_shell': [600, 1500], 'minecraft:turtle_scute': [400, 1600], 'minecraft:phantom_membrane': [500, 1200],
    'minecraft:coal': [80, 0], 'minecraft:charcoal': [60, 0], 'minecraft:raw_iron': [120, 0], 'minecraft:raw_gold': [150, 0],
    'minecraft:raw_copper': [80, 0], 'minecraft:lapis_lazuli': [80, 0], 'minecraft:redstone': [50, 0], 'minecraft:quartz': [80, 0],
    'minecraft:amethyst_shard': [120, 0], 'minecraft:flint': [0, 20], 'minecraft:clay_ball': [30, 0], 'minecraft:emerald': [2000, 0],
    'minecraft:diamond': [1200, 0], 'minecraft:iron_ingot': [200, 0], 'minecraft:gold_ingot': [250, 0], 'minecraft:copper_ingot': [100, 0],
    'minecraft:gold_nugget': [30, 0], 'minecraft:netherite_scrap': [2000, 0], 'minecraft:netherite_ingot': [8000, 0], 'minecraft:oak_log': [30, 200],
    'minecraft:spruce_log': [30, 200], 'minecraft:birch_log': [30, 200], 'minecraft:jungle_log': [40, 200], 'minecraft:acacia_log': [40, 200],
    'minecraft:dark_oak_log': [50, 300], 'minecraft:cherry_log': [50, 300], 'minecraft:mangrove_log': [50, 300], 'minecraft:bread': [300, 600],
    'minecraft:cookie': [80, 200], 'minecraft:pumpkin_pie': [1000, 2200], 'minecraft:cake': [2600, 6000], 'minecraft:mushroom_stew': [700, 1600],
    'minecraft:beetroot_soup': [1000, 2200], 'minecraft:rabbit_stew': [1400, 3000], 'minecraft:baked_potato': [150, 350], 'minecraft:golden_apple': [12000, 28000],
    'minecraft:golden_carrot': [900, 2000], 'minecraft:honey_block': [2000, 4500], 'minecraft:dried_kelp_block': [1000, 2200], 'minecraft:oak_planks': [20, 50],
    'minecraft:spruce_planks': [20, 50], 'minecraft:birch_planks': [20, 50], 'minecraft:jungle_planks': [20, 50], 'minecraft:acacia_planks': [20, 50],
    'minecraft:dark_oak_planks': [30, 70], 'minecraft:cherry_planks': [30, 70], 'minecraft:mangrove_planks': [30, 70], 'minecraft:cobblestone': [10, 70],
    'minecraft:stone': [20, 70], 'minecraft:smooth_stone': [20, 50], 'minecraft:stone_bricks': [30, 70], 'minecraft:mossy_stone_bricks': [40, 100],
    'minecraft:cracked_stone_bricks': [40, 100], 'minecraft:chiseled_stone_bricks': [40, 100], 'minecraft:andesite': [20, 60], 'minecraft:diorite': [20, 60],
    'minecraft:granite': [20, 80], 'minecraft:polished_andesite': [30, 70], 'minecraft:polished_diorite': [30, 70], 'minecraft:polished_granite': [30, 70],
    'minecraft:tuff': [20, 70], 'minecraft:polished_tuff': [30, 70], 'minecraft:tuff_bricks': [40, 100], 'minecraft:chiseled_tuff': [40, 100],
    'minecraft:calcite': [30, 80], 'minecraft:dripstone_block': [40, 100], 'minecraft:deepslate': [20, 60], 'minecraft:cobbled_deepslate': [20, 70],
    'minecraft:polished_deepslate': [30, 70], 'minecraft:deepslate_bricks': [40, 100], 'minecraft:deepslate_tiles': [40, 100], 'minecraft:blackstone': [30, 80],
    'minecraft:polished_blackstone': [40, 90], 'minecraft:polished_blackstone_bricks': [40, 100], 'minecraft:chiseled_polished_blackstone': [40, 100], 'minecraft:basalt': [30, 80],
    'minecraft:sandstone': [20, 80], 'minecraft:cut_sandstone': [30, 80], 'minecraft:smooth_sandstone': [30, 80], 'minecraft:red_sandstone': [20, 80],
    'minecraft:sand': [20, 80], 'minecraft:red_sand': [20, 80], 'minecraft:gravel': [20, 70], 'minecraft:dirt': [10, 30],
    'minecraft:obsidian': [250, 600], 'minecraft:crying_obsidian': [400, 1000], 'minecraft:netherrack': [10, 30], 'minecraft:nether_bricks': [60, 150],
    'minecraft:end_stone': [30, 80], 'minecraft:purpur_block': [120, 300], 'minecraft:magma_block': [150, 1600], 'minecraft:soul_sand': [50, 120],
    'minecraft:bricks': [50, 120], 'minecraft:glass': [30, 80], 'minecraft:glass_pane': [0, 5], 'minecraft:tinted_glass': [120, 300],
    'minecraft:white_stained_glass': [40, 100], 'minecraft:black_stained_glass': [40, 100], 'minecraft:gray_stained_glass': [40, 100], 'minecraft:red_stained_glass': [40, 100],
    'minecraft:blue_stained_glass': [40, 100], 'minecraft:lime_stained_glass': [40, 100], 'minecraft:cyan_stained_glass': [40, 100], 'minecraft:yellow_stained_glass': [40, 100],
    'minecraft:purple_stained_glass': [40, 100], 'minecraft:terracotta': [30, 80], 'minecraft:white_terracotta': [40, 100], 'minecraft:black_terracotta': [40, 100],
    'minecraft:gray_terracotta': [40, 100], 'minecraft:red_terracotta': [40, 100], 'minecraft:blue_terracotta': [40, 100], 'minecraft:white_concrete_powder': [40, 100],
    'minecraft:black_concrete_powder': [40, 100], 'minecraft:gray_concrete_powder': [40, 100], 'minecraft:red_concrete_powder': [40, 100], 'minecraft:blue_concrete_powder': [40, 100],
    'minecraft:lime_concrete_powder': [40, 100], 'minecraft:cyan_concrete_powder': [40, 100], 'minecraft:white_concrete': [50, 120], 'minecraft:black_concrete': [50, 120],
    'minecraft:gray_concrete': [50, 120], 'minecraft:red_concrete': [50, 120], 'minecraft:blue_concrete': [50, 120], 'minecraft:lime_concrete': [50, 120],
    'minecraft:cyan_concrete': [50, 120], 'minecraft:quartz_block': [400, 1000], 'minecraft:smooth_quartz': [450, 1100], 'minecraft:chiseled_quartz_block': [450, 1100],
    'minecraft:prismarine': [150, 350], 'minecraft:prismarine_bricks': [200, 450], 'minecraft:dark_prismarine': [200, 450], 'minecraft:sea_lantern': [350, 800],
    'minecraft:torch': [20, 50], 'minecraft:soul_torch': [30, 70], 'minecraft:lantern': [120, 300], 'minecraft:soul_lantern': [160, 380],
    'minecraft:campfire': [150, 350], 'minecraft:soul_campfire': [200, 450], 'minecraft:jack_o_lantern': [120, 300], 'minecraft:redstone_lamp': [400, 900],
    'minecraft:sea_pickle': [80, 200], 'minecraft:end_rod': [300, 700], 'minecraft:glowstone': [200, 500], 'minecraft:shroomlight': [200, 500],
    'minecraft:ochre_froglight': [450, 1100], 'minecraft:verdant_froglight': [450, 1100], 'minecraft:pearlescent_froglight': [450, 1100], 'minecraft:iron_bars': [60, 150],
    'minecraft:chain': [60, 150], 'minecraft:iron_block': [1800, 0], 'minecraft:gold_block': [2250, 0], 'minecraft:copper_block': [900, 0],
    'minecraft:lapis_block': [720, 0], 'minecraft:coal_block': [800, 0], 'minecraft:redstone_block': [450, 0], 'minecraft:emerald_block': [18000, 0],
    'minecraft:diamond_block': [10800, 0], 'minecraft:netherite_block': [72000, 0], 'minecraft:cut_copper': [120, 300], 'minecraft:exposed_cut_copper': [150, 380],
    'minecraft:weathered_cut_copper': [180, 450], 'minecraft:oxidized_cut_copper': [220, 550], 'minecraft:leather_helmet': [700, 7500], 'minecraft:leather_chestplate': [1100, 12000],
    'minecraft:leather_leggings': [950, 10000], 'minecraft:leather_boots': [550, 7500], 'minecraft:chainmail_helmet': [1800, 9000], 'minecraft:chainmail_chestplate': [3800, 15000],
    'minecraft:chainmail_leggings': [3400, 12500], 'minecraft:chainmail_boots': [1900, 9000], 'minecraft:iron_helmet': [2300, 12000], 'minecraft:iron_chestplate': [3800, 22000],
    'minecraft:iron_leggings': [3400, 18000], 'minecraft:iron_boots': [1900, 12000], 'minecraft:golden_helmet': [1100, 13000], 'minecraft:golden_chestplate': [1800, 24000],
    'minecraft:golden_leggings': [1600, 20000], 'minecraft:golden_boots': [1100, 13000], 'minecraft:diamond_helmet': [7000, 45000], 'minecraft:diamond_chestplate': [11000, 72000],
    'minecraft:diamond_leggings': [10000, 62000], 'minecraft:diamond_boots': [6000, 45000], 'minecraft:netherite_helmet': [35000, 250000], 'minecraft:netherite_chestplate': [55000, 450000],
    'minecraft:netherite_leggings': [50000, 400000], 'minecraft:netherite_boots': [30000, 320000], 'minecraft:shield': [700, 3800], 'minecraft:turtle_helmet': [4000, 12500],
    'minecraft:elytra': [1500000, 3000000], 'minecraft:iron_pickaxe': [1200, 7500], 'minecraft:iron_axe': [1200, 7500], 'minecraft:iron_shovel': [450, 7500],
    'minecraft:iron_hoe': [900, 7500], 'minecraft:iron_sword': [900, 8000], 'minecraft:diamond_pickaxe': [7000, 14000], 'minecraft:diamond_sword': [5000, 12500],
    'kubejs:enhance_stone': [0, 2500], 'kubejs:magic_crystal': [0, 7500], 'kubejs:luck_gem': [0, 20000], 'kubejs:down_protect': [0, 30000],
    'kubejs:protect_stone': [0, 50000], 'kubejs:potion_hp_minor': [80, 240], 'kubejs:potion_hp_mid': [220, 640], 'kubejs:potion_hp_major': [560, 1600],
    'kubejs:potion_mp_minor': [80, 240], 'kubejs:potion_mp_mid': [220, 640], 'kubejs:potion_mp_major': [560, 1600], 'kubejs:potion_tonic_power': [400, 1300],
    'kubejs:potion_tonic_guard': [400, 1300], 'kubejs:job_reset_ticket': [0, 120000], 'kubejs:stat_reset_ticket': [0, 50000], 'kubejs:skill_reset_ticket': [0, 50000],
    'kubejs:adv_change_ticket': [0, 80000], 'create_winery:champaign': [1600, 0], 'create_winery:bordeaux': [1300, 0], 'create_winery:zinfandel': [1100, 0],
    'create_winery:cabernet_sauvignon': [1050, 0], 'create_winery:merlot': [1000, 0], 'create_winery:pinot_noir': [950, 0], 'create_winery:rose': [950, 0],
    'create_winery:chardonnay': [900, 0], 'create_winery:riesling': [850, 0], 'create_winery:cider': [500, 0], 'create_winery:grape_juice': [200, 0],
    'create_winery:apple_must': [160, 0], 'create_winery:apple_juice': [140, 0], 'create_winery:red_grapes': [80, 0], 'create_winery:white_grapes': [80, 0],
    'create_winery:red_grape_pomace': [30, 0], 'create_winery:white_grape_pomace': [30, 0], 'createfood:cheesecake': [1200, 0], 'createfood:meat_pie': [1100, 0],
    'createfood:berry_pie': [1000, 0], 'createfood:smores_pie': [1000, 0], 'createfood:cheeseburger': [900, 0], 'createfood:chicken_burger': [850, 0],
    'createfood:hamburger': [850, 0], 'createfood:mutton_stew_bowl': [700, 0], 'createfood:pork_stew_bowl': [700, 0], 'createfood:shakshuka_bowl': [700, 0],
    'createfood:vegetable_burger': [700, 0], 'createfood:fish_chowder_bowl': [650, 0], 'createfood:hot_dog': [650, 0], 'createfood:macaroni_bowl': [600, 0],
    'createfood:panna_cotta_bowl': [600, 0], 'createfood:pasta_plate': [600, 0], 'createfood:scotch_egg': [600, 0], 'createfood:kelp_soup_bowl': [550, 0],
    'createfood:nacho_bowl': [550, 0], 'createfood:rice_pudding_bowl': [550, 0], 'createfood:sausages': [550, 0], 'createfood:pemmican': [500, 0],
    'createfood:cannoli': [450, 0], 'createfood:cream_cheese': [450, 0], 'createfood:fishcake': [450, 0], 'createfood:milkshake_bottle': [450, 0],
    'createfood:mozzarella_sticks': [450, 0], 'createfood:protein_bar': [450, 0], 'createfood:sausage_patty': [450, 0], 'createfood:breakfast_bar': [400, 0],
    'createfood:cooked_beef_cuts': [400, 0], 'createfood:fish_sticks': [400, 0], 'createfood:rabbit_jerky': [400, 0], 'createfood:yogurt_bowl': [400, 0],
    'createfood:beef_meatball': [350, 0], 'createfood:custard_bottle': [350, 0], 'createfood:donut_sugar': [350, 0], 'createfood:ricotta': [350, 0],
    'createfood:tortilla_chip_bowl': [350, 0], 'createfood:trail_mix': [350, 0], 'createfood:hash_browns': [320, 0], 'createfood:butterscotch': [300, 0],
    'createfood:caramel': [300, 0], 'createfood:cheese_pizza_slice': [300, 0], 'createfood:fruit_leather': [300, 0], 'createfood:gravy_bottle': [300, 0],
    'createfood:scone': [300, 0], 'createfood:sour_cream_bottle': [300, 0], 'createfood:tater_tots': [300, 0], 'createfood:toffee': [300, 0],
    'createfood:yogurt_bottle': [300, 0], 'createfood:cheesecake_slice': [280, 0], 'createfood:potato_chips': [280, 0], 'createfood:meat_pie_slice': [260, 0],
    'createfood:french_toast_slice': [250, 0], 'createfood:fried_egg_plate': [250, 0], 'createfood:pretzel_stick': [250, 0], 'createfood:taco_sauce_bottle': [250, 0],
    'createfood:berry_pie_slice': [240, 0], 'createfood:heavy_cream_bottle': [240, 0], 'createfood:smores_pie_slice': [240, 0], 'createfood:biscuit': [220, 0],
    'createfood:butter': [220, 0], 'createfood:macaroni': [220, 0], 'createfood:marshmallow': [220, 0], 'createfood:pasta': [220, 0],
    'createfood:pita_chips': [220, 0], 'createfood:pumpernickel_bread': [220, 0], 'createfood:apple_juice_bottle': [200, 0], 'createfood:boiled_egg': [180, 0],
    'createfood:pita_bread': [180, 0], 'createfood:shortbread_cookie': [180, 0], 'createfood:graham_cracker': [140, 0], 'createfood:bun': [120, 0],
    'createfood:cheese_slice': [120, 0], 'createfood:toast_slice': [120, 0], 'createfood:bread_slice': [80, 0], 'farmersdelight:honey_glazed_ham': [1700, 0],
    'farmersdelight:smoked_ham': [1500, 0], 'farmersdelight:roast_chicken': [1400, 0], 'farmersdelight:shepherds_pie': [1400, 0], 'farmersdelight:sweet_berry_cheesecake': [1150, 0],
    'farmersdelight:ham': [1100, 0], 'farmersdelight:apple_pie': [1000, 0], 'farmersdelight:chocolate_pie': [1000, 0], 'farmersdelight:steak_and_potatoes': [900, 0],
    'farmersdelight:stuffed_pumpkin': [900, 0], 'farmersdelight:pasta_with_meatballs': [850, 0], 'farmersdelight:pasta_with_mutton_chop': [850, 0], 'farmersdelight:ratatouille': [800, 0],
    'farmersdelight:beef_stew': [750, 0], 'farmersdelight:dumplings': [750, 0], 'farmersdelight:squid_ink_pasta': [750, 0], 'farmersdelight:cabbage_rolls': [700, 0],
    'farmersdelight:fried_rice': [700, 0], 'farmersdelight:hamburger': [700, 0], 'farmersdelight:vegetable_noodles': [700, 0], 'farmersdelight:baked_cod_stew': [650, 0],
    'farmersdelight:fish_stew': [650, 0], 'farmersdelight:noodle_soup': [650, 0], 'farmersdelight:chicken_soup': [600, 0], 'farmersdelight:gleaming_salad': [600, 0],
    'farmersdelight:stuffed_potato': [600, 0], 'farmersdelight:fruit_salad': [550, 0], 'farmersdelight:mushroom_rice': [550, 0], 'farmersdelight:mutton_wrap': [550, 0],
    'farmersdelight:pumpkin_soup': [550, 0], 'farmersdelight:vegetable_soup': [550, 0], 'farmersdelight:bacon_and_eggs': [500, 0], 'farmersdelight:barbecue_stick': [500, 0],
    'farmersdelight:glow_berry_custard': [500, 0], 'farmersdelight:nether_salad': [500, 0], 'farmersdelight:onion_soup': [500, 0], 'farmersdelight:bone_broth': [450, 0],
    'farmersdelight:cod_roll': [450, 0], 'farmersdelight:salmon_roll': [450, 0], 'farmersdelight:chicken_sandwich': [440, 0], 'farmersdelight:kelp_roll': [420, 0],
    'farmersdelight:bacon_sandwich': [400, 0], 'farmersdelight:mixed_salad': [400, 0], 'farmersdelight:roasted_mutton_chops': [400, 0], 'farmersdelight:egg_sandwich': [340, 0],
    'farmersdelight:apple_cider': [300, 0], 'farmersdelight:sweet_berry_cheesecake_slice': [280, 0], 'farmersdelight:hot_cocoa': [260, 0], 'farmersdelight:apple_pie_slice': [240, 0],
    'farmersdelight:chocolate_pie_slice': [240, 0], 'farmersdelight:pumpkin_pie_slice': [240, 0], 'farmersdelight:cake_slice': [220, 0], 'farmersdelight:melon_juice': [180, 0],
    'farmersdelight:tomato_sauce': [180, 0], 'farmersdelight:beef_patty': [160, 0], 'farmersdelight:cooked_bacon': [160, 0], 'farmersdelight:cooked_mutton_chops': [160, 0],
    'farmersdelight:cooked_salmon_slice': [160, 0], 'farmersdelight:cooked_chicken_cuts': [140, 0], 'farmersdelight:cooked_cod_slice': [140, 0], 'farmersdelight:honey_cookie': [140, 0],
    'farmersdelight:melon_popsicle': [140, 0], 'farmersdelight:raw_pasta': [140, 0], 'farmersdelight:sweet_berry_cookie': [140, 0], 'farmersdelight:milk_bottle': [120, 0],
    'farmersdelight:cooked_rice': [100, 0], 'farmersdelight:fried_egg': [100, 0], 'farmersdelight:kelp_roll_slice': [100, 0], 'farmersdelight:pie_crust': [80, 0],
    'farmersdelight:wheat_dough': [60, 0], 'farmersdelight:cabbage': [50, 0], 'farmersdelight:tomato': [50, 0], 'farmersdelight:onion': [40, 0],
    'farmersdelight:rice': [40, 0], 'farmersdelight:cabbage_leaf': [20, 0], 'farmersdelight:pumpkin_slice': [20, 0], 'farmersdelight:cabbage_seeds': [10, 20],
    'farmersdelight:tomato_seeds': [10, 20], 'ratatouille:sausage': [650, 0], 'ratatouille:raw_sausage': [450, 0], 'ratatouille:cocoa_butter': [120, 0],
    'ratatouille:cocoa_powder': [100, 0], 'ratatouille:salt': [0, 40], 'ratatouille:wheat_kernels': [30, 0], 'ratatouille_fried_delights:burger': [950, 0],
    'ratatouille_fried_delights:chocolate_sundae': [700, 0], 'ratatouille_fried_delights:hot_dog': [650, 0], 'ratatouille_fried_delights:boba_cup': [600, 0], 'ratatouille_fried_delights:ice_cream': [600, 0],
    'ratatouille_fried_delights:chocolate_donut': [550, 0], 'ratatouille_fried_delights:creamy_donut': [550, 0], 'ratatouille_fried_delights:fried_apple_pie': [550, 0], 'ratatouille_fried_delights:vanilla_cone': [550, 0],
    'ratatouille_fried_delights:fried_donut': [500, 0], 'ratatouille_fried_delights:cheese': [450, 0], 'ratatouille_fried_delights:cola': [450, 0], 'ratatouille_fried_delights:pancake': [450, 0],
    'ratatouille_fried_delights:chicken_nuggets': [420, 0], 'ratatouille_fried_delights:onion_rings': [360, 0], 'ratatouille_fried_delights:french_fries': [350, 0], 'ratatouille_fried_delights:butter': [220, 0],
    'ratatouille_fried_delights:cheese_slice': [120, 0], 'ratatouille_fried_delights:breadcrumb': [60, 0], 'connectedglass:borderless_glass': [40, 100], 'connectedglass:borderless_glass_black': [40, 100],
    'connectedglass:borderless_glass_blue': [40, 100], 'connectedglass:borderless_glass_brown': [40, 100], 'connectedglass:borderless_glass_cyan': [40, 100], 'connectedglass:borderless_glass_gray': [40, 100],
    'connectedglass:borderless_glass_green': [40, 100], 'connectedglass:borderless_glass_light_blue': [40, 100], 'connectedglass:borderless_glass_light_gray': [40, 100], 'connectedglass:borderless_glass_lime': [40, 100],
    'connectedglass:borderless_glass_magenta': [40, 100], 'connectedglass:borderless_glass_orange': [40, 100], 'connectedglass:borderless_glass_pink': [40, 100], 'connectedglass:borderless_glass_purple': [40, 100],
    'connectedglass:borderless_glass_red': [40, 100], 'connectedglass:borderless_glass_white': [40, 100], 'connectedglass:borderless_glass_yellow': [40, 100], 'connectedglass:clear_glass': [40, 100],
    'connectedglass:clear_glass_black': [40, 100], 'connectedglass:clear_glass_blue': [40, 100], 'connectedglass:clear_glass_brown': [40, 100], 'connectedglass:clear_glass_cyan': [40, 100],
    'connectedglass:clear_glass_gray': [40, 100], 'connectedglass:clear_glass_green': [40, 100], 'connectedglass:clear_glass_light_blue': [40, 100], 'connectedglass:clear_glass_light_gray': [40, 100],
    'connectedglass:clear_glass_lime': [40, 100], 'connectedglass:clear_glass_magenta': [40, 100], 'connectedglass:clear_glass_orange': [40, 100], 'connectedglass:clear_glass_pink': [40, 100],
    'connectedglass:clear_glass_purple': [40, 100], 'connectedglass:clear_glass_red': [40, 100], 'connectedglass:clear_glass_white': [40, 100], 'connectedglass:clear_glass_yellow': [40, 100],
    'connectedglass:scratched_glass': [40, 100], 'connectedglass:scratched_glass_black': [40, 100], 'connectedglass:scratched_glass_blue': [40, 100], 'connectedglass:scratched_glass_brown': [40, 100],
    'connectedglass:scratched_glass_cyan': [40, 100], 'connectedglass:scratched_glass_gray': [40, 100], 'connectedglass:scratched_glass_green': [40, 100], 'connectedglass:scratched_glass_light_blue': [40, 100],
    'connectedglass:scratched_glass_light_gray': [40, 100], 'connectedglass:scratched_glass_lime': [40, 100], 'connectedglass:scratched_glass_magenta': [40, 100], 'connectedglass:scratched_glass_orange': [40, 100],
    'connectedglass:scratched_glass_pink': [40, 100], 'connectedglass:scratched_glass_purple': [40, 100], 'connectedglass:scratched_glass_red': [40, 100], 'connectedglass:scratched_glass_white': [40, 100],
    'connectedglass:scratched_glass_yellow': [40, 100], 'connectedglass:tinted_borderless_glass': [50, 240], 'connectedglass:tinted_borderless_glass_black': [50, 120], 'connectedglass:tinted_borderless_glass_blue': [50, 120],
    'connectedglass:tinted_borderless_glass_brown': [50, 120], 'connectedglass:tinted_borderless_glass_cyan': [50, 120], 'connectedglass:tinted_borderless_glass_gray': [50, 120], 'connectedglass:tinted_borderless_glass_green': [50, 120],
    'connectedglass:tinted_borderless_glass_light_blue': [50, 120], 'connectedglass:tinted_borderless_glass_light_gray': [50, 120], 'connectedglass:tinted_borderless_glass_lime': [50, 120], 'connectedglass:tinted_borderless_glass_magenta': [50, 120],
    'connectedglass:tinted_borderless_glass_orange': [50, 120], 'connectedglass:tinted_borderless_glass_pink': [50, 120], 'connectedglass:tinted_borderless_glass_purple': [50, 120], 'connectedglass:tinted_borderless_glass_red': [50, 120],
    'connectedglass:tinted_borderless_glass_white': [50, 120], 'connectedglass:tinted_borderless_glass_yellow': [50, 120], 'connectedglass:borderless_glass_black_pane': [0, 3], 'connectedglass:borderless_glass_blue_pane': [0, 3],
    'connectedglass:borderless_glass_brown_pane': [0, 3], 'connectedglass:borderless_glass_cyan_pane': [0, 3], 'connectedglass:borderless_glass_gray_pane': [0, 3], 'connectedglass:borderless_glass_green_pane': [0, 3],
    'connectedglass:borderless_glass_light_blue_pane': [0, 3], 'connectedglass:borderless_glass_light_gray_pane': [0, 3], 'connectedglass:borderless_glass_lime_pane': [0, 3], 'connectedglass:borderless_glass_magenta_pane': [0, 3],
    'connectedglass:borderless_glass_orange_pane': [0, 3], 'connectedglass:borderless_glass_pane': [0, 3], 'connectedglass:borderless_glass_pink_pane': [0, 3], 'connectedglass:borderless_glass_purple_pane': [0, 3],
    'connectedglass:borderless_glass_red_pane': [0, 3], 'connectedglass:borderless_glass_white_pane': [0, 3], 'connectedglass:borderless_glass_yellow_pane': [0, 3], 'connectedglass:clear_glass_black_pane': [0, 3],
    'connectedglass:clear_glass_blue_pane': [0, 3], 'connectedglass:clear_glass_brown_pane': [0, 3], 'connectedglass:clear_glass_cyan_pane': [0, 3], 'connectedglass:clear_glass_gray_pane': [0, 3],
    'connectedglass:clear_glass_green_pane': [0, 3], 'connectedglass:clear_glass_light_blue_pane': [0, 3], 'connectedglass:clear_glass_light_gray_pane': [0, 3], 'connectedglass:clear_glass_lime_pane': [0, 3],
    'connectedglass:clear_glass_magenta_pane': [0, 3], 'connectedglass:clear_glass_orange_pane': [0, 3], 'connectedglass:clear_glass_pane': [0, 3], 'connectedglass:clear_glass_pink_pane': [0, 3],
    'connectedglass:clear_glass_purple_pane': [0, 3], 'connectedglass:clear_glass_red_pane': [0, 3], 'connectedglass:clear_glass_white_pane': [0, 3], 'connectedglass:clear_glass_yellow_pane': [0, 3],
    'connectedglass:scratched_glass_black_pane': [0, 3], 'connectedglass:scratched_glass_blue_pane': [0, 3], 'connectedglass:scratched_glass_brown_pane': [0, 3], 'connectedglass:scratched_glass_cyan_pane': [0, 3],
    'connectedglass:scratched_glass_gray_pane': [0, 3], 'connectedglass:scratched_glass_green_pane': [0, 3], 'connectedglass:scratched_glass_light_blue_pane': [0, 3], 'connectedglass:scratched_glass_light_gray_pane': [0, 3],
    'connectedglass:scratched_glass_lime_pane': [0, 3], 'connectedglass:scratched_glass_magenta_pane': [0, 3], 'connectedglass:scratched_glass_orange_pane': [0, 3], 'connectedglass:scratched_glass_pane': [0, 3],
    'connectedglass:scratched_glass_pink_pane': [0, 3], 'connectedglass:scratched_glass_purple_pane': [0, 3], 'connectedglass:scratched_glass_red_pane': [0, 3], 'connectedglass:scratched_glass_white_pane': [0, 3],
    'connectedglass:scratched_glass_yellow_pane': [0, 3]
  }

  // v28 — v27 카탈로그 기본값 스냅샷 [매입가(sell), 구매가(buy)] (569종 전부)
  //   v28 이관에서 '저장된 값이 이 스냅샷 그대로 = 관리자가 손대지 않은 품목'일 때만 새 v28 가격(2배)으로 올린다.
  //   관리자가 상점 화면에서 직접 고친 가격은 이 스냅샷과 다르므로 그대로 보존된다.
  var V27_PRICE_SNAPSHOT = {
    'minecraft:wheat': [10, 0], 'minecraft:wheat_seeds': [5, 10], 'minecraft:potato': [10, 0], 'minecraft:carrot': [10, 0],
    'minecraft:beetroot': [10, 0], 'minecraft:sugar_cane': [10, 0], 'minecraft:pumpkin': [40, 0], 'minecraft:melon_slice': [10, 0],
    'minecraft:apple': [25, 0], 'minecraft:sweet_berries': [10, 0], 'minecraft:cocoa_beans': [20, 0], 'minecraft:egg': [15, 0],
    'minecraft:milk_bucket': [50, 0], 'minecraft:honey_bottle': [40, 0], 'minecraft:kelp': [5, 0], 'minecraft:dried_kelp': [15, 0],
    'minecraft:brown_mushroom': [20, 0], 'minecraft:red_mushroom': [20, 0], 'minecraft:glow_berries': [30, 0], 'minecraft:nether_wart': [30, 0],
    'minecraft:tropical_fish': [40, 0], 'minecraft:pufferfish': [50, 0], 'minecraft:leather': [40, 120], 'minecraft:rabbit_hide': [30, 75],
    'minecraft:string': [15, 50], 'minecraft:feather': [10, 30], 'minecraft:white_wool': [30, 75], 'minecraft:ink_sac': [20, 50],
    'minecraft:bone': [20, 50], 'minecraft:gunpowder': [40, 100], 'minecraft:slime_ball': [40, 100], 'minecraft:blaze_rod': [200, 1200],
    'minecraft:ender_pearl': [200, 0], 'minecraft:magma_cream': [300, 750], 'minecraft:ghast_tear': [600, 1500], 'minecraft:prismarine_shard': [60, 150],
    'minecraft:prismarine_crystals': [70, 175], 'minecraft:nautilus_shell': [300, 750], 'minecraft:turtle_scute': [200, 800], 'minecraft:phantom_membrane': [250, 600],
    'minecraft:coal': [40, 0], 'minecraft:charcoal': [30, 0], 'minecraft:raw_iron': [60, 0], 'minecraft:raw_gold': [75, 0],
    'minecraft:raw_copper': [40, 0], 'minecraft:lapis_lazuli': [40, 0], 'minecraft:redstone': [25, 0], 'minecraft:quartz': [40, 0],
    'minecraft:amethyst_shard': [60, 0], 'minecraft:flint': [0, 20], 'minecraft:clay_ball': [15, 0], 'minecraft:emerald': [1000, 0],
    'minecraft:diamond': [600, 0], 'minecraft:iron_ingot': [100, 0], 'minecraft:gold_ingot': [125, 0], 'minecraft:copper_ingot': [50, 0],
    'minecraft:gold_nugget': [15, 0], 'minecraft:netherite_scrap': [1000, 0], 'minecraft:netherite_ingot': [4000, 0], 'minecraft:oak_log': [15, 100],
    'minecraft:spruce_log': [15, 100], 'minecraft:birch_log': [15, 100], 'minecraft:jungle_log': [20, 100], 'minecraft:acacia_log': [20, 100],
    'minecraft:dark_oak_log': [25, 150], 'minecraft:cherry_log': [25, 150], 'minecraft:mangrove_log': [25, 150], 'minecraft:bread': [150, 300],
    'minecraft:cookie': [40, 100], 'minecraft:pumpkin_pie': [500, 1100], 'minecraft:cake': [1300, 3000], 'minecraft:mushroom_stew': [350, 800],
    'minecraft:beetroot_soup': [500, 1100], 'minecraft:rabbit_stew': [700, 1500], 'minecraft:baked_potato': [75, 175], 'minecraft:golden_apple': [6000, 14000],
    'minecraft:golden_carrot': [450, 1000], 'minecraft:honey_block': [1000, 2250], 'minecraft:dried_kelp_block': [500, 1100], 'minecraft:oak_planks': [10, 25],
    'minecraft:spruce_planks': [10, 25], 'minecraft:birch_planks': [10, 25], 'minecraft:jungle_planks': [10, 25], 'minecraft:acacia_planks': [10, 25],
    'minecraft:dark_oak_planks': [15, 35], 'minecraft:cherry_planks': [15, 35], 'minecraft:mangrove_planks': [15, 35], 'minecraft:cobblestone': [5, 35],
    'minecraft:stone': [10, 35], 'minecraft:smooth_stone': [10, 25], 'minecraft:stone_bricks': [15, 35], 'minecraft:mossy_stone_bricks': [20, 50],
    'minecraft:cracked_stone_bricks': [20, 50], 'minecraft:chiseled_stone_bricks': [20, 50], 'minecraft:andesite': [10, 30], 'minecraft:diorite': [10, 30],
    'minecraft:granite': [10, 40], 'minecraft:polished_andesite': [15, 35], 'minecraft:polished_diorite': [15, 35], 'minecraft:polished_granite': [15, 35],
    'minecraft:tuff': [10, 35], 'minecraft:polished_tuff': [15, 35], 'minecraft:tuff_bricks': [20, 50], 'minecraft:chiseled_tuff': [20, 50],
    'minecraft:calcite': [15, 40], 'minecraft:dripstone_block': [20, 50], 'minecraft:deepslate': [10, 30], 'minecraft:cobbled_deepslate': [10, 35],
    'minecraft:polished_deepslate': [15, 35], 'minecraft:deepslate_bricks': [20, 50], 'minecraft:deepslate_tiles': [20, 50], 'minecraft:blackstone': [15, 40],
    'minecraft:polished_blackstone': [20, 45], 'minecraft:polished_blackstone_bricks': [20, 50], 'minecraft:chiseled_polished_blackstone': [20, 50], 'minecraft:basalt': [15, 40],
    'minecraft:sandstone': [10, 40], 'minecraft:cut_sandstone': [15, 40], 'minecraft:smooth_sandstone': [15, 40], 'minecraft:red_sandstone': [10, 40],
    'minecraft:sand': [10, 40], 'minecraft:red_sand': [10, 40], 'minecraft:gravel': [10, 35], 'minecraft:dirt': [5, 15],
    'minecraft:obsidian': [125, 300], 'minecraft:crying_obsidian': [200, 500], 'minecraft:netherrack': [5, 15], 'minecraft:nether_bricks': [30, 75],
    'minecraft:end_stone': [15, 40], 'minecraft:purpur_block': [60, 150], 'minecraft:magma_block': [75, 800], 'minecraft:soul_sand': [25, 60],
    'minecraft:bricks': [25, 60], 'minecraft:glass': [15, 40], 'minecraft:glass_pane': [0, 5], 'minecraft:tinted_glass': [60, 150],
    'minecraft:white_stained_glass': [20, 50], 'minecraft:black_stained_glass': [20, 50], 'minecraft:gray_stained_glass': [20, 50], 'minecraft:red_stained_glass': [20, 50],
    'minecraft:blue_stained_glass': [20, 50], 'minecraft:lime_stained_glass': [20, 50], 'minecraft:cyan_stained_glass': [20, 50], 'minecraft:yellow_stained_glass': [20, 50],
    'minecraft:purple_stained_glass': [20, 50], 'minecraft:terracotta': [15, 40], 'minecraft:white_terracotta': [20, 50], 'minecraft:black_terracotta': [20, 50],
    'minecraft:gray_terracotta': [20, 50], 'minecraft:red_terracotta': [20, 50], 'minecraft:blue_terracotta': [20, 50], 'minecraft:white_concrete_powder': [20, 50],
    'minecraft:black_concrete_powder': [20, 50], 'minecraft:gray_concrete_powder': [20, 50], 'minecraft:red_concrete_powder': [20, 50], 'minecraft:blue_concrete_powder': [20, 50],
    'minecraft:lime_concrete_powder': [20, 50], 'minecraft:cyan_concrete_powder': [20, 50], 'minecraft:white_concrete': [25, 60], 'minecraft:black_concrete': [25, 60],
    'minecraft:gray_concrete': [25, 60], 'minecraft:red_concrete': [25, 60], 'minecraft:blue_concrete': [25, 60], 'minecraft:lime_concrete': [25, 60],
    'minecraft:cyan_concrete': [25, 60], 'minecraft:quartz_block': [200, 500], 'minecraft:smooth_quartz': [225, 550], 'minecraft:chiseled_quartz_block': [225, 550],
    'minecraft:prismarine': [75, 175], 'minecraft:prismarine_bricks': [100, 225], 'minecraft:dark_prismarine': [100, 225], 'minecraft:sea_lantern': [175, 400],
    'minecraft:torch': [10, 25], 'minecraft:soul_torch': [15, 35], 'minecraft:lantern': [60, 150], 'minecraft:soul_lantern': [80, 190],
    'minecraft:campfire': [75, 175], 'minecraft:soul_campfire': [100, 225], 'minecraft:jack_o_lantern': [60, 150], 'minecraft:redstone_lamp': [200, 450],
    'minecraft:sea_pickle': [40, 100], 'minecraft:end_rod': [150, 350], 'minecraft:glowstone': [100, 250], 'minecraft:shroomlight': [100, 250],
    'minecraft:ochre_froglight': [225, 550], 'minecraft:verdant_froglight': [225, 550], 'minecraft:pearlescent_froglight': [225, 550], 'minecraft:iron_bars': [30, 75],
    'minecraft:chain': [30, 75], 'minecraft:iron_block': [900, 0], 'minecraft:gold_block': [1125, 0], 'minecraft:copper_block': [450, 0],
    'minecraft:lapis_block': [360, 0], 'minecraft:coal_block': [400, 0], 'minecraft:redstone_block': [225, 0], 'minecraft:emerald_block': [9000, 0],
    'minecraft:diamond_block': [5400, 0], 'minecraft:netherite_block': [36000, 0], 'minecraft:cut_copper': [60, 150], 'minecraft:exposed_cut_copper': [75, 190],
    'minecraft:weathered_cut_copper': [90, 225], 'minecraft:oxidized_cut_copper': [110, 275], 'minecraft:leather_helmet': [350, 7500], 'minecraft:leather_chestplate': [550, 12000],
    'minecraft:leather_leggings': [475, 10000], 'minecraft:leather_boots': [275, 7500], 'minecraft:chainmail_helmet': [900, 9000], 'minecraft:chainmail_chestplate': [1900, 15000],
    'minecraft:chainmail_leggings': [1700, 12500], 'minecraft:chainmail_boots': [950, 9000], 'minecraft:iron_helmet': [1150, 12000], 'minecraft:iron_chestplate': [1900, 22000],
    'minecraft:iron_leggings': [1700, 18000], 'minecraft:iron_boots': [950, 12000], 'minecraft:golden_helmet': [550, 13000], 'minecraft:golden_chestplate': [900, 24000],
    'minecraft:golden_leggings': [800, 20000], 'minecraft:golden_boots': [550, 13000], 'minecraft:diamond_helmet': [3500, 45000], 'minecraft:diamond_chestplate': [5500, 72000],
    'minecraft:diamond_leggings': [5000, 62000], 'minecraft:diamond_boots': [3000, 45000], 'minecraft:netherite_helmet': [17500, 250000], 'minecraft:netherite_chestplate': [27500, 450000],
    'minecraft:netherite_leggings': [25000, 400000], 'minecraft:netherite_boots': [15000, 320000], 'minecraft:shield': [350, 3800], 'minecraft:turtle_helmet': [2000, 12500],
    'minecraft:elytra': [750000, 1500000], 'minecraft:iron_pickaxe': [600, 7500], 'minecraft:iron_axe': [600, 7500], 'minecraft:iron_shovel': [225, 7500],
    'minecraft:iron_hoe': [450, 7500], 'minecraft:iron_sword': [450, 8000], 'minecraft:diamond_pickaxe': [3500, 12500], 'minecraft:diamond_sword': [2500, 12500],
    'kubejs:enhance_stone': [0, 2500], 'kubejs:magic_crystal': [0, 7500], 'kubejs:luck_gem': [0, 20000], 'kubejs:down_protect': [0, 30000],
    'kubejs:protect_stone': [0, 50000], 'kubejs:potion_hp_minor': [40, 120], 'kubejs:potion_hp_mid': [110, 320], 'kubejs:potion_hp_major': [280, 800],
    'kubejs:potion_mp_minor': [40, 120], 'kubejs:potion_mp_mid': [110, 320], 'kubejs:potion_mp_major': [280, 800], 'kubejs:potion_tonic_power': [200, 650],
    'kubejs:potion_tonic_guard': [200, 650], 'kubejs:job_reset_ticket': [0, 120000], 'kubejs:stat_reset_ticket': [0, 50000], 'kubejs:skill_reset_ticket': [0, 50000],
    'kubejs:adv_change_ticket': [0, 80000], 'create_winery:champaign': [800, 0], 'create_winery:bordeaux': [650, 0], 'create_winery:zinfandel': [550, 0],
    'create_winery:cabernet_sauvignon': [525, 0], 'create_winery:merlot': [500, 0], 'create_winery:pinot_noir': [475, 0], 'create_winery:rose': [475, 0],
    'create_winery:chardonnay': [450, 0], 'create_winery:riesling': [425, 0], 'create_winery:cider': [250, 0], 'create_winery:grape_juice': [100, 0],
    'create_winery:apple_must': [80, 0], 'create_winery:apple_juice': [70, 0], 'create_winery:red_grapes': [40, 0], 'create_winery:white_grapes': [40, 0],
    'create_winery:red_grape_pomace': [15, 0], 'create_winery:white_grape_pomace': [15, 0], 'createfood:cheesecake': [600, 0], 'createfood:meat_pie': [550, 0],
    'createfood:berry_pie': [500, 0], 'createfood:smores_pie': [500, 0], 'createfood:cheeseburger': [450, 0], 'createfood:chicken_burger': [425, 0],
    'createfood:hamburger': [425, 0], 'createfood:mutton_stew_bowl': [350, 0], 'createfood:pork_stew_bowl': [350, 0], 'createfood:shakshuka_bowl': [350, 0],
    'createfood:vegetable_burger': [350, 0], 'createfood:fish_chowder_bowl': [325, 0], 'createfood:hot_dog': [325, 0], 'createfood:macaroni_bowl': [300, 0],
    'createfood:panna_cotta_bowl': [300, 0], 'createfood:pasta_plate': [300, 0], 'createfood:scotch_egg': [300, 0], 'createfood:kelp_soup_bowl': [275, 0],
    'createfood:nacho_bowl': [275, 0], 'createfood:rice_pudding_bowl': [275, 0], 'createfood:sausages': [275, 0], 'createfood:pemmican': [250, 0],
    'createfood:cannoli': [225, 0], 'createfood:cream_cheese': [225, 0], 'createfood:fishcake': [225, 0], 'createfood:milkshake_bottle': [225, 0],
    'createfood:mozzarella_sticks': [225, 0], 'createfood:protein_bar': [225, 0], 'createfood:sausage_patty': [225, 0], 'createfood:breakfast_bar': [200, 0],
    'createfood:cooked_beef_cuts': [200, 0], 'createfood:fish_sticks': [200, 0], 'createfood:rabbit_jerky': [200, 0], 'createfood:yogurt_bowl': [200, 0],
    'createfood:beef_meatball': [175, 0], 'createfood:custard_bottle': [175, 0], 'createfood:donut_sugar': [175, 0], 'createfood:ricotta': [175, 0],
    'createfood:tortilla_chip_bowl': [175, 0], 'createfood:trail_mix': [175, 0], 'createfood:hash_browns': [160, 0], 'createfood:butterscotch': [150, 0],
    'createfood:caramel': [150, 0], 'createfood:cheese_pizza_slice': [150, 0], 'createfood:fruit_leather': [150, 0], 'createfood:gravy_bottle': [150, 0],
    'createfood:scone': [150, 0], 'createfood:sour_cream_bottle': [150, 0], 'createfood:tater_tots': [150, 0], 'createfood:toffee': [150, 0],
    'createfood:yogurt_bottle': [150, 0], 'createfood:cheesecake_slice': [140, 0], 'createfood:potato_chips': [140, 0], 'createfood:meat_pie_slice': [130, 0],
    'createfood:french_toast_slice': [125, 0], 'createfood:fried_egg_plate': [125, 0], 'createfood:pretzel_stick': [125, 0], 'createfood:taco_sauce_bottle': [125, 0],
    'createfood:berry_pie_slice': [120, 0], 'createfood:heavy_cream_bottle': [120, 0], 'createfood:smores_pie_slice': [120, 0], 'createfood:biscuit': [110, 0],
    'createfood:butter': [110, 0], 'createfood:macaroni': [110, 0], 'createfood:marshmallow': [110, 0], 'createfood:pasta': [110, 0],
    'createfood:pita_chips': [110, 0], 'createfood:pumpernickel_bread': [110, 0], 'createfood:apple_juice_bottle': [100, 0], 'createfood:boiled_egg': [90, 0],
    'createfood:pita_bread': [90, 0], 'createfood:shortbread_cookie': [90, 0], 'createfood:graham_cracker': [70, 0], 'createfood:bun': [60, 0],
    'createfood:cheese_slice': [60, 0], 'createfood:toast_slice': [60, 0], 'createfood:bread_slice': [40, 0], 'farmersdelight:honey_glazed_ham': [850, 0],
    'farmersdelight:smoked_ham': [750, 0], 'farmersdelight:roast_chicken': [700, 0], 'farmersdelight:shepherds_pie': [700, 0], 'farmersdelight:sweet_berry_cheesecake': [575, 0],
    'farmersdelight:ham': [550, 0], 'farmersdelight:apple_pie': [500, 0], 'farmersdelight:chocolate_pie': [500, 0], 'farmersdelight:steak_and_potatoes': [450, 0],
    'farmersdelight:stuffed_pumpkin': [450, 0], 'farmersdelight:pasta_with_meatballs': [425, 0], 'farmersdelight:pasta_with_mutton_chop': [425, 0], 'farmersdelight:ratatouille': [400, 0],
    'farmersdelight:beef_stew': [375, 0], 'farmersdelight:dumplings': [375, 0], 'farmersdelight:squid_ink_pasta': [375, 0], 'farmersdelight:cabbage_rolls': [350, 0],
    'farmersdelight:fried_rice': [350, 0], 'farmersdelight:hamburger': [350, 0], 'farmersdelight:vegetable_noodles': [350, 0], 'farmersdelight:baked_cod_stew': [325, 0],
    'farmersdelight:fish_stew': [325, 0], 'farmersdelight:noodle_soup': [325, 0], 'farmersdelight:chicken_soup': [300, 0], 'farmersdelight:gleaming_salad': [300, 0],
    'farmersdelight:stuffed_potato': [300, 0], 'farmersdelight:fruit_salad': [275, 0], 'farmersdelight:mushroom_rice': [275, 0], 'farmersdelight:mutton_wrap': [275, 0],
    'farmersdelight:pumpkin_soup': [275, 0], 'farmersdelight:vegetable_soup': [275, 0], 'farmersdelight:bacon_and_eggs': [250, 0], 'farmersdelight:barbecue_stick': [250, 0],
    'farmersdelight:glow_berry_custard': [250, 0], 'farmersdelight:nether_salad': [250, 0], 'farmersdelight:onion_soup': [250, 0], 'farmersdelight:bone_broth': [225, 0],
    'farmersdelight:cod_roll': [225, 0], 'farmersdelight:salmon_roll': [225, 0], 'farmersdelight:chicken_sandwich': [220, 0], 'farmersdelight:kelp_roll': [210, 0],
    'farmersdelight:bacon_sandwich': [200, 0], 'farmersdelight:mixed_salad': [200, 0], 'farmersdelight:roasted_mutton_chops': [200, 0], 'farmersdelight:egg_sandwich': [170, 0],
    'farmersdelight:apple_cider': [150, 0], 'farmersdelight:sweet_berry_cheesecake_slice': [140, 0], 'farmersdelight:hot_cocoa': [130, 0], 'farmersdelight:apple_pie_slice': [120, 0],
    'farmersdelight:chocolate_pie_slice': [120, 0], 'farmersdelight:pumpkin_pie_slice': [120, 0], 'farmersdelight:cake_slice': [110, 0], 'farmersdelight:melon_juice': [90, 0],
    'farmersdelight:tomato_sauce': [90, 0], 'farmersdelight:beef_patty': [80, 0], 'farmersdelight:cooked_bacon': [80, 0], 'farmersdelight:cooked_mutton_chops': [80, 0],
    'farmersdelight:cooked_salmon_slice': [80, 0], 'farmersdelight:cooked_chicken_cuts': [70, 0], 'farmersdelight:cooked_cod_slice': [70, 0], 'farmersdelight:honey_cookie': [70, 0],
    'farmersdelight:melon_popsicle': [70, 0], 'farmersdelight:raw_pasta': [70, 0], 'farmersdelight:sweet_berry_cookie': [70, 0], 'farmersdelight:milk_bottle': [60, 0],
    'farmersdelight:cooked_rice': [50, 0], 'farmersdelight:fried_egg': [50, 0], 'farmersdelight:kelp_roll_slice': [50, 0], 'farmersdelight:pie_crust': [40, 0],
    'farmersdelight:wheat_dough': [30, 0], 'farmersdelight:cabbage': [25, 0], 'farmersdelight:tomato': [25, 0], 'farmersdelight:onion': [20, 0],
    'farmersdelight:rice': [20, 0], 'farmersdelight:cabbage_leaf': [10, 0], 'farmersdelight:pumpkin_slice': [10, 0], 'farmersdelight:cabbage_seeds': [5, 10],
    'farmersdelight:tomato_seeds': [5, 10], 'ratatouille:sausage': [325, 0], 'ratatouille:raw_sausage': [225, 0], 'ratatouille:cocoa_butter': [60, 0],
    'ratatouille:cocoa_powder': [50, 0], 'ratatouille:salt': [0, 40], 'ratatouille:wheat_kernels': [15, 0], 'ratatouille_fried_delights:burger': [475, 0],
    'ratatouille_fried_delights:chocolate_sundae': [350, 0], 'ratatouille_fried_delights:hot_dog': [325, 0], 'ratatouille_fried_delights:boba_cup': [300, 0], 'ratatouille_fried_delights:ice_cream': [300, 0],
    'ratatouille_fried_delights:chocolate_donut': [275, 0], 'ratatouille_fried_delights:creamy_donut': [275, 0], 'ratatouille_fried_delights:fried_apple_pie': [275, 0], 'ratatouille_fried_delights:vanilla_cone': [275, 0],
    'ratatouille_fried_delights:fried_donut': [250, 0], 'ratatouille_fried_delights:cheese': [225, 0], 'ratatouille_fried_delights:cola': [225, 0], 'ratatouille_fried_delights:pancake': [225, 0],
    'ratatouille_fried_delights:chicken_nuggets': [210, 0], 'ratatouille_fried_delights:onion_rings': [180, 0], 'ratatouille_fried_delights:french_fries': [175, 0], 'ratatouille_fried_delights:butter': [110, 0],
    'ratatouille_fried_delights:cheese_slice': [60, 0], 'ratatouille_fried_delights:breadcrumb': [30, 0], 'connectedglass:borderless_glass': [20, 50], 'connectedglass:borderless_glass_black': [20, 50],
    'connectedglass:borderless_glass_blue': [20, 50], 'connectedglass:borderless_glass_brown': [20, 50], 'connectedglass:borderless_glass_cyan': [20, 50], 'connectedglass:borderless_glass_gray': [20, 50],
    'connectedglass:borderless_glass_green': [20, 50], 'connectedglass:borderless_glass_light_blue': [20, 50], 'connectedglass:borderless_glass_light_gray': [20, 50], 'connectedglass:borderless_glass_lime': [20, 50],
    'connectedglass:borderless_glass_magenta': [20, 50], 'connectedglass:borderless_glass_orange': [20, 50], 'connectedglass:borderless_glass_pink': [20, 50], 'connectedglass:borderless_glass_purple': [20, 50],
    'connectedglass:borderless_glass_red': [20, 50], 'connectedglass:borderless_glass_white': [20, 50], 'connectedglass:borderless_glass_yellow': [20, 50], 'connectedglass:clear_glass': [20, 50],
    'connectedglass:clear_glass_black': [20, 50], 'connectedglass:clear_glass_blue': [20, 50], 'connectedglass:clear_glass_brown': [20, 50], 'connectedglass:clear_glass_cyan': [20, 50],
    'connectedglass:clear_glass_gray': [20, 50], 'connectedglass:clear_glass_green': [20, 50], 'connectedglass:clear_glass_light_blue': [20, 50], 'connectedglass:clear_glass_light_gray': [20, 50],
    'connectedglass:clear_glass_lime': [20, 50], 'connectedglass:clear_glass_magenta': [20, 50], 'connectedglass:clear_glass_orange': [20, 50], 'connectedglass:clear_glass_pink': [20, 50],
    'connectedglass:clear_glass_purple': [20, 50], 'connectedglass:clear_glass_red': [20, 50], 'connectedglass:clear_glass_white': [20, 50], 'connectedglass:clear_glass_yellow': [20, 50],
    'connectedglass:scratched_glass': [20, 50], 'connectedglass:scratched_glass_black': [20, 50], 'connectedglass:scratched_glass_blue': [20, 50], 'connectedglass:scratched_glass_brown': [20, 50],
    'connectedglass:scratched_glass_cyan': [20, 50], 'connectedglass:scratched_glass_gray': [20, 50], 'connectedglass:scratched_glass_green': [20, 50], 'connectedglass:scratched_glass_light_blue': [20, 50],
    'connectedglass:scratched_glass_light_gray': [20, 50], 'connectedglass:scratched_glass_lime': [20, 50], 'connectedglass:scratched_glass_magenta': [20, 50], 'connectedglass:scratched_glass_orange': [20, 50],
    'connectedglass:scratched_glass_pink': [20, 50], 'connectedglass:scratched_glass_purple': [20, 50], 'connectedglass:scratched_glass_red': [20, 50], 'connectedglass:scratched_glass_white': [20, 50],
    'connectedglass:scratched_glass_yellow': [20, 50], 'connectedglass:tinted_borderless_glass': [25, 120], 'connectedglass:tinted_borderless_glass_black': [25, 60], 'connectedglass:tinted_borderless_glass_blue': [25, 60],
    'connectedglass:tinted_borderless_glass_brown': [25, 60], 'connectedglass:tinted_borderless_glass_cyan': [25, 60], 'connectedglass:tinted_borderless_glass_gray': [25, 60], 'connectedglass:tinted_borderless_glass_green': [25, 60],
    'connectedglass:tinted_borderless_glass_light_blue': [25, 60], 'connectedglass:tinted_borderless_glass_light_gray': [25, 60], 'connectedglass:tinted_borderless_glass_lime': [25, 60], 'connectedglass:tinted_borderless_glass_magenta': [25, 60],
    'connectedglass:tinted_borderless_glass_orange': [25, 60], 'connectedglass:tinted_borderless_glass_pink': [25, 60], 'connectedglass:tinted_borderless_glass_purple': [25, 60], 'connectedglass:tinted_borderless_glass_red': [25, 60],
    'connectedglass:tinted_borderless_glass_white': [25, 60], 'connectedglass:tinted_borderless_glass_yellow': [25, 60], 'connectedglass:borderless_glass_black_pane': [0, 3], 'connectedglass:borderless_glass_blue_pane': [0, 3],
    'connectedglass:borderless_glass_brown_pane': [0, 3], 'connectedglass:borderless_glass_cyan_pane': [0, 3], 'connectedglass:borderless_glass_gray_pane': [0, 3], 'connectedglass:borderless_glass_green_pane': [0, 3],
    'connectedglass:borderless_glass_light_blue_pane': [0, 3], 'connectedglass:borderless_glass_light_gray_pane': [0, 3], 'connectedglass:borderless_glass_lime_pane': [0, 3], 'connectedglass:borderless_glass_magenta_pane': [0, 3],
    'connectedglass:borderless_glass_orange_pane': [0, 3], 'connectedglass:borderless_glass_pane': [0, 3], 'connectedglass:borderless_glass_pink_pane': [0, 3], 'connectedglass:borderless_glass_purple_pane': [0, 3],
    'connectedglass:borderless_glass_red_pane': [0, 3], 'connectedglass:borderless_glass_white_pane': [0, 3], 'connectedglass:borderless_glass_yellow_pane': [0, 3], 'connectedglass:clear_glass_black_pane': [0, 3],
    'connectedglass:clear_glass_blue_pane': [0, 3], 'connectedglass:clear_glass_brown_pane': [0, 3], 'connectedglass:clear_glass_cyan_pane': [0, 3], 'connectedglass:clear_glass_gray_pane': [0, 3],
    'connectedglass:clear_glass_green_pane': [0, 3], 'connectedglass:clear_glass_light_blue_pane': [0, 3], 'connectedglass:clear_glass_light_gray_pane': [0, 3], 'connectedglass:clear_glass_lime_pane': [0, 3],
    'connectedglass:clear_glass_magenta_pane': [0, 3], 'connectedglass:clear_glass_orange_pane': [0, 3], 'connectedglass:clear_glass_pane': [0, 3], 'connectedglass:clear_glass_pink_pane': [0, 3],
    'connectedglass:clear_glass_purple_pane': [0, 3], 'connectedglass:clear_glass_red_pane': [0, 3], 'connectedglass:clear_glass_white_pane': [0, 3], 'connectedglass:clear_glass_yellow_pane': [0, 3],
    'connectedglass:scratched_glass_black_pane': [0, 3], 'connectedglass:scratched_glass_blue_pane': [0, 3], 'connectedglass:scratched_glass_brown_pane': [0, 3], 'connectedglass:scratched_glass_cyan_pane': [0, 3],
    'connectedglass:scratched_glass_gray_pane': [0, 3], 'connectedglass:scratched_glass_green_pane': [0, 3], 'connectedglass:scratched_glass_light_blue_pane': [0, 3], 'connectedglass:scratched_glass_light_gray_pane': [0, 3],
    'connectedglass:scratched_glass_lime_pane': [0, 3], 'connectedglass:scratched_glass_magenta_pane': [0, 3], 'connectedglass:scratched_glass_orange_pane': [0, 3], 'connectedglass:scratched_glass_pane': [0, 3],
    'connectedglass:scratched_glass_pink_pane': [0, 3], 'connectedglass:scratched_glass_purple_pane': [0, 3], 'connectedglass:scratched_glass_red_pane': [0, 3], 'connectedglass:scratched_glass_white_pane': [0, 3],
    'connectedglass:scratched_glass_yellow_pane': [0, 3]
  }

  // v26 — v25 강화 재료 5종 기본값 스냅샷 [매입가(sell), 구매가(buy)]
  //   v26 이관에서 '저장된 값이 이 스냅샷 그대로 = 관리자가 손대지 않은 강화 재료'일 때만 새 구매가로 내린다.
  var V25_PRICE_SNAPSHOT = {
    'kubejs:enhance_stone': [0, 5000],
    'kubejs:magic_crystal': [0, 15000],
    'kubejs:luck_gem': [0, 50000],
    'kubejs:down_protect': [0, 80000],
    'kubejs:protect_stone': [0, 150000]
  }

  // v25 — v24 카탈로그 기본값 스냅샷 [매입가(sell), 구매가(buy)] (577종 전부)
  //   v25 이관에서 '저장된 값이 이 스냅샷 그대로 = 관리자가 손대지 않은 품목'일 때만 새 v25 가격으로 올린다.
  //   관리자가 상점 화면에서 직접 고친 가격은 이 스냅샷과 다르므로 그대로 보존된다.
  var V24_PRICE_SNAPSHOT = {
    'minecraft:wheat': [2, 0], 'minecraft:wheat_seeds': [1, 2], 'minecraft:potato': [2, 0], 'minecraft:carrot': [2, 0],
    'minecraft:beetroot': [2, 0], 'minecraft:sugar_cane': [2, 0], 'minecraft:pumpkin': [8, 0], 'minecraft:melon_slice': [2, 0],
    'minecraft:apple': [5, 0], 'minecraft:sweet_berries': [2, 0], 'minecraft:cocoa_beans': [4, 0], 'minecraft:egg': [3, 0],
    'minecraft:milk_bucket': [10, 0], 'minecraft:honey_bottle': [8, 0], 'minecraft:kelp': [1, 0], 'minecraft:dried_kelp': [3, 0],
    'minecraft:brown_mushroom': [4, 0], 'minecraft:red_mushroom': [4, 0], 'minecraft:glow_berries': [6, 0], 'minecraft:nether_wart': [6, 0],
    'minecraft:tropical_fish': [8, 0], 'minecraft:pufferfish': [10, 0], 'minecraft:leather': [8, 20], 'minecraft:rabbit_hide': [6, 15],
    'minecraft:string': [3, 10], 'minecraft:feather': [2, 6], 'minecraft:white_wool': [6, 15], 'minecraft:ink_sac': [4, 10],
    'minecraft:bone': [4, 10], 'minecraft:gunpowder': [8, 20], 'minecraft:slime_ball': [8, 20], 'minecraft:blaze_rod': [40, 100],
    'minecraft:ender_pearl': [40, 0], 'minecraft:magma_cream': [60, 150], 'minecraft:ghast_tear': [120, 300], 'minecraft:prismarine_shard': [12, 30],
    'minecraft:prismarine_crystals': [14, 35], 'minecraft:nautilus_shell': [60, 150], 'minecraft:turtle_scute': [40, 100], 'minecraft:phantom_membrane': [50, 120],
    'minecraft:coal': [8, 0], 'minecraft:charcoal': [6, 0], 'minecraft:raw_iron': [12, 0], 'minecraft:raw_gold': [15, 0],
    'minecraft:raw_copper': [8, 0], 'minecraft:lapis_lazuli': [8, 0], 'minecraft:redstone': [5, 0], 'minecraft:quartz': [8, 0],
    'minecraft:amethyst_shard': [12, 0], 'minecraft:flint': [4, 0], 'minecraft:clay_ball': [3, 0], 'minecraft:emerald': [200, 0],
    'minecraft:diamond': [120, 0], 'minecraft:iron_ingot': [20, 0], 'minecraft:gold_ingot': [25, 0], 'minecraft:copper_ingot': [10, 0],
    'minecraft:gold_nugget': [3, 0], 'minecraft:netherite_scrap': [200, 0], 'minecraft:netherite_ingot': [800, 0], 'minecraft:oak_log': [3, 13],
    'minecraft:spruce_log': [3, 13], 'minecraft:birch_log': [3, 13], 'minecraft:jungle_log': [4, 13], 'minecraft:acacia_log': [4, 13],
    'minecraft:dark_oak_log': [5, 19], 'minecraft:cherry_log': [5, 19], 'minecraft:mangrove_log': [5, 19], 'minecraft:bread': [30, 60],
    'minecraft:cookie': [8, 20], 'minecraft:pumpkin_pie': [100, 220], 'minecraft:cake': [260, 600], 'minecraft:mushroom_stew': [70, 160],
    'minecraft:beetroot_soup': [100, 220], 'minecraft:rabbit_stew': [140, 300], 'minecraft:baked_potato': [15, 35], 'minecraft:golden_apple': [1200, 2800],
    'minecraft:golden_carrot': [90, 200], 'minecraft:honey_block': [200, 450], 'minecraft:dried_kelp_block': [100, 220], 'minecraft:oak_planks': [2, 5],
    'minecraft:spruce_planks': [2, 5], 'minecraft:birch_planks': [2, 5], 'minecraft:jungle_planks': [2, 5], 'minecraft:acacia_planks': [2, 5],
    'minecraft:dark_oak_planks': [3, 7], 'minecraft:cherry_planks': [3, 7], 'minecraft:mangrove_planks': [3, 7], 'minecraft:cobblestone': [1, 3],
    'minecraft:stone': [2, 5], 'minecraft:smooth_stone': [2, 5], 'minecraft:stone_bricks': [3, 7], 'minecraft:mossy_stone_bricks': [4, 10],
    'minecraft:cracked_stone_bricks': [4, 10], 'minecraft:chiseled_stone_bricks': [4, 10], 'minecraft:andesite': [2, 6], 'minecraft:diorite': [2, 6],
    'minecraft:granite': [2, 6], 'minecraft:polished_andesite': [3, 7], 'minecraft:polished_diorite': [3, 7], 'minecraft:polished_granite': [3, 7],
    'minecraft:tuff': [2, 5], 'minecraft:polished_tuff': [3, 7], 'minecraft:tuff_bricks': [4, 10], 'minecraft:chiseled_tuff': [4, 10],
    'minecraft:calcite': [3, 8], 'minecraft:dripstone_block': [4, 10], 'minecraft:deepslate': [2, 6], 'minecraft:cobbled_deepslate': [2, 5],
    'minecraft:polished_deepslate': [3, 7], 'minecraft:deepslate_bricks': [4, 10], 'minecraft:deepslate_tiles': [4, 10], 'minecraft:blackstone': [3, 8],
    'minecraft:polished_blackstone': [4, 9], 'minecraft:polished_blackstone_bricks': [4, 10], 'minecraft:chiseled_polished_blackstone': [4, 10], 'minecraft:basalt': [3, 8],
    'minecraft:sandstone': [2, 5], 'minecraft:cut_sandstone': [3, 7], 'minecraft:smooth_sandstone': [3, 7], 'minecraft:red_sandstone': [2, 6],
    'minecraft:sand': [2, 5], 'minecraft:red_sand': [2, 5], 'minecraft:gravel': [2, 5], 'minecraft:dirt': [1, 3],
    'minecraft:obsidian': [25, 60], 'minecraft:crying_obsidian': [40, 100], 'minecraft:netherrack': [1, 3], 'minecraft:nether_bricks': [6, 15],
    'minecraft:end_stone': [3, 8], 'minecraft:purpur_block': [12, 30], 'minecraft:magma_block': [15, 35], 'minecraft:soul_sand': [5, 12],
    'minecraft:bricks': [5, 12], 'minecraft:glass': [3, 8], 'minecraft:glass_pane': [0, 5], 'minecraft:tinted_glass': [12, 30],
    'minecraft:white_stained_glass': [4, 10], 'minecraft:black_stained_glass': [4, 10], 'minecraft:gray_stained_glass': [4, 10], 'minecraft:red_stained_glass': [4, 10],
    'minecraft:blue_stained_glass': [4, 10], 'minecraft:lime_stained_glass': [4, 10], 'minecraft:cyan_stained_glass': [4, 10], 'minecraft:yellow_stained_glass': [4, 10],
    'minecraft:purple_stained_glass': [4, 10], 'minecraft:terracotta': [3, 8], 'minecraft:white_terracotta': [4, 10], 'minecraft:black_terracotta': [4, 10],
    'minecraft:gray_terracotta': [4, 10], 'minecraft:red_terracotta': [4, 10], 'minecraft:blue_terracotta': [4, 10], 'minecraft:white_concrete_powder': [4, 10],
    'minecraft:black_concrete_powder': [4, 10], 'minecraft:gray_concrete_powder': [4, 10], 'minecraft:red_concrete_powder': [4, 10], 'minecraft:blue_concrete_powder': [4, 10],
    'minecraft:lime_concrete_powder': [4, 10], 'minecraft:cyan_concrete_powder': [4, 10], 'minecraft:white_concrete': [5, 12], 'minecraft:black_concrete': [5, 12],
    'minecraft:gray_concrete': [5, 12], 'minecraft:red_concrete': [5, 12], 'minecraft:blue_concrete': [5, 12], 'minecraft:lime_concrete': [5, 12],
    'minecraft:cyan_concrete': [5, 12], 'minecraft:quartz_block': [40, 100], 'minecraft:smooth_quartz': [45, 110], 'minecraft:chiseled_quartz_block': [45, 110],
    'minecraft:prismarine': [15, 35], 'minecraft:prismarine_bricks': [20, 45], 'minecraft:dark_prismarine': [20, 45], 'minecraft:sea_lantern': [35, 80],
    'minecraft:torch': [2, 5], 'minecraft:soul_torch': [3, 7], 'minecraft:lantern': [12, 30], 'minecraft:soul_lantern': [16, 38],
    'minecraft:campfire': [15, 35], 'minecraft:soul_campfire': [20, 45], 'minecraft:jack_o_lantern': [12, 30], 'minecraft:redstone_lamp': [40, 90],
    'minecraft:sea_pickle': [8, 20], 'minecraft:end_rod': [30, 70], 'minecraft:glowstone': [20, 50], 'minecraft:shroomlight': [20, 50],
    'minecraft:ochre_froglight': [45, 110], 'minecraft:verdant_froglight': [45, 110], 'minecraft:pearlescent_froglight': [45, 110], 'minecraft:iron_bars': [6, 15],
    'minecraft:chain': [6, 15], 'minecraft:iron_block': [180, 0], 'minecraft:gold_block': [225, 0], 'minecraft:copper_block': [90, 0],
    'minecraft:lapis_block': [72, 0], 'minecraft:coal_block': [80, 0], 'minecraft:redstone_block': [45, 0], 'minecraft:emerald_block': [1800, 0],
    'minecraft:diamond_block': [1080, 0], 'minecraft:netherite_block': [7200, 0], 'minecraft:cut_copper': [12, 30], 'minecraft:exposed_cut_copper': [15, 38],
    'minecraft:weathered_cut_copper': [18, 45], 'minecraft:oxidized_cut_copper': [22, 55], 'minecraft:leather_helmet': [70, 7500], 'minecraft:leather_chestplate': [110, 12000],
    'minecraft:leather_leggings': [95, 10000], 'minecraft:leather_boots': [55, 7500], 'minecraft:chainmail_helmet': [180, 9000], 'minecraft:chainmail_chestplate': [380, 15000],
    'minecraft:chainmail_leggings': [340, 12500], 'minecraft:chainmail_boots': [190, 9000], 'minecraft:iron_helmet': [230, 12000], 'minecraft:iron_chestplate': [380, 22000],
    'minecraft:iron_leggings': [340, 18000], 'minecraft:iron_boots': [190, 12000], 'minecraft:golden_helmet': [110, 13000], 'minecraft:golden_chestplate': [180, 24000],
    'minecraft:golden_leggings': [160, 20000], 'minecraft:golden_boots': [110, 13000], 'minecraft:diamond_helmet': [700, 45000], 'minecraft:diamond_chestplate': [1100, 72000],
    'minecraft:diamond_leggings': [1000, 62000], 'minecraft:diamond_boots': [600, 45000], 'minecraft:netherite_helmet': [3500, 250000], 'minecraft:netherite_chestplate': [5500, 450000],
    'minecraft:netherite_leggings': [5000, 400000], 'minecraft:netherite_boots': [3000, 320000], 'minecraft:shield': [70, 3800], 'minecraft:turtle_helmet': [400, 12500],
    'minecraft:elytra': [150000, 800000], 'minecraft:iron_pickaxe': [120, 7500], 'minecraft:iron_axe': [120, 7500], 'minecraft:iron_shovel': [45, 7500],
    'minecraft:iron_hoe': [90, 7500], 'minecraft:iron_sword': [90, 8000], 'minecraft:diamond_pickaxe': [700, 12500], 'minecraft:diamond_sword': [500, 12500],
    'kubejs:enhance_stone': [0, 5000], 'kubejs:magic_crystal': [0, 15000], 'kubejs:luck_gem': [0, 50000], 'kubejs:down_protect': [0, 80000],
    'kubejs:protect_stone': [0, 150000], 'create_winery:champaign': [160, 0], 'create_winery:bordeaux': [130, 0], 'create_winery:zinfandel': [110, 0],
    'create_winery:cabernet_sauvignon': [105, 0], 'create_winery:merlot': [100, 0], 'create_winery:pinot_noir': [95, 0], 'create_winery:rose': [95, 0],
    'create_winery:chardonnay': [90, 0], 'create_winery:riesling': [85, 0], 'create_winery:cider': [50, 0], 'create_winery:grape_juice': [20, 0],
    'create_winery:apple_must': [16, 0], 'create_winery:apple_juice': [14, 0], 'create_winery:red_grapes': [8, 0], 'create_winery:white_grapes': [8, 0],
    'create_winery:red_grape_pomace': [3, 0], 'create_winery:white_grape_pomace': [3, 0], 'createfood:cheesecake': [120, 0], 'createfood:meat_pie': [110, 0],
    'createfood:berry_pie': [100, 0], 'createfood:smores_pie': [100, 0], 'createfood:cheeseburger': [90, 0], 'createfood:chicken_burger': [85, 0],
    'createfood:hamburger': [85, 0], 'createfood:mutton_stew_bowl': [70, 0], 'createfood:pork_stew_bowl': [70, 0], 'createfood:shakshuka_bowl': [70, 0],
    'createfood:vegetable_burger': [70, 0], 'createfood:fish_chowder_bowl': [65, 0], 'createfood:hot_dog': [65, 0], 'createfood:macaroni_bowl': [60, 0],
    'createfood:panna_cotta_bowl': [60, 0], 'createfood:pasta_plate': [60, 0], 'createfood:scotch_egg': [60, 0], 'createfood:kelp_soup_bowl': [55, 0],
    'createfood:nacho_bowl': [55, 0], 'createfood:rice_pudding_bowl': [55, 0], 'createfood:sausages': [55, 0], 'createfood:pemmican': [50, 0],
    'createfood:cannoli': [45, 0], 'createfood:cream_cheese': [45, 0], 'createfood:fishcake': [45, 0], 'createfood:milkshake_bottle': [45, 0],
    'createfood:mozzarella_sticks': [45, 0], 'createfood:protein_bar': [45, 0], 'createfood:sausage_patty': [45, 0], 'createfood:breakfast_bar': [40, 0],
    'createfood:cooked_beef_cuts': [40, 0], 'createfood:fish_sticks': [40, 0], 'createfood:rabbit_jerky': [40, 0], 'createfood:yogurt_bowl': [40, 0],
    'createfood:beef_meatball': [35, 0], 'createfood:custard_bottle': [35, 0], 'createfood:donut_sugar': [35, 0], 'createfood:ricotta': [35, 0],
    'createfood:tortilla_chip_bowl': [35, 0], 'createfood:trail_mix': [35, 0], 'createfood:hash_browns': [32, 0], 'createfood:butterscotch': [30, 0],
    'createfood:caramel': [30, 0], 'createfood:cheese_pizza_slice': [30, 0], 'createfood:fruit_leather': [30, 0], 'createfood:gravy_bottle': [30, 0],
    'createfood:scone': [30, 0], 'createfood:sour_cream_bottle': [30, 0], 'createfood:tater_tots': [30, 0], 'createfood:toffee': [30, 0],
    'createfood:yogurt_bottle': [30, 0], 'createfood:cheesecake_slice': [28, 0], 'createfood:potato_chips': [28, 0], 'createfood:meat_pie_slice': [26, 0],
    'createfood:french_toast_slice': [25, 0], 'createfood:fried_egg_plate': [25, 0], 'createfood:pretzel_stick': [25, 0], 'createfood:taco_sauce_bottle': [25, 0],
    'createfood:berry_pie_slice': [24, 0], 'createfood:heavy_cream_bottle': [24, 0], 'createfood:smores_pie_slice': [24, 0], 'createfood:biscuit': [22, 0],
    'createfood:butter': [22, 0], 'createfood:macaroni': [22, 0], 'createfood:marshmallow': [22, 0], 'createfood:pasta': [22, 0],
    'createfood:pita_chips': [22, 0], 'createfood:pumpernickel_bread': [22, 0], 'createfood:apple_juice_bottle': [20, 0], 'createfood:boiled_egg': [18, 0],
    'createfood:pita_bread': [18, 0], 'createfood:shortbread_cookie': [18, 0], 'createfood:graham_cracker': [14, 0], 'createfood:bun': [12, 0],
    'createfood:cheese_slice': [12, 0], 'createfood:toast_slice': [12, 0], 'createfood:bread_slice': [8, 0], 'farmersdelight:honey_glazed_ham': [170, 0],
    'farmersdelight:smoked_ham': [150, 0], 'farmersdelight:roast_chicken': [140, 0], 'farmersdelight:shepherds_pie': [140, 0], 'farmersdelight:sweet_berry_cheesecake': [115, 0],
    'farmersdelight:ham': [110, 0], 'farmersdelight:apple_pie': [100, 0], 'farmersdelight:chocolate_pie': [100, 0], 'farmersdelight:steak_and_potatoes': [90, 0],
    'farmersdelight:stuffed_pumpkin': [90, 0], 'farmersdelight:pasta_with_meatballs': [85, 0], 'farmersdelight:pasta_with_mutton_chop': [85, 0], 'farmersdelight:ratatouille': [80, 0],
    'farmersdelight:beef_stew': [75, 0], 'farmersdelight:dumplings': [75, 0], 'farmersdelight:squid_ink_pasta': [75, 0], 'farmersdelight:cabbage_rolls': [70, 0],
    'farmersdelight:fried_rice': [70, 0], 'farmersdelight:hamburger': [70, 0], 'farmersdelight:vegetable_noodles': [70, 0], 'farmersdelight:baked_cod_stew': [65, 0],
    'farmersdelight:fish_stew': [65, 0], 'farmersdelight:noodle_soup': [65, 0], 'farmersdelight:chicken_soup': [60, 0], 'farmersdelight:gleaming_salad': [60, 0],
    'farmersdelight:stuffed_potato': [60, 0], 'farmersdelight:fruit_salad': [55, 0], 'farmersdelight:mushroom_rice': [55, 0], 'farmersdelight:mutton_wrap': [55, 0],
    'farmersdelight:pumpkin_soup': [55, 0], 'farmersdelight:vegetable_soup': [55, 0], 'farmersdelight:bacon_and_eggs': [50, 0], 'farmersdelight:barbecue_stick': [50, 0],
    'farmersdelight:glow_berry_custard': [50, 0], 'farmersdelight:nether_salad': [50, 0], 'farmersdelight:onion_soup': [50, 0], 'farmersdelight:bone_broth': [45, 0],
    'farmersdelight:cod_roll': [45, 0], 'farmersdelight:salmon_roll': [45, 0], 'farmersdelight:chicken_sandwich': [44, 0], 'farmersdelight:kelp_roll': [42, 0],
    'farmersdelight:bacon_sandwich': [40, 0], 'farmersdelight:mixed_salad': [40, 0], 'farmersdelight:roasted_mutton_chops': [40, 0], 'farmersdelight:egg_sandwich': [34, 0],
    'farmersdelight:apple_cider': [30, 0], 'farmersdelight:sweet_berry_cheesecake_slice': [28, 0], 'farmersdelight:hot_cocoa': [26, 0], 'farmersdelight:apple_pie_slice': [24, 0],
    'farmersdelight:chocolate_pie_slice': [24, 0], 'farmersdelight:pumpkin_pie_slice': [24, 0], 'farmersdelight:cake_slice': [22, 0], 'farmersdelight:melon_juice': [18, 0],
    'farmersdelight:tomato_sauce': [18, 0], 'farmersdelight:beef_patty': [16, 0], 'farmersdelight:cooked_bacon': [16, 0], 'farmersdelight:cooked_mutton_chops': [16, 0],
    'farmersdelight:cooked_salmon_slice': [16, 0], 'farmersdelight:cooked_chicken_cuts': [14, 0], 'farmersdelight:cooked_cod_slice': [14, 0], 'farmersdelight:honey_cookie': [14, 0],
    'farmersdelight:melon_popsicle': [14, 0], 'farmersdelight:raw_pasta': [14, 0], 'farmersdelight:sweet_berry_cookie': [14, 0], 'farmersdelight:milk_bottle': [12, 0],
    'farmersdelight:cooked_rice': [10, 0], 'farmersdelight:fried_egg': [10, 0], 'farmersdelight:kelp_roll_slice': [10, 0], 'farmersdelight:pie_crust': [8, 0],
    'farmersdelight:wheat_dough': [6, 0], 'farmersdelight:cabbage': [5, 0], 'farmersdelight:tomato': [5, 0], 'farmersdelight:onion': [4, 0],
    'farmersdelight:rice': [4, 0], 'farmersdelight:cabbage_leaf': [2, 0], 'farmersdelight:pumpkin_slice': [2, 0], 'farmersdelight:cabbage_seeds': [1, 2],
    'farmersdelight:tomato_seeds': [1, 2], 'ratatouille:sausage': [65, 0], 'ratatouille:raw_sausage': [45, 0], 'ratatouille:cocoa_butter': [12, 0],
    'ratatouille:cocoa_powder': [10, 0], 'ratatouille:salt': [8, 0], 'ratatouille:wheat_kernels': [3, 0], 'ratatouille_fried_delights:burger': [95, 0],
    'ratatouille_fried_delights:chocolate_sundae': [70, 0], 'ratatouille_fried_delights:hot_dog': [65, 0], 'ratatouille_fried_delights:boba_cup': [60, 0], 'ratatouille_fried_delights:ice_cream': [60, 0],
    'ratatouille_fried_delights:chocolate_donut': [55, 0], 'ratatouille_fried_delights:creamy_donut': [55, 0], 'ratatouille_fried_delights:fried_apple_pie': [55, 0], 'ratatouille_fried_delights:vanilla_cone': [55, 0],
    'ratatouille_fried_delights:fried_donut': [50, 0], 'ratatouille_fried_delights:cheese': [45, 0], 'ratatouille_fried_delights:cola': [45, 0], 'ratatouille_fried_delights:pancake': [45, 0],
    'ratatouille_fried_delights:chicken_nuggets': [42, 0], 'ratatouille_fried_delights:onion_rings': [36, 0], 'ratatouille_fried_delights:french_fries': [35, 0], 'ratatouille_fried_delights:butter': [22, 0],
    'ratatouille_fried_delights:cheese_slice': [12, 0], 'ratatouille_fried_delights:breadcrumb': [6, 0], 'connectedglass:borderless_glass': [4, 10], 'connectedglass:borderless_glass_black': [4, 10],
    'connectedglass:borderless_glass_blue': [4, 10], 'connectedglass:borderless_glass_brown': [4, 10], 'connectedglass:borderless_glass_cyan': [4, 10], 'connectedglass:borderless_glass_gray': [4, 10],
    'connectedglass:borderless_glass_green': [4, 10], 'connectedglass:borderless_glass_light_blue': [4, 10], 'connectedglass:borderless_glass_light_gray': [4, 10], 'connectedglass:borderless_glass_lime': [4, 10],
    'connectedglass:borderless_glass_magenta': [4, 10], 'connectedglass:borderless_glass_orange': [4, 10], 'connectedglass:borderless_glass_pink': [4, 10], 'connectedglass:borderless_glass_purple': [4, 10],
    'connectedglass:borderless_glass_red': [4, 10], 'connectedglass:borderless_glass_white': [4, 10], 'connectedglass:borderless_glass_yellow': [4, 10], 'connectedglass:clear_glass': [4, 10],
    'connectedglass:clear_glass_black': [4, 10], 'connectedglass:clear_glass_blue': [4, 10], 'connectedglass:clear_glass_brown': [4, 10], 'connectedglass:clear_glass_cyan': [4, 10],
    'connectedglass:clear_glass_gray': [4, 10], 'connectedglass:clear_glass_green': [4, 10], 'connectedglass:clear_glass_light_blue': [4, 10], 'connectedglass:clear_glass_light_gray': [4, 10],
    'connectedglass:clear_glass_lime': [4, 10], 'connectedglass:clear_glass_magenta': [4, 10], 'connectedglass:clear_glass_orange': [4, 10], 'connectedglass:clear_glass_pink': [4, 10],
    'connectedglass:clear_glass_purple': [4, 10], 'connectedglass:clear_glass_red': [4, 10], 'connectedglass:clear_glass_white': [4, 10], 'connectedglass:clear_glass_yellow': [4, 10],
    'connectedglass:scratched_glass': [4, 10], 'connectedglass:scratched_glass_black': [4, 10], 'connectedglass:scratched_glass_blue': [4, 10], 'connectedglass:scratched_glass_brown': [4, 10],
    'connectedglass:scratched_glass_cyan': [4, 10], 'connectedglass:scratched_glass_gray': [4, 10], 'connectedglass:scratched_glass_green': [4, 10], 'connectedglass:scratched_glass_light_blue': [4, 10],
    'connectedglass:scratched_glass_light_gray': [4, 10], 'connectedglass:scratched_glass_lime': [4, 10], 'connectedglass:scratched_glass_magenta': [4, 10], 'connectedglass:scratched_glass_orange': [4, 10],
    'connectedglass:scratched_glass_pink': [4, 10], 'connectedglass:scratched_glass_purple': [4, 10], 'connectedglass:scratched_glass_red': [4, 10], 'connectedglass:scratched_glass_white': [4, 10],
    'connectedglass:scratched_glass_yellow': [4, 10], 'connectedglass:tinted_borderless_glass': [5, 12], 'connectedglass:tinted_borderless_glass_black': [5, 12], 'connectedglass:tinted_borderless_glass_blue': [5, 12],
    'connectedglass:tinted_borderless_glass_brown': [5, 12], 'connectedglass:tinted_borderless_glass_cyan': [5, 12], 'connectedglass:tinted_borderless_glass_gray': [5, 12], 'connectedglass:tinted_borderless_glass_green': [5, 12],
    'connectedglass:tinted_borderless_glass_light_blue': [5, 12], 'connectedglass:tinted_borderless_glass_light_gray': [5, 12], 'connectedglass:tinted_borderless_glass_lime': [5, 12], 'connectedglass:tinted_borderless_glass_magenta': [5, 12],
    'connectedglass:tinted_borderless_glass_orange': [5, 12], 'connectedglass:tinted_borderless_glass_pink': [5, 12], 'connectedglass:tinted_borderless_glass_purple': [5, 12], 'connectedglass:tinted_borderless_glass_red': [5, 12],
    'connectedglass:tinted_borderless_glass_white': [5, 12], 'connectedglass:tinted_borderless_glass_yellow': [5, 12], 'connectedglass:borderless_glass_black_pane': [0, 3], 'connectedglass:borderless_glass_blue_pane': [0, 3],
    'connectedglass:borderless_glass_brown_pane': [0, 3], 'connectedglass:borderless_glass_cyan_pane': [0, 3], 'connectedglass:borderless_glass_gray_pane': [0, 3], 'connectedglass:borderless_glass_green_pane': [0, 3],
    'connectedglass:borderless_glass_light_blue_pane': [0, 3], 'connectedglass:borderless_glass_light_gray_pane': [0, 3], 'connectedglass:borderless_glass_lime_pane': [0, 3], 'connectedglass:borderless_glass_magenta_pane': [0, 3],
    'connectedglass:borderless_glass_orange_pane': [0, 3], 'connectedglass:borderless_glass_pane': [0, 3], 'connectedglass:borderless_glass_pink_pane': [0, 3], 'connectedglass:borderless_glass_purple_pane': [0, 3],
    'connectedglass:borderless_glass_red_pane': [0, 3], 'connectedglass:borderless_glass_white_pane': [0, 3], 'connectedglass:borderless_glass_yellow_pane': [0, 3], 'connectedglass:clear_glass_black_pane': [0, 3],
    'connectedglass:clear_glass_blue_pane': [0, 3], 'connectedglass:clear_glass_brown_pane': [0, 3], 'connectedglass:clear_glass_cyan_pane': [0, 3], 'connectedglass:clear_glass_gray_pane': [0, 3],
    'connectedglass:clear_glass_green_pane': [0, 3], 'connectedglass:clear_glass_light_blue_pane': [0, 3], 'connectedglass:clear_glass_light_gray_pane': [0, 3], 'connectedglass:clear_glass_lime_pane': [0, 3],
    'connectedglass:clear_glass_magenta_pane': [0, 3], 'connectedglass:clear_glass_orange_pane': [0, 3], 'connectedglass:clear_glass_pane': [0, 3], 'connectedglass:clear_glass_pink_pane': [0, 3],
    'connectedglass:clear_glass_purple_pane': [0, 3], 'connectedglass:clear_glass_red_pane': [0, 3], 'connectedglass:clear_glass_white_pane': [0, 3], 'connectedglass:clear_glass_yellow_pane': [0, 3],
    'connectedglass:scratched_glass_black_pane': [0, 3], 'connectedglass:scratched_glass_blue_pane': [0, 3], 'connectedglass:scratched_glass_brown_pane': [0, 3], 'connectedglass:scratched_glass_cyan_pane': [0, 3],
    'connectedglass:scratched_glass_gray_pane': [0, 3], 'connectedglass:scratched_glass_green_pane': [0, 3], 'connectedglass:scratched_glass_light_blue_pane': [0, 3], 'connectedglass:scratched_glass_light_gray_pane': [0, 3],
    'connectedglass:scratched_glass_lime_pane': [0, 3], 'connectedglass:scratched_glass_magenta_pane': [0, 3], 'connectedglass:scratched_glass_orange_pane': [0, 3], 'connectedglass:scratched_glass_pane': [0, 3],
    'connectedglass:scratched_glass_pink_pane': [0, 3], 'connectedglass:scratched_glass_purple_pane': [0, 3], 'connectedglass:scratched_glass_red_pane': [0, 3], 'connectedglass:scratched_glass_white_pane': [0, 3],
    'connectedglass:scratched_glass_yellow_pane': [0, 3],
  }

  // 표 한 줄 → 상품 객체 (v14: 전 품목 개당 — count 는 항상 1, 가격도 개당 그대로)
  var UNIT_COUNT = 1

  function catalogEntryOf(row, id) {
    var itemId = String(row[0])
    var sellUnit = Math.max(0, Math.floor(Number(row[2]) || 0))
    var buyUnit = Math.max(0, Math.floor(Number(row[3]) || 0))
    var cat = String(row[4] === undefined || row[4] === null ? '' : row[4])
    var rar = String(row[5] === undefined || row[5] === null ? '' : row[5])
    if (!cat) cat = SHARED.classifyItemId(itemId)
    if (!rar) rar = 'common'
    return {
      id: String(id || ''),
      itemId: itemId,
      count: UNIT_COUNT,
      buyPrice: buyUnit,
      sellPrice: sellUnit,
      category: cat,
      rarity: rar,
      stock: -1,
      componentsStr: '',
      dynamic: 0,
      priceRate: 100,
      badge: '',
      periodBuy: 0,
      periodSell: 0
    }
  }

  // ══════════════════════════════════════════════════════════════
  // v15 — 예전 '묶음' 상품을 개당으로 환산한다
  //   · 구매가(buyPrice)는 반올림, 매입가(sellPrice)는 내림 → 1원 아래로 깎여 0이 되지 않게
  //   · 구매가가 0보다 크면 최소 1원 (0원 상품이 되어 사지 못하는 일 방지)
  //   · 환산 뒤 sell >= buy 가 되면(반올림 때문에 생길 수 있다) 매입가를 절반으로 낮춰 역전을 막는다
  //   · count 가 0 이하인 깨진 값은 count 1 로만 고치고 가격은 그대로 둔다
  //   환산했으면 true
  // ══════════════════════════════════════════════════════════════
  function toUnitEntry(entry) {
    var cnt = Math.floor(Number(entry.count) || 0)
    if (cnt <= 0) {
      entry.count = UNIT_COUNT
      return false
    }
    if (cnt === UNIT_COUNT) return false
    var buy = Math.max(0, Math.floor(Number(entry.buyPrice) || 0))
    var sell = Math.max(0, Math.floor(Number(entry.sellPrice) || 0))
    var unitBuy = buy > 0 ? Math.max(1, Math.round(buy / cnt)) : 0
    var unitSell = sell > 0 ? Math.floor(sell / cnt) : 0
    if (unitBuy > 0 && unitSell >= unitBuy) unitSell = Math.floor(unitBuy / 2)
    if (unitBuy > 0 && unitSell >= unitBuy) unitSell = 0
    entry.buyPrice = unitBuy
    entry.sellPrice = unitSell
    entry.count = UNIT_COUNT
    return true
  }

  // 표에서 그 itemId 줄 찾기 (없으면 null)
  function catalogRowOf(itemId) {
    var want = String(itemId)
    for (var i = 0; i < CATALOG_TABLE.length; i++) {
      if (String(CATALOG_TABLE[i][0]) === want) return CATALOG_TABLE[i]
    }
    return null
  }

  // 아이템이 이 팩에 실제로 있는지 (없으면 Item.of 가 빈 스택을 준다)
  function catalogItemOk(itemId) {
    var st = null
    try { st = makeStack(itemId, 1, '') } catch (e) { st = null }
    return !!(st && !st.isEmpty())
  }

  // v11 기본 12종이 '손대지 않은 그대로'인지 (관리자가 고친 값은 건드리지 않기 위한 검사)
  function isUntouchedSeed(entry) {
    for (var pass = 0; pass < 2; pass++) {
      var list = pass === 0 ? DEFAULT_SHOP : LEGACY_SEED_SHOP
      for (var i = 0; i < list.length; i++) {
        var d = list[i]
        if (String(d.itemId) !== String(entry.itemId)) continue
        if (Math.floor(Number(entry.count)) !== UNIT_COUNT) continue
        if (Number(entry.buyPrice) !== Number(d.buyPrice)) continue
        if (Number(entry.sellPrice) !== Number(d.sellPrice)) continue
        if (String(entry.category) !== String(d.category)) continue
        if (String(entry.rarity) !== String(d.rarity)) continue
        if (Number(entry.stock) !== -1) continue
        if (Number(entry.dynamic) !== 0) continue
        if (Number(entry.priceRate) !== 100) continue
        if (entry.componentsStr) continue
        if (entry.badge) continue
        if (Number(entry.periodBuy) !== 0 || Number(entry.periodSell) !== 0) continue
        return true
      }
    }
    return false
  }

  // v14 — 장비 재가격 이관용 '이전 카탈로그 값' 표 [매입가(sell), 판매가(buy)] (개당)
  //   저장된 장비 값이 정확히 이 값 그대로일 때만 새 카탈로그 값으로 올린다.
  //   (관리자가 상점 화면에서 직접 고친 장비 가격은 그대로 둔다)
  var EQUIP_REPRICE_PREV = {
    'minecraft:leather_helmet': [70, 800],
    'minecraft:leather_chestplate': [110, 1500],
    'minecraft:leather_leggings': [95, 1200],
    'minecraft:leather_boots': [55, 900],
    'minecraft:chainmail_helmet': [180, 3000],
    'minecraft:chainmail_chestplate': [380, 6000],
    'minecraft:chainmail_leggings': [340, 5000],
    'minecraft:chainmail_boots': [190, 4000],
    'minecraft:iron_helmet': [230, 3500],
    'minecraft:iron_chestplate': [380, 6000],
    'minecraft:iron_leggings': [340, 5000],
    'minecraft:iron_boots': [190, 4000],
    'minecraft:golden_helmet': [110, 6000],
    'minecraft:golden_chestplate': [180, 10000],
    'minecraft:golden_leggings': [160, 8500],
    'minecraft:golden_boots': [110, 6000],
    'minecraft:diamond_helmet': [700, 35000],
    'minecraft:diamond_chestplate': [1100, 65000],
    'minecraft:diamond_leggings': [1000, 55000],
    'minecraft:diamond_boots': [600, 40000],
    'minecraft:netherite_helmet': [3500, 250000],
    'minecraft:netherite_chestplate': [5500, 450000],
    'minecraft:netherite_leggings': [5000, 400000],
    'minecraft:netherite_boots': [3000, 320000],
    'minecraft:shield': [70, 220],
    'minecraft:turtle_helmet': [400, 1200],
    'minecraft:elytra': [150000, 800000],
    'minecraft:iron_pickaxe': [120, 400],
    'minecraft:iron_axe': [120, 400],
    'minecraft:iron_shovel': [45, 150],
    'minecraft:iron_hoe': [90, 300],
    'minecraft:iron_sword': [90, 380],
    'minecraft:diamond_pickaxe': [700, 2400],
    'minecraft:diamond_sword': [500, 1800]
  }

  // v12 이관 — 없는 품목 추가 + 손대지 않은 기본 씨앗 가격만 새 밸런스로.
  //   한 번만 실행한다(shop_catalog_ver). 바뀐 게 있으면 true.
  function ensureCatalog(server) {
    var root = server.persistentData
    var ver = 0
    try {
      if (root.contains(CATALOG_KEY)) ver = Number(root.getInt(CATALOG_KEY))
    } catch (eVer) {
      ver = 0
    }
    if (ver >= CATALOG_VERSION) return false
    // 아이템 ID 목록을 못 읽는 동안에는 이관을 미룬다 — 없는 ID 를 Item.of 로
    // 확인하려다 잡히지 않는 예외로 죽거나, 멀쩡한 품목을 건너뛰고 버전을
    // 올려 버리는 일을 막는다. (버전을 올리지 않으므로 다음 로드에서 재시도)
    if (!itemIdSet()) {
      console.warn('[Shop] 아이템 ID 목록을 확인할 수 없어 카탈로그 이관을 미룹니다.')
      return false
    }

    var shop = readShop(server)

    // v15 — 먼저 모든 품목을 개당으로 환산한다.
    //   (아래 장비 재가격·씨앗 갱신은 개당 가격 기준으로 비교해야 하므로 반드시 먼저)
    var unitFixed = []
    for (var u = 0; u < shop.length; u++) {
      var beforeBuy = Math.floor(Number(shop[u].buyPrice) || 0)
      var beforeSell = Math.floor(Number(shop[u].sellPrice) || 0)
      var beforeCount = Math.floor(Number(shop[u].count) || 0)
      if (!toUnitEntry(shop[u])) continue
      unitFixed.push(String(shop[u].itemId) + ' x' + beforeCount + ' ' + beforeBuy + '/' + beforeSell +
        ' → 1 ' + shop[u].buyPrice + '/' + shop[u].sellPrice)
    }

    var have = {}
    for (var i = 0; i < shop.length; i++) have[String(shop[i].itemId)] = true

    var added = []
    var missing = []
    for (var r = 0; r < CATALOG_TABLE.length; r++) {
      var row = CATALOG_TABLE[r]
      var itemId = String(row[0])
      if (have[itemId]) continue
      if (!catalogItemOk(itemId)) {
        missing.push(itemId)
        continue
      }
      var entry = catalogEntryOf(row, nextId(server, shop))
      shop.push(entry)
      have[itemId] = true
      added.push(itemId)
    }

    // v14 장비 재가격을 먼저 하고, 그다음에 v11 씨앗 가격 갱신을 본다
    //   (철 곡괭이·철 검처럼 v11 기본 씨앗인 장비가 '관리자 수정'으로 잘못 기록되지 않게)
    // v14: 장비 구매가 상향 — 저장된 값이 '이전 카탈로그 값 그대로'인 품목만 새 값으로 올린다.
    //   (관리자가 직접 고친 가격은 그대로 두고, 어떤 경우에도 값을 내리지는 않는다)
    //   이미 v14 를 지난 월드는 다시 돌리지 않는다(지난번에 올린 값을 '관리자 수정'으로 오해하지 않게)
    var equipUp = []
    var equipKept = []
    for (var e = 0; ver < 14 && e < shop.length; e++) {
      var eq = shop[e]
      var prev = EQUIP_REPRICE_PREV[String(eq.itemId)]
      if (!prev) continue
      if (Math.floor(Number(eq.sellPrice) || 0) !== prev[0] || Math.floor(Number(eq.buyPrice) || 0) !== prev[1]) {
        // v11 기본 씨앗(철 곡괭이·철 검)은 아래 씨앗 갱신이 처리하므로 '관리자 수정'으로 기록하지 않는다
        if (!isUntouchedSeed(eq)) equipKept.push(String(eq.itemId) + ' ' + eq.buyPrice)
        continue
      }
      var erow = catalogRowOf(eq.itemId)
      if (!erow) continue
      var ebuy = Math.max(0, Math.floor(Number(erow[3]) || 0))
      // v25: 겉날개 카탈로그 구매가는 v25 에서 1,500,000 으로 올랐으므로 v14 이관에서는 옛 상한(800,000)을 쓴다
      if (String(eq.itemId) === 'minecraft:elytra') ebuy = prev[1]
      if (ebuy <= Math.floor(Number(eq.buyPrice) || 0)) continue
      equipUp.push(String(eq.itemId) + ' ' + eq.buyPrice + ' → ' + ebuy)
      eq.buyPrice = ebuy
    }

    var refreshed = []
    for (var j = 0; j < shop.length; j++) {
      var cur = shop[j]
      var crow = catalogRowOf(cur.itemId)
      if (!crow) continue
      if (!isUntouchedSeed(cur)) continue
      var newSell = Math.max(0, Math.floor(Number(crow[2]) || 0))
      var newBuy = Math.max(0, Math.floor(Number(crow[3]) || 0))
      if (newSell <= 0) continue
      if (Number(cur.sellPrice) === newSell && Number(cur.buyPrice) === newBuy) continue
      refreshed.push(cur.itemId + ' ' + cur.buyPrice + '/' + cur.sellPrice + ' → ' + newBuy + '/' + newSell)
      cur.buyPrice = newBuy
      cur.sellPrice = newSell
      if (crow[5]) cur.rarity = String(crow[5])
    }

    // ══════════════════════════════════════════════════════════════
    // v16 — 날고기·날생선 제외 · 강화 재료 카테고리 이동 · 빵 매입가 내리기
    //   (세 가지 모두 'v16 이전 월드'에서 한 번만. 이미 v16 인 월드는 건드리지 않는다)
    // ══════════════════════════════════════════════════════════════
    var removedMeat = []
    var movedEnhance = []
    var breadLowered = []
    var breadKept = []
    if (ver < 16) {
      // (1) 날고기·날생선은 상점 목록에서 지운다 — 관리자가 고친 가격이어도 뺐다(형락님 "생고기들은 없애자")
      var keptRows = []
      var removedMaxId = 0
      for (var m16 = 0; m16 < shop.length; m16++) {
        var meatId = String(shop[m16].itemId)
        if (!REMOVED_RAW_MEAT[meatId]) {
          keptRows.push(shop[m16])
          continue
        }
        var meatNum = idNum(String(shop[m16].id))
        if (meatNum > removedMaxId) removedMaxId = meatNum
        removedMeat.push(meatId.replace('minecraft:', '') + ' ' + shop[m16].buyPrice + '/' + shop[m16].sellPrice)
      }
      if (removedMeat.length > 0) shop = keptRows
      // 뺀 상품의 id 번호는 다시 쓰지 않는다 (장바구니·즐겨찾기가 다른 상품을 가리키는 일 방지)
      if (removedMaxId > 0) {
        var nextNow = root.contains('shop_next_id') ? Number(root.getInt('shop_next_id')) : 0
        if (!(nextNow >= removedMaxId)) root.putInt('shop_next_id', removedMaxId)
      }

      // (2) 강화 재료 5종의 카테고리를 '강화' 로 — 가격·재고·시세·배지는 그대로
      for (var h16 = 0; h16 < shop.length; h16++) {
        var enhId = String(shop[h16].itemId)
        if (!ENHANCE_ITEM_IDS[enhId]) continue
        if (String(shop[h16].category) === ENHANCE_CATEGORY) continue
        movedEnhance.push(enhId.replace('kubejs:', '') + ' ' + shop[h16].category + ' → ' + ENHANCE_CATEGORY)
        shop[h16].category = ENHANCE_CATEGORY
      }

      // (3) 빵 — 저장값이 v15 카탈로그 값 그대로(30/60)일 때만 매입가를 새 값(16)으로 내린다
      for (var b16 = 0; b16 < shop.length; b16++) {
        var br = shop[b16]
        if (String(br.itemId) !== 'minecraft:bread') continue
        var brSell = Math.floor(Number(br.sellPrice) || 0)
        var brBuy = Math.floor(Number(br.buyPrice) || 0)
        var newBrSell = 16  // v16 시점의 빵 매입가 (지금 카탈로그 값이 아니라 그 시대 값으로 내려야 뒤 이관이 맞물린다)
        if (brSell === newBrSell) continue
        if (brSell !== BREAD_REPRICE_PREV[0] || brBuy !== BREAD_REPRICE_PREV[1]) {
          // 관리자가 상점 화면에서 직접 고른 빵 가격은 그대로 둔다 (올리지도 내리지도 않음)
          breadKept.push('minecraft:bread ' + brBuy + '/' + brSell)
          continue
        }
        breadLowered.push('minecraft:bread ' + brBuy + '/' + brSell + ' → ' + brBuy + '/' + newBrSell)
        br.sellPrice = newBrSell
      }
    }

    // ══════════════════════════════════════════════════════════════
    // v17 — 식재료 판매 전용 · 구운 고기/Create 품목 제외 · 빵 30원 복구
    //   (v17 이전 월드에서 한 번만. 이미 v17 인 월드는 건드리지 않는다)
    // ══════════════════════════════════════════════════════════════
    var removedCooked = []
    var removedCreate = []
    var madeSellOnly = []
    var fixedSellOnly = []
    var keptSellOnly = []
    var breadRestored = []
    var breadKept17 = []
    if (ver < 17) {
      // (1) 구운 고기·생선 7종과 Create 품목 35종은 상점 목록에서 지운다
      var keptRows17 = []
      var removedMaxId17 = 0
      for (var m17 = 0; m17 < shop.length; m17++) {
        var dropId17 = String(shop[m17].itemId)
        if (!REMOVED_COOKED[dropId17] && !REMOVED_CREATE[dropId17]) {
          keptRows17.push(shop[m17])
          continue
        }
        var dropNum17 = idNum(String(shop[m17].id))
        if (dropNum17 > removedMaxId17) removedMaxId17 = dropNum17
        if (REMOVED_COOKED[dropId17]) removedCooked.push(dropId17.replace('minecraft:', ''))
        else removedCreate.push(dropId17.replace('create:', ''))
      }
      if (removedCooked.length + removedCreate.length > 0) shop = keptRows17
      // 뺀 상품의 id 번호는 다시 쓰지 않는다 (장바구니·즐겨찾기가 다른 상품을 가리키는 일 방지)
      if (removedMaxId17 > 0) {
        var nextNow17 = root.contains('shop_next_id') ? Number(root.getInt('shop_next_id')) : 0
        if (!(nextNow17 >= removedMaxId17)) root.putInt('shop_next_id', removedMaxId17)
      }

      // (2) 식재료 21종 + 광물 28종 → 구매 불가(판매 전용). 매입가는 그대로 둔다
      for (var s17 = 0; s17 < shop.length; s17++) {
        var so = shop[s17]
        var soId = String(so.itemId)
        var soPrev = SELL_ONLY_PREV[soId]
        var soMineral = SELL_ONLY_MINERAL[soId]
        if (!soPrev && !soMineral) continue
        // 광물은 저장된 구매가와 무관하게 '구매 불가'로 맞춘다 (sellPrice·재고·시세는 보존)
        if (soMineral) {
          var mBuy = Math.floor(Number(so.buyPrice) || 0)
          var mSell = Math.floor(Number(so.sellPrice) || 0)
          var mRow = catalogRowOf(soId)
          var mWant = mRow ? Math.max(0, Math.floor(Number(mRow[2]) || 0)) : mSell
          if (mBuy > 0) {
            so.buyPrice = 0
            madeSellOnly.push(soId.replace('minecraft:', '') + ' 구매 ' + mBuy + ' → 0 (매입 ' + mSell + ')')
          } else if (mSell === 0 && mWant > 0) {
            so.sellPrice = mWant
            fixedSellOnly.push(soId.replace('minecraft:', '') + ' 매입 0 → ' + mWant)
          }
          continue
        }
        var soBuy = Math.floor(Number(so.buyPrice) || 0)
        var soSell = Math.floor(Number(so.sellPrice) || 0)
        var soRow = catalogRowOf(soId)
        var soWantSell = soRow ? Math.max(0, Math.floor(Number(soRow[2]) || 0)) : soSell
        if (soBuy === 0) {
          // 이미 구매를 막아 둔 상태 — 매입가가 0 이면(옛 묶음 환산 잔재) 카탈로그 값으로 되살린다
          if (soSell === 0 && soWantSell > 0) {
            so.sellPrice = soWantSell
            fixedSellOnly.push(soId.replace('minecraft:', '') + ' 매입 0 → ' + soWantSell)
          }
          continue
        }
        if (soBuy === soPrev[1] && soSell === soPrev[0]) {
          // 관리자가 손대지 않은 기본값 → 구매만 막는다 (매입가 그대로 = 판매 전용)
          so.buyPrice = 0
          madeSellOnly.push(soId.replace('minecraft:', '') + ' 구매 ' + soBuy + ' → 0 (매입 ' + soSell + ')')
          continue
        }
        if (soSell === 0) {
          // v15 묶음 환산으로 매입가가 0 이 된 상태 → 구매를 막고 매입가를 카탈로그 값으로
          so.buyPrice = 0
          if (soWantSell > 0) so.sellPrice = soWantSell
          fixedSellOnly.push(soId.replace('minecraft:', '') + ' 구매 ' + soBuy + ' → 0 / 매입 0 → ' + soWantSell)
          continue
        }
        // 관리자가 상점 화면에서 직접 고친 가격은 건드리지 않는다
        keptSellOnly.push(soId.replace('minecraft:', '') + ' ' + soBuy + '/' + soSell)
      }

      // (3) 빵 매입가를 30 으로 복구 — 16/60(v16) 또는 30/60 그대로일 때만
      for (var b17 = 0; b17 < shop.length; b17++) {
        var br17 = shop[b17]
        if (String(br17.itemId) !== 'minecraft:bread') continue
        var br17Sell = Math.floor(Number(br17.sellPrice) || 0)
        var br17Buy = Math.floor(Number(br17.buyPrice) || 0)
        var wantBr17 = 30  // v17 시점의 빵 매입가 (v25 5배 상향은 아래 v25 블록이 따로 한다)
        if (br17Sell === wantBr17) continue
        var isV16 = (br17Sell === BREAD_RAISE_PREV[0] && br17Buy === BREAD_RAISE_PREV[1])
        var isV15 = (br17Sell === BREAD_REPRICE_PREV[0] && br17Buy === BREAD_REPRICE_PREV[1])
        if (isV16 || isV15) {
          breadRestored.push('빵 매입 ' + br17Sell + ' → ' + wantBr17 + ' (구매 ' + br17Buy + ' 그대로)')
          br17.sellPrice = wantBr17
          continue
        }
        breadKept17.push('빵 ' + br17Buy + '/' + br17Sell)
      }
    }

    // ══════════════════════════════════════════════════════════════
    // v19 — 기계톱 원목→판자 차익 차단: 원목 구매가 상향
    //   (v19 이전 월드에서 한 번만. 저장값이 v18 카탈로그 값 그대로일 때만 올린다)
    // ══════════════════════════════════════════════════════════════
    var logUp = []
    var logKept = []
    if (ver < 19) {
      for (var l19 = 0; l19 < shop.length; l19++) {
        var lg = shop[l19]
        var lgPrev = LOG_REPRICE_PREV[String(lg.itemId)]
        if (!lgPrev) continue
        var lgSell = Math.floor(Number(lg.sellPrice) || 0)
        var lgBuy = Math.floor(Number(lg.buyPrice) || 0)
        // v19 시점의 원목 구매가 (v25 의 100/150 이 아니라 그 시대 값 13/19 로 올려야 v25 스냅샷과 맞물린다)
        var lgWant = 13
        if (String(lg.itemId) === 'minecraft:dark_oak_log' || String(lg.itemId) === 'minecraft:cherry_log' ||
            String(lg.itemId) === 'minecraft:mangrove_log') lgWant = 19
        if (lgBuy >= lgWant) continue
        if (lgSell !== lgPrev[0] || lgBuy !== lgPrev[1]) {
          // 관리자가 직접 고친 가격은 그대로 둔다 (아래 가격 감사가 차익이면 로그로 알린다)
          logKept.push(String(lg.itemId) + ' ' + lgBuy + '/' + lgSell)
          continue
        }
        logUp.push(String(lg.itemId).replace('minecraft:', '') + ' 구매 ' + lgBuy + ' → ' + lgWant)
        lg.buyPrice = lgWant
      }
    }

    // ══════════════════════════════════════════════════════════════
    // v20 — 엔더 진주 판매 전용(구매 불가)
    //   (v20 이전 월드에서 한 번만. 저장된 구매가가 무엇이든 0 으로 내린다 — 매입가·재고·시세는 보존)
    // ══════════════════════════════════════════════════════════════
    var pearlSellOnly = []
    var fixedPearl = []
    if (ver < 20) {
      for (var p20 = 0; p20 < shop.length; p20++) {
        var pe = shop[p20]
        if (!SELL_ONLY_PEARL[String(pe.itemId)]) continue
        var peBuy = Math.floor(Number(pe.buyPrice) || 0)
        var peSell = Math.floor(Number(pe.sellPrice) || 0)
        var peRow = catalogRowOf(pe.itemId)
        var peWantSell = peRow ? Math.max(0, Math.floor(Number(peRow[2]) || 0)) : peSell
        if (peBuy > 0) {
          pe.buyPrice = 0
          pearlSellOnly.push(String(pe.itemId).replace('minecraft:', '') + ' 구매 ' + peBuy + ' → 0 (매입 ' + peSell + ')')
        }
        // 매입가가 0 으로 깨진 줄(옛 묶음 환산 잔재)은 카탈로그 값으로 되살린다 — 팔 수는 있어야 한다
        if (peSell <= 0 && peWantSell > 0) {
          pe.sellPrice = peWantSell
          fixedPearl.push(String(pe.itemId).replace('minecraft:', '') + ' 매입 0 → ' + peWantSell)
        }
      }
    }

    // ══════════════════════════════════════════════════════════════
    // v21 — 추가한 모드 음식·요리·와인 판매 전용(구매 불가)
    //   (v21 이전 월드에서 한 번만. 저장된 구매가가 무엇이든 0 으로 내린다 — 매입가·재고·시세는 보존)
    // ══════════════════════════════════════════════════════════════
    var modFoodSellOnly = []
    var fixedModFood = []
    if (ver < 21) {
      for (var f21 = 0; f21 < shop.length; f21++) {
        var mf = shop[f21]
        if (!isSellOnlyModFood(mf.itemId, mf.category)) continue
        var mfBuy = Math.floor(Number(mf.buyPrice) || 0)
        var mfSell = Math.floor(Number(mf.sellPrice) || 0)
        var mfRow = catalogRowOf(mf.itemId)
        var mfWantSell = mfRow ? Math.max(0, Math.floor(Number(mfRow[2]) || 0)) : mfSell
        if (mfBuy > 0) {
          mf.buyPrice = 0
          modFoodSellOnly.push(String(mf.itemId) + ' 구매 ' + mfBuy + ' → 0 (매입 ' + mfSell + ')')
        }
        // 매입가가 0 으로 깨진 줄(옛 묶음 환산 잔재)은 카탈로그 값으로 되살린다 — 팔 수는 있어야 한다
        if (mfSell <= 0 && mfWantSell > 0) {
          mf.sellPrice = mfWantSell
          fixedModFood.push(String(mf.itemId) + ' 매입 0 → ' + mfWantSell)
        }
      }
    }

    // ══════════════════════════════════════════════════════════════
    // v24 — 초기화권 2종 상점 판매 제외
    //   (v24 이전 월드에서 한 번만. 카탈로그 표에서도 빠졌으므로 새 월드에는 처음부터 들어오지 않는다)
    // ══════════════════════════════════════════════════════════════
    var removedResetTickets = []
    if (ver < 24) {
      var keptRows24 = []
      var removedMaxId24 = 0
      for (var r24 = 0; r24 < shop.length; r24++) {
        var rtId = String(shop[r24].itemId)
        // v27(2026-12-24) — 초기화권 4종이 잡화상인 NPC 로 돌아왔다. v24 의 제거를 건너뛴다
        //   (이미 있던 직업·스탯 초기화권은 가격 그대로 두고, 없는 것은 아래 신규 품목 보충이 v27 가격으로 넣는다).
        if (!REMOVED_RESET_TICKETS[rtId] || RESET_TICKET_IDS[rtId]) {
          keptRows24.push(shop[r24])
          continue
        }
        var rtNum = idNum(String(shop[r24].id))
        if (rtNum > removedMaxId24) removedMaxId24 = rtNum
        removedResetTickets.push(rtId.replace('kubejs:', ''))
      }
      if (removedResetTickets.length > 0) shop = keptRows24
      // 뺀 상품의 id 번호는 다시 쓰지 않는다 (장바구니·즐겨찾기가 다른 상품을 가리키는 일 방지)
      if (removedMaxId24 > 0) {
        var nextNow24 = root.contains('shop_next_id') ? Number(root.getInt('shop_next_id')) : 0
        if (!(nextNow24 >= removedMaxId24)) root.putInt('shop_next_id', removedMaxId24)
      }
    }

    // ══════════════════════════════════════════════════════════════
    // v25 (2026-12-22) — 상점 매입가 전반 5배 상향 (카탈로그 v25 · 강화 비용 그대로)
    //   형락님: "상점 경제 강화비용생각해서 수정해보자" · "사람들 돈이 벌려야 강화다던하니까"
    //   · sellPrice(상점 매입가) > 0 인 품목 전부 ×5, buyPrice(상점 판매가) > 0 인 품목도 같은 비율 ×5
    //     → 매입가/구매가 비율과 기존 차익 여유를 그대로 유지한다.
    //   · 예외: 강화 재료 5종(구매가 그대로 · 매입 0) · 유리판류(매입 0 · 구매가 그대로) ·
    //     판매 전용(구매 0 그대로) · 장비 34종(구매가가 이미 새 매입가의 2배 이상이라 유지, 겉날개만 1,500,000 상향)
    //   · 전수 레시피 검사(팩 21,800여 레시피 · 생활 숙련 최대 150%)에서 나온 가공 차익 구멍은
    //     원료 구매가를 더 올려 차단했다(원목·석재·모래·가죽·거북 껍질·블레이즈 막대·마그마 블록 등).
    //   · 촉매 반환 무한 루프 2종(부싯돌·소금)은 매입가 0 = 구매 전용으로 전환(PURCHASE_ONLY_IDS).
    //   · 저장값이 v24 카탈로그 값 그대로(V24_PRICE_SNAPSHOT)일 때만 새 가격으로 바꾼다 —
    //     관리자가 상점 화면에서 직접 고친 가격은 그대로 보존한다.
    //   · shop_catalog_ver 가 이미 25 이상이면 이 블록은 다시 돌지 않는다(중복 상향 없음 · 멱등).
    // ══════════════════════════════════════════════════════════════
    var raise25 = []
    var kept25 = []
    var po25 = []
    if (ver < 25) {
      for (var p25 = 0; p25 < shop.length; p25++) {
        var e25 = shop[p25]
        var id25 = String(e25.itemId)
        // v26: 강화 재료 5종은 v25 5배 상향 대상이 아니라 아래 v26 인하 규칙에서 따로 처리한다
        //   (v24 월드가 v26으로 바로 올라와도 '5배 상향' 로그에 섞이지 않게)
        if (ENHANCE_ITEM_IDS[id25]) continue
        var prev25 = V24_PRICE_SNAPSHOT[id25]
        if (!prev25) continue
        var row25 = catalogRowOf(id25)
        if (!row25) continue
        var sell25 = Math.floor(Number(e25.sellPrice) || 0)
        var buy25 = Math.floor(Number(e25.buyPrice) || 0)
        var wantSell25 = Math.max(0, Math.floor(Number(row25[2]) || 0))
        var wantBuy25 = Math.max(0, Math.floor(Number(row25[3]) || 0))
        if (PURCHASE_ONLY_IDS[id25]) {
          // 부싯돌·소금: 저장값과 무관하게 매입가 0(구매 전용). 구매가는 비어 있으면 카탈로그 값으로.
          if (sell25 !== 0 || buy25 !== wantBuy25) {
            if (buy25 <= 0 || buy25 === prev25[1]) e25.buyPrice = wantBuy25
            e25.sellPrice = 0
            po25.push(id25 + ' ' + buy25 + '/' + sell25 + ' → ' + e25.buyPrice + '/0')
          }
          continue
        }
        if (sell25 === wantSell25 && buy25 === wantBuy25) continue
        if (sell25 !== prev25[0] || buy25 !== prev25[1]) {
          // 관리자가 직접 고친 가격 — 건드리지 않는다
          kept25.push(id25 + ' ' + buy25 + '/' + sell25)
          continue
        }
        raise25.push(id25.replace('minecraft:', '') + ' ' + buy25 + '/' + sell25 + ' → ' + wantBuy25 + '/' + wantSell25)
        e25.sellPrice = wantSell25
        e25.buyPrice = wantBuy25
      }
    }

    // ══════════════════════════════════════════════════════════════
    // v26 (2026-12-22) — 강화 재료 5종 구매가 인하 (카탈로그 v26 · 강화 골드 1.35배 곡선)
    //   형락님: "지금도 강화하는데 너무 빡세네" ("농사로는 얼마나 걸려 강화하는데")
    //   · 강화 재료 5종('enhance')의 구매가만 인하한다 — 매입가(sellPrice) 0 은 그대로.
    //     강화석 5,000→2,500 · 마력 결정 15,000→7,500 · 성공률 보석 50,000→20,000 ·
    //     하락 방지권 80,000→30,000 · 파괴 방지석 150,000→50,000
    //   · 저장값이 v25 스냅샷 [0, oldBuy] 그대로(관리자가 손대지 않음)일 때만 바꾼다.
    //     관리자가 화면에서 직접 고친 가격은 그대로 보존한다.
    //   · shop_catalog_ver 가 이미 26 이상이면 이 블록은 다시 돌지 않는다(중복 인하 없음 · 멱등).
    // ══════════════════════════════════════════════════════════════
    var cut26 = []
    var kept26 = []
    if (ver < 26) {
      for (var p26 = 0; p26 < shop.length; p26++) {
        var e26 = shop[p26]
        var id26 = String(e26.itemId)
        var prev26 = V25_PRICE_SNAPSHOT[id26]
        if (!prev26) continue
        var row26 = catalogRowOf(id26)
        if (!row26) continue
        var sell26 = Math.floor(Number(e26.sellPrice) || 0)
        var buy26 = Math.floor(Number(e26.buyPrice) || 0)
        var wantSell26 = Math.max(0, Math.floor(Number(row26[2]) || 0))
        var wantBuy26 = Math.max(0, Math.floor(Number(row26[3]) || 0))
        if (sell26 === wantSell26 && buy26 === wantBuy26) continue
        if (sell26 !== prev26[0] || buy26 !== prev26[1]) {
          // 관리자가 직접 고친 가격 — 건드리지 않는다
          kept26.push(id26.replace('kubejs:', '') + ' ' + buy26 + '/' + sell26)
          continue
        }
        cut26.push(id26.replace('kubejs:', '') + ' ' + buy26 + ' → ' + wantBuy26)
        e26.sellPrice = wantSell26
        e26.buyPrice = wantBuy26
      }
    }

    // ══════════════════════════════════════════════════════════════
    // v27 (2026-12-24) — 초기화권 4종 복귀 (모험가 마을 잡화상인 NPC · 구매 전용)
    //   · 위 신규 품목 보충 루프(added)가 없는 초기화권 4종을 카탈로그 값으로 넣는다.
    //   · 이미 있는 초기화권은 관리자 수정본을 보존한다 (가격을 덮지 않음).
    // ══════════════════════════════════════════════════════════════
    var readdedReset = []
    var readdedPotion = 0
    if (ver < 27) {
      for (var p27 = 0; p27 < shop.length; p27++) {
        var e27 = shop[p27]
        var id27 = String(e27.itemId)
        if (String(e27.category) === 'potion' && Number(e27.buyPrice) > 0) readdedPotion++
        if (!RESET_TICKET_IDS[id27]) continue
        readdedReset.push(id27.replace('kubejs:', '') + ' ' + e27.buyPrice + '원')
      }
    }

    // ══════════════════════════════════════════════════════════════
    // v28 (2026-12-27) — 상점 매입가·구매가 전반 2배 상향 (카탈로그 v27 → v28)
    //   형락님: "상점에 판매가들 전체적으로 조금더 올려야함 낚시가 잘벌려서" → 선택 "2배 상향"
    //   · sellPrice > 0 인 품목 전부 ×2, buyPrice 도 같은 비율 ×2(장비 34종 중 기준 미달 2종만 상향).
    //   · 저장값이 V27_PRICE_SNAPSHOT 그대로(관리자가 손대지 않음)일 때만 새 가격으로 바꾼다.
    //     관리자가 화면에서 직접 고친 가격은 보존한다.
    //   · shop_catalog_ver 가 이미 28 이상이면 이 블록은 다시 돌지 않는다(중복 상향 없음 · 멱등).
    // ══════════════════════════════════════════════════════════════
    var raise28 = []
    var kept28 = []
    if (ver < 28) {
      for (var p28 = 0; p28 < shop.length; p28++) {
        var e28 = shop[p28]
        var id28 = String(e28.itemId)
        var prev28 = V27_PRICE_SNAPSHOT[id28]
        if (!prev28) continue
        var row28 = catalogRowOf(id28)
        if (!row28) continue
        var sell28 = Math.floor(Number(e28.sellPrice) || 0)
        var buy28 = Math.floor(Number(e28.buyPrice) || 0)
        var wantSell28 = Math.max(0, Math.floor(Number(row28[2]) || 0))
        var wantBuy28 = Math.max(0, Math.floor(Number(row28[3]) || 0))
        if (sell28 === wantSell28 && buy28 === wantBuy28) continue
        if (sell28 !== prev28[0] || buy28 !== prev28[1]) {
          // 관리자가 직접 고친 가격 — 건드리지 않는다
          kept28.push(id28 + ' ' + buy28 + '/' + sell28)
          continue
        }
        raise28.push(id28 + ' ' + buy28 + '/' + sell28 + ' → ' + wantBuy28 + '/' + wantSell28)
        e28.sellPrice = wantSell28
        e28.buyPrice = wantBuy28
      }
    }

    // ══════════════════════════════════════════════════════════════
    // v29 (2026-12-29) — 광물 ×10 + 농사·음식·전리품·목재 등 전 카테고리 재밸런스 (카탈로그 v28 → v29)
    //   형락님: "광물들 너무싸다 물고기벌리는시간비해서" → 약 10배 상향 · "농사하고 음식하고 상점물품들다 비교해서 해줘" / "올릴꺼올려"
    //   · 저장값이 V28_PRICE_SNAPSHOT 그대로(관리자가 손대지 않음)일 때만 새 가격으로 바꾼다.
    //     관리자가 화면에서 직접 고친 가격은 보존한다.
    //   · shop_catalog_ver 가 이미 29 이상이면 이 블록은 다시 돌지 않는다(중복 상향 없음 · 멱등).
    //   · 동적 시세 품목은 저장된 priceRate 를 50~200 범위로 다시 맞춘다(구 값이 1/10 로 남지 않게 기준가도 함께 갱신).
    // ══════════════════════════════════════════════════════════════
    var raise29 = []
    var kept29 = []
    var rateFix29 = 0
    if (ver < 29) {
      for (var p29 = 0; p29 < shop.length; p29++) {
        var e29 = shop[p29]
        var id29 = String(e29.itemId)
        var prev29 = V28_PRICE_SNAPSHOT[id29]
        if (!prev29) continue
        var row29 = catalogRowOf(id29)
        if (!row29) continue
        var sell29 = Math.floor(Number(e29.sellPrice) || 0)
        var buy29 = Math.floor(Number(e29.buyPrice) || 0)
        var wantSell29 = Math.max(0, Math.floor(Number(row29[2]) || 0))
        var wantBuy29 = Math.max(0, Math.floor(Number(row29[3]) || 0))
        var dyn29 = normalizeDynamic(e29.dynamic)
        if (sell29 !== wantSell29 || buy29 !== wantBuy29) {
          if (sell29 !== prev29[0] || buy29 !== prev29[1]) {
            // 관리자가 직접 고친 가격 — 건드리지 않는다
            kept29.push(id29 + ' ' + buy29 + '/' + sell29)
            continue
          }
          raise29.push(id29 + ' ' + buy29 + '/' + sell29 + ' → ' + wantBuy29 + '/' + wantSell29)
          e29.sellPrice = wantSell29
          e29.buyPrice = wantBuy29
        }
        if (dyn29 === 1) {
          var rate29 = clampRate(e29.priceRate)
          if (rate29 !== Number(e29.priceRate)) {
            e29.priceRate = rate29
            rateFix29++
          }
        }
      }
    }

    // ══════════════════════════════════════════════════════════════
    // v30 (2027-01-01) — 생활 상점 갑옷·방어구 품목 전부 제거 (카탈로그 v29 → v30)
    //   형락님: "생활에 갑옷 방어구 물건들 다지워"
    //   · CATALOG_TABLE 에서 이미 뺐고(신규 월드에는 처음부터 안 들어옴), 기존 월드 저장 목록에서도 지운다.
    //     대상 = REMOVED_ARMOR 27종(가죽·사슬·철·금·다이아몬드·네더라이트 각 4부위 + 방패·거북 등딱지·겉날개),
    //     isArmorLikeId(관리자가 다른 분류로 넣은 갑옷류), 분류가 'armor' 인 줄(옛 저장값이 정규화 전에 'etc' 로 바뀌어도 이름으로 걸린다).
    //   · 뺀 상품 id 번호는 다시 쓰지 않는다 (장바구니·즐겨찾기가 다른 상품을 가리키지 않게)
    //   · shop_catalog_ver 가 이미 30 이상이면 이 블록은 다시 돌지 않는다(멱등)
    // ══════════════════════════════════════════════════════════════
    var removedArmor = []
    if (ver < 30) {
      var keptRows30 = []
      var removedMaxId30 = 0
      for (var a30 = 0; a30 < shop.length; a30++) {
        var arId = String(shop[a30].itemId)
        var arCat = String(shop[a30].category)
        if (!REMOVED_ARMOR[arId] && arCat !== 'armor' && !isArmorLikeId(arId)) {
          keptRows30.push(shop[a30])
          continue
        }
        var arNum = idNum(String(shop[a30].id))
        if (arNum > removedMaxId30) removedMaxId30 = arNum
        removedArmor.push(arId.replace('minecraft:', '') + ' ' + shop[a30].buyPrice + '/' + shop[a30].sellPrice)
      }
      if (removedArmor.length > 0) shop = keptRows30
      // 뺀 상품의 id 번호는 다시 쓰지 않는다 (장바구니·즐겨찾기가 다른 상품을 가리키는 일 방지)
      if (removedMaxId30 > 0) {
        var nextNow30 = root.contains('shop_next_id') ? Number(root.getInt('shop_next_id')) : 0
        if (!(nextNow30 >= removedMaxId30)) root.putInt('shop_next_id', removedMaxId30)
      }
    }

    saveShop(server, shop)
    root.putInt(CATALOG_KEY, CATALOG_VERSION)
    console.info('[Shop] 카탈로그 v' + CATALOG_VERSION + ' 이관 완료 — 상품 ' + shop.length + '종 / 개당 전환 ' +
      unitFixed.length + '종 / 신규 ' + added.length +
      '종 / 기본 가격 갱신 ' + refreshed.length + '종 / 장비 가격 상향 ' + equipUp.length + '종 / ' +
      '날고기·날생선 제외 ' + removedMeat.length + '종 / 강화 카테고리 이동 ' + movedEnhance.length + '종 / ' +
      '빵 매입가 인하 ' + breadLowered.length + '종 / 구운 고기·생선 제외 ' + removedCooked.length +
      '종 / Create 품목 제외 ' + removedCreate.length + '종 / 식재료 판매 전용 ' + madeSellOnly.length +
      '종 / 판매 전용 매입가 보정 ' + fixedSellOnly.length + '종 / 빵 매입가 복구 ' + breadRestored.length + '종 / ' +
      '원목 구매가 상향 ' + logUp.length + '종 / 엔더 진주 판매 전용 ' + pearlSellOnly.length + '종 / ' +
      '모드 음식 판매 전용 ' + modFoodSellOnly.length + '종 / 초기화권 제외 ' + removedResetTickets.length + '종 / ' +
      'v25 매입가·구매가 5배 상향 ' + raise25.length + '종 / v25 구매 전용 전환 ' + po25.length + '종 / ' +
      'v26 강화 재료 구매가 인하 ' + cut26.length + '종 / v27 잡화 포션 ' + readdedPotion + '종 · 초기화권 ' + readdedReset.length + '종 / ' +
      'v28 매입가·구매가 2배 상향 ' + raise28.length + '종 / ' +
      'v29 전 카테고리 재밸런스 ' + raise29.length + '종 / ' +
      'v30 갑옷·방어구 제외 ' + removedArmor.length + '종' +
      (missing.length > 0 ? (' / 이 팩에 없어 건너뜀: ' + missing.join(', ')) : ''))
    if (unitFixed.length > 0) console.info('[Shop] 개당 전환 → ' + unitFixed.join(' | '))
    if (refreshed.length > 0) console.info('[Shop] 기본 가격 갱신 → ' + refreshed.join(' | '))
    if (equipUp.length > 0) console.info('[Shop] 장비 구매가 상향 → ' + equipUp.join(' | '))
    if (equipKept.length > 0) console.info('[Shop] 장비 가격은 관리자 수정본이라 그대로 둠 → ' + equipKept.join(' | '))
    if (removedMeat.length > 0) console.info('[Shop] v16 날고기·날생선 상점 제외 → ' + removedMeat.join(' | '))
    if (movedEnhance.length > 0) console.info('[Shop] v16 강화 카테고리로 이동 → ' + movedEnhance.join(' | '))
    if (breadLowered.length > 0) console.info('[Shop] v16 빵 매입가 인하(밀 3개 구매 18원 > 빵 16원) → ' + breadLowered.join(' | '))
    if (breadKept.length > 0) console.info('[Shop] v16 빵 가격은 관리자 수정본이라 그대로 둠 → ' + breadKept.join(' | '))
    if (removedCooked.length > 0) console.info('[Shop] v17 구운 고기·생선 상점 제외 → ' + removedCooked.join(' | '))
    if (removedCreate.length > 0) console.info('[Shop] v17 Create 품목 상점 제외 → ' + removedCreate.join(' | '))
    if (madeSellOnly.length > 0) console.info('[Shop] v17 식재료 판매 전용(구매 불가) → ' + madeSellOnly.join(' | '))
    if (fixedSellOnly.length > 0) console.info('[Shop] v17 판매 전용 매입가 보정 → ' + fixedSellOnly.join(' | '))
    if (keptSellOnly.length > 0) console.info('[Shop] v17 식재료 가격은 관리자 수정본이라 그대로 둠 → ' + keptSellOnly.join(' | '))
    if (breadRestored.length > 0) console.info('[Shop] v17 빵 매입가 복구(판매 전용 재료) → ' + breadRestored.join(' | '))
    if (breadKept17.length > 0) console.info('[Shop] v17 빵 가격은 관리자 수정본이라 그대로 둠 → ' + breadKept17.join(' | '))
    if (logUp.length > 0) console.info('[Shop] v19 원목 구매가 상향(기계톱 판자 차익 차단) → ' + logUp.join(' | '))
    if (logKept.length > 0) console.info('[Shop] v19 원목 가격은 관리자 수정본이라 그대로 둠 → ' + logKept.join(' | '))
    if (pearlSellOnly.length > 0) console.info('[Shop] v20 엔더 진주 판매 전용(구매 불가) → ' + pearlSellOnly.join(' | '))
    if (fixedPearl.length > 0) console.info('[Shop] v20 엔더 진주 매입가 보정 → ' + fixedPearl.join(' | '))
    if (modFoodSellOnly.length > 0) {
      var mfHead = modFoodSellOnly.slice(0, 10).join(' | ')
      var mfTail = modFoodSellOnly.length > 10 ? (' … 외 ' + (modFoodSellOnly.length - 10) + '종') : ''
      console.info('[Shop] v21 모드 음식 판매 전용(구매 불가) ' + modFoodSellOnly.length + '종 → ' + mfHead + mfTail)
    }
    if (fixedModFood.length > 0) console.info('[Shop] v21 모드 음식 매입가 보정 → ' + fixedModFood.join(' | '))
    if (removedResetTickets.length > 0) console.info('[Shop] v24 초기화권 상점 제외 → ' + removedResetTickets.join(' | '))
    if (raise25.length > 0) {
      var r25Head = raise25.slice(0, 12).join(' | ')
      var r25Tail = raise25.length > 12 ? (' … 외 ' + (raise25.length - 12) + '종') : ''
      console.info('[Shop] v25 매입가·구매가 5배 상향 ' + raise25.length + '종 → ' + r25Head + r25Tail)
    }
    if (kept25.length > 0) {
      var k25Head = kept25.slice(0, 12).join(' | ')
      var k25Tail = kept25.length > 12 ? (' … 외 ' + (kept25.length - 12) + '종') : ''
      console.info('[Shop] v25 가격은 관리자 수정본이라 그대로 둠 ' + kept25.length + '종 → ' + k25Head + k25Tail)
    }
    if (po25.length > 0) console.info('[Shop] v25 촉매 차익 차단 → 구매 전용 전환 → ' + po25.join(' | '))
    if (cut26.length > 0) console.info('[Shop] v26 강화 재료 구매가 인하 → ' + cut26.join(' | '))
    if (kept26.length > 0) console.info('[Shop] v26 강화 재료 가격은 관리자 수정본이라 그대로 둠 → ' + kept26.join(' | '))
    if (readdedReset.length > 0) console.info('[Shop] v27 초기화권 4종(잡화상인 NPC · 구매 전용) → ' + readdedReset.join(' | '))
    if (readdedPotion > 0) console.info('[Shop] v27 잡화상인 NPC 포션 ' + readdedPotion + '종 판매')
    if (raise28.length > 0) {
      var r28Head = raise28.slice(0, 12).join(' | ')
      var r28Tail = raise28.length > 12 ? (' … 외 ' + (raise28.length - 12) + '종') : ''
      console.info('[Shop] v28 매입가·구매가 2배 상향 ' + raise28.length + '종 → ' + r28Head + r28Tail)
    }
    if (kept28.length > 0) {
      var k28Head = kept28.slice(0, 12).join(' | ')
      var k28Tail = kept28.length > 12 ? (' … 외 ' + (kept28.length - 12) + '종') : ''
      console.info('[Shop] v28 가격은 관리자 수정본이라 그대로 둠 ' + kept28.length + '종 → ' + k28Head + k28Tail)
    }
    if (raise29.length > 0) {
      var r29Head = raise29.slice(0, 12).join(' | ')
      var r29Tail = raise29.length > 12 ? (' … 외 ' + (raise29.length - 12) + '종') : ''
      console.info('[Shop] v29 전 카테고리 재밸런스(광물 ×10 · 음식·전리품·목재·파생 블록) ' + raise29.length + '종 → ' + r29Head + r29Tail)
    }
    if (kept29.length > 0) {
      var k29Head = kept29.slice(0, 12).join(' | ')
      var k29Tail = kept29.length > 12 ? (' … 외 ' + (kept29.length - 12) + '종') : ''
      console.info('[Shop] v29 가격은 관리자 수정본이라 그대로 둠 ' + kept29.length + '종 → ' + k29Head + k29Tail)
    }
    if (rateFix29 > 0) console.info('[Shop] v29 동적 시세 priceRate 50~200 재클램프 ' + rateFix29 + '종')
    if (removedArmor.length > 0) console.info('[Shop] v30 갑옷·방어구 상점 제외 ' + removedArmor.length + '종 → ' + removedArmor.join(' | '))
    // 이관이 끝난 뒤 가격 위생(사서 되팔기·같은 품목 두 줄) 검사 결과를 로그로 남긴다
    var audit = auditShopPrices(shop)
    if (audit.length > 0) console.warn('[Shop] 가격 점검에서 확인이 필요한 품목: ' + audit.join(' | '))
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // v15 — 가격 위생 점검(복사성 무한 돈 벌기 방지)
  //   1) 같은 품목: 최고 시세(200%)·숙련 보너스 최대 150%(v25) 로 팔아도 최저 시세(50%) 구매가보다 싸야 한다
  //      → 한 상품을 사서 되팔거나, 같은 itemId 가 두 줄로 등록될 때 생기는 차익 차단
  //   2) 1:N 조합 차익 (블록 → 주괴 9, 양털 → 실 4, 유리 → 유리판 16 등)
  //      → 한 개를 사서 N개로 불려 팔 때 이득이 없어야 한다
  //   위반이 있으면 사람이 읽을 수 있는 줄을 돌려준다 (가격을 강제로 고치지는 않는다 — 관리자 선택)
  // ══════════════════════════════════════════════════════════════
  // v19: 원목→판자는 조합대 4개가 아니라 Create 기계톱 최대 6개 기준으로 검사한다.
  var SPLIT_RECIPES = [
    ['minecraft:oak_log', 'minecraft:oak_planks', 6],
    ['minecraft:spruce_log', 'minecraft:spruce_planks', 6],
    ['minecraft:birch_log', 'minecraft:birch_planks', 6],
    ['minecraft:jungle_log', 'minecraft:jungle_planks', 6],
    ['minecraft:acacia_log', 'minecraft:acacia_planks', 6],
    ['minecraft:dark_oak_log', 'minecraft:dark_oak_planks', 6],
    ['minecraft:cherry_log', 'minecraft:cherry_planks', 6],
    ['minecraft:mangrove_log', 'minecraft:mangrove_planks', 6],
    // v25: Create 양털 분쇄 = 실 2개 확정 + 1개 50% (최대 3개). 예전 4개 기준은 실제 산출보다 많았다
    ['minecraft:white_wool', 'minecraft:string', 3],
    ['minecraft:glass', 'minecraft:glass_pane', 16],
    // v25: 전수 레시피 검사(생활 숙련 150%)에서 차익이 나던 1:1 변환들 — 원료 구매가를 올려 차단
    ['minecraft:sand', 'minecraft:soul_sand', 1],
    ['minecraft:red_sand', 'minecraft:soul_sand', 1],
    ['minecraft:cobblestone', 'minecraft:stone', 1],
    ['minecraft:cobblestone', 'minecraft:end_stone', 1],
    ['minecraft:stone', 'minecraft:stone_bricks', 1],
    ['minecraft:stone', 'minecraft:chiseled_stone_bricks', 1],
    ['minecraft:cobbled_deepslate', 'minecraft:deepslate_bricks', 1],
    ['minecraft:cobbled_deepslate', 'minecraft:deepslate_tiles', 1],
    ['minecraft:deepslate_bricks', 'minecraft:deepslate_tiles', 1],
    ['minecraft:tuff', 'minecraft:tuff_bricks', 1],
    ['minecraft:tuff', 'minecraft:chiseled_tuff', 1],
    ['minecraft:magma_block', 'minecraft:obsidian', 1],
    ['minecraft:iron_block', 'minecraft:iron_ingot', 9],
    ['minecraft:gold_block', 'minecraft:gold_ingot', 9],
    ['minecraft:copper_block', 'minecraft:copper_ingot', 9],
    ['minecraft:diamond_block', 'minecraft:diamond', 9],
    ['minecraft:emerald_block', 'minecraft:emerald', 9],
    ['minecraft:lapis_block', 'minecraft:lapis_lazuli', 9],
    ['minecraft:coal_block', 'minecraft:coal', 9],
    ['minecraft:redstone_block', 'minecraft:redstone', 9],
    ['minecraft:netherite_block', 'minecraft:netherite_ingot', 9],
    ['minecraft:gold_ingot', 'minecraft:gold_nugget', 9],
    ['minecraft:quartz_block', 'minecraft:quartz', 4],
    ['minecraft:dried_kelp_block', 'minecraft:dried_kelp', 9],
    ['minecraft:honey_block', 'minecraft:honey_bottle', 4]
  ]

  // v25 — 생활 숙련 판매 보너스 최대치(150%). Life_Shared sellBonusPct 최대 +50%(총합 500),
  //   Shop_Server LIFE_PCT_MAX = 150 이 실제 상한이다(예전 상수 1.05 는 옛 상한 기준이라 실제보다 낮았다).
  //   실제 입금은 floor(개당매입가 x lifePct / 100) 이므로 최대 배율 1.5 로 가격 감사를 맞춘다.
  var SELL_BONUS_MAX = 1.5

  // v16 — 가공(제작) 차익 점검표: [결과물, [[재료, 개수], ...]] → 결과물 1개
  //   재료를 상점에서 사서 만들어 되팔 때 이득이 남으면 안 된다.
  //   v17 부터 밀·감자·당근 같은 식재료는 판매 전용(구매가 0)이라 이 조합은 검사에서 자동으로 빠진다
  //   (재료를 살 수 없으면 가공 차익이 생기지 않는다) — 표는 남겨 두고 경고만 뜨지 않게 한다.
  var CRAFT_RECIPES = [
    // 빵 = 밀 3 (v17: 밀 구매가 0 = 살 수 없음 → 이득 없음. 빵 매입가는 30 으로 복구)
    ['minecraft:bread', [['minecraft:wheat', 3]]],
    // v25: 150% 숙련에서 차익이 나던 장비 제작 5종 — 원료 구매가를 올려 차단
    //   (v30: 이 갑옷 5종은 생활 상점에서 빠졌으므로 아래 검사에서 자동으로 건너뛴다 — byItem[결과물] 없음)
    ['minecraft:leather_helmet', [['minecraft:leather', 5]]],
    ['minecraft:leather_chestplate', [['minecraft:leather', 8]]],
    ['minecraft:leather_leggings', [['minecraft:leather', 7]]],
    ['minecraft:leather_boots', [['minecraft:leather', 4]]],
    ['minecraft:turtle_helmet', [['minecraft:turtle_scute', 5]]]
  ]

  function auditShopPrices(list) {
    var out = []
    var byItem = {}
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      var id = String(e.itemId)
      var buyBase = Math.max(0, Math.floor(Number(e.buyPrice) || 0))
      var sellBase = Math.max(0, Math.floor(Number(e.sellPrice) || 0))
      var buyMin = -1
      var sellMax = 0
      var bad = false
      // 실제로 붙을 수 있는 시세에서 역전을 본다 — 동적 상품은 50~200% 전부,
      // 고정가 상품은 지금 시세만 (고정가 100/95 를 50% 반올림으로 막지 않기 위해.
      // 시세를 바꾸는 수정은 그 시세 기준으로 다시 검사된다)
      var rateFrom = normalizeDynamic(e.dynamic) === 1 ? RATE_MIN : clampRate(e.priceRate)
      var rateTo = normalizeDynamic(e.dynamic) === 1 ? RATE_MAX : clampRate(e.priceRate)
      for (var r = rateFrom; r <= rateTo; r++) {
        var buyEff = appliedPrice(buyBase, r)
        var sellEff = Math.floor(appliedPrice(sellBase, r) * SELL_BONUS_MAX)
        if (buyEff > 0 && (buyMin < 0 || buyEff < buyMin)) buyMin = buyEff
        if (sellEff > sellMax) sellMax = sellEff
        if (buyEff > 0 && sellEff >= buyEff && !bad) {
          bad = true
          out.push(id + ' 같은 품목 안에서 매입가 >= 판매가 (시세 ' + r + '%: ' + sellEff + '/' + buyEff + ')')
        }
      }
      // v17 — 구매가 0 인 품목은 '판매 전용'. 역전 검사는 구매가 > 0 인 품목에만 적용되고(위 buyEff > 0),
      //   판매 전용은 매입가가 있어야 의미가 있다(둘 다 0 이면 상점에서 할 수 있는 일이 없는 줄)
      if (buyBase === 0 && sellBase <= 0) out.push(id + ' 구매·매입 둘 다 0 — 팔 수도 살 수도 없는 줄입니다')
      if (!byItem[id]) byItem[id] = { buyMin: -1, sellMax: 0, rows: 0 }
      var rec = byItem[id]
      rec.rows++
      if (buyMin >= 0 && (rec.buyMin < 0 || buyMin < rec.buyMin)) rec.buyMin = buyMin
      if (sellMax > rec.sellMax) rec.sellMax = sellMax
    }
    // 같은 itemId 가 두 줄 이상일 때: 싼 줄에서 사서 비싼 줄에 팔면 돈이 늘어난다
    for (var k in byItem) {
      var rc = byItem[k]
      if (rc.rows > 1 && rc.buyMin >= 0 && rc.sellMax >= rc.buyMin) {
        out.push(k + ' 같은 품목 ' + rc.rows + '줄: 최고 매입 ' + rc.sellMax + ' >= 최저 구매 ' + rc.buyMin)
      }
    }
    // 동적 시세 펌프 — 단계 적용(steppedTotal)을 해도 매입/구매 비율이 높으면
    // (예: 구매 100 / 매입 95) 대량 구매로 시세를 끌어올린 뒤 되팔아 이득이 난다.
    // 시작 시세·수량 표본으로 사서 되팔기 / 팔고 되사기 두 방향을 시뮬레이션한다.
    for (var di = 0; di < list.length; di++) {
      var de = list[di]
      if (normalizeDynamic(de.dynamic) !== 1) continue
      var dBuy = Math.max(0, Math.floor(Number(de.buyPrice) || 0))
      var dSell = Math.max(0, Math.floor(Number(de.sellPrice) || 0))
      if (dBuy <= 0 || dSell <= 0) continue
      var pumpProfit = 0
      var pumpNote = ''
      var starts = [50, 75, 100, 125, 150, 175, 200]
      var qtys = [10, 25, 50, 75, 100]
      for (var ds = 0; ds < starts.length && pumpProfit <= 0; ds++) {
        for (var dq = 0; dq < qtys.length && pumpProfit <= 0; dq++) {
          var q = qtys[dq]
          var sim = { dynamic: 1, priceRate: starts[ds] }
          // 사서 되팔기: 구매로 시세가 오른 뒤 판매
          var buyCost = steppedTotal(sim, dBuy, q, 1)
          var rateUp = clampRate(starts[ds] + RATE_STEP * q)
          var sellGain = Math.floor(steppedTotal({ dynamic: 1, priceRate: rateUp }, dSell, q, -1) * SELL_BONUS_MAX)
          if (sellGain > buyCost) {
            pumpProfit = sellGain - buyCost
            pumpNote = '시세 ' + starts[ds] + '%에서 ' + q + '개 사서 되팔면 +' + pumpProfit + '원'
            break
          }
          // 팔고 되사기: 판매로 시세가 내린 뒤 재구매
          var sellFirst = Math.floor(steppedTotal(sim, dSell, q, -1) * SELL_BONUS_MAX)
          var rateDown = clampRate(starts[ds] - RATE_STEP * q)
          var buyBack = steppedTotal({ dynamic: 1, priceRate: rateDown }, dBuy, q, 1)
          if (sellFirst > buyBack) {
            pumpProfit = sellFirst - buyBack
            pumpNote = '시세 ' + starts[ds] + '%에서 ' + q + '개 팔고 되사면 +' + pumpProfit + '원'
          }
        }
      }
      if (pumpProfit > 0) {
        out.push(String(de.itemId) + ' 동적 시세 펌프 차익 (' + pumpNote + ', 구매 ' + dBuy + ' / 매입 ' + dSell + ')')
      }
    }
    // 1:N 분해 차익 — 기준가(100%) + 숙련 보너스 최대치에서도 본전을 넘지 않아야 한다
    //   (1개를 사는 값과 N개를 파는 값을 같은 기준가로 비교한다)
    for (var s = 0; s < SPLIT_RECIPES.length; s++) {
      var inId = String(SPLIT_RECIPES[s][0])
      var outId = String(SPLIT_RECIPES[s][1])
      var cnt = Math.max(1, Math.floor(Number(SPLIT_RECIPES[s][2]) || 1))
      if (!byItem[inId] || !byItem[outId]) continue
      var buyIn = 0
      var sellUnit = 0
      for (var t = 0; t < list.length; t++) {
        var it = String(list[t].itemId)
        if (it === inId) {
          var bv = appliedPrice(Math.max(0, Math.floor(Number(list[t].buyPrice) || 0)), 100)
          if (buyIn === 0 || (bv > 0 && bv < buyIn)) buyIn = bv
        } else if (it === outId) {
          var sv = appliedPrice(Math.max(0, Math.floor(Number(list[t].sellPrice) || 0)), 100)
          if (sv > sellUnit) sellUnit = sv
        }
      }
      if (buyIn <= 0) continue
      var gain = Math.floor(sellUnit * cnt * SELL_BONUS_MAX)
      if (gain > buyIn) {
        out.push(inId + '(' + buyIn + ') → ' + outId + ' x' + cnt + ' 매입 ' + gain + ' — 1:N 차익')
      }
    }
    // v16 — 가공(제작) 차익: 재료를 상점에서 사서 만들어 되팔면 손해거나 본전이어야 한다
    //   (밀 3 → 빵: 3 × 6 = 18원, 빵 매입 16원 → 2원 손해)
    for (var c = 0; c < CRAFT_RECIPES.length; c++) {
      var outItemId = String(CRAFT_RECIPES[c][0])
      var ins = CRAFT_RECIPES[c][1]
      if (!byItem[outItemId]) continue
      var cost = 0
      var missingIn = false
      for (var ci = 0; ci < ins.length; ci++) {
        var inItemId = String(ins[ci][0])
        var inQty = Math.max(1, Math.floor(Number(ins[ci][1]) || 1))
        if (!byItem[inItemId]) { missingIn = true; break }
        var cheap = -1
        for (var ct = 0; ct < list.length; ct++) {
          if (String(list[ct].itemId) !== inItemId) continue
          var cbv = appliedPrice(Math.max(0, Math.floor(Number(list[ct].buyPrice) || 0)), 100)
          if (cbv > 0 && (cheap < 0 || cbv < cheap)) cheap = cbv
        }
        if (cheap <= 0) { missingIn = true; break }
        cost += cheap * inQty
      }
      // 재료를 상점에서 살 수 없으면(매입 불가) 가공 차익이 생길 수 없다
      if (missingIn || cost <= 0) continue
      var outSell = 0
      for (var ot = 0; ot < list.length; ot++) {
        if (String(list[ot].itemId) !== outItemId) continue
        var osv = appliedPrice(Math.max(0, Math.floor(Number(list[ot].sellPrice) || 0)), 100)
        if (osv > outSell) outSell = osv
      }
      var outGain = Math.floor(outSell * SELL_BONUS_MAX)
      if (outGain >= cost) {
        out.push('재료 구매 ' + cost + ' → ' + outItemId + ' 매입 ' + outGain + ' — 가공 차익')
      }
    }
    return out
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      // 저장 전에 예외가 나면 메모리 캐시가 저장본과 어긋날 수 있어 다음 로드에서 다시 읽는다
      SHOP_CACHE.ready = false
      console.error('[Shop] ' + label + ': ' + e)
    }
    return undefined
  }

  // NBT StringTag 따옴표 문제 없이 안전하게 문자열/숫자 읽기
  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e) {}
    var s = String(data[key] || '')
    if (s.length >= 2 && s.charAt(0) === '\"' && s.charAt(s.length - 1) === '\"') {
      s = s.substring(1, s.length - 1)
    }
    return s
  }

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try {
      if (typeof data.contains === 'function' && data.contains(key)) {
        return Number(data.getDouble(key))
      }
    } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  // 클라이언트가 보낸 값에 그 키가 실제로 들어 있는지 (빈 문자열과 "안 보냄" 을 구별)
  function hasKey(data, key) {
    if (!data) return false
    try {
      if (typeof data.contains === 'function') return Boolean(data.contains(key))
    } catch (e) {}
    try { return data[key] !== undefined && data[key] !== null } catch (e2) {}
    return false
  }

  function flattenStr(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    if (s.indexOf('\n') < 0 && s.indexOf('\r') < 0) return s
    // 행 방지: 글자 단위 문자열 누적은 Rhino ConsString 평탄화가 반복돼
    // 큰 문자열에서 제곱 시간으로 느려진다. 배열에 모아 join 한다.
    var out = []
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      out.push((ch === '\n' || ch === '\r') ? ' ' : ch)
    }
    return out.join('')
  }

  // ── 텍스트 필드 이스케이프 ────────────────────────────────
  // shopText 는 '|' 와 '\n' 으로 필드를 나누므로, 컴포넌트 문자열에 그 글자가 들어가도
  // 파싱이 깨지지 않게 ASCII 안전 형태로 바꾼다 (역변환 가능).
  function escapeField(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    // 행 방지: 이스케이프할 글자가 없는 흔한 경우는 정규식 판정(Java 엔진) 한 번으로 끝낸다.
    //   아이템 컴포넌트 문자열이 수십 KB 인 품목이 여럿이면 글자 단위 루프가 그대로 비용이 된다.
    if (!/[%|\n\r\x00-\x1F\x80-\uFFFF]/.test(s)) return s
    // 행 방지: 글자 단위 문자열 누적 대신 배열 join (ConsString 평탄화 반복 방지).
    // charCodeAt 은 Rhino 에서 Character 를 돌려줘 toString(16) 이 깨지므로 codePointAt 사용.
    var out = []
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      var c = s.codePointAt(i)
      if (ch === '%') out.push('%25')
      else if (ch === '|') out.push('%7C')
      else if (ch === '\n') out.push('%0A')
      else if (ch === '\r') out.push('%0D')
      else if (c < 32 || c > 126) {
        var h = c.toString(16)
        while (h.length < 4) h = '0' + h
        out.push('%u' + h)
      } else {
        out.push(ch)
      }
    }
    return out.join('')
  }

  // ── 인챈트·커스텀 데이터(1.21.1 data components) ──────────
  function readComponents(stack) {
    if (!stack) return ''
    var s = ''
    try {
      var v = stack.componentString
      if (typeof v === 'function') {
        try { v = stack.componentString() } catch (e2) { v = null }
      }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e) {}
    if (!s || s === '[]') s = compsFromItemString(stack)
    if (!s || s === '[]') return ''
    return s
  }

  function bracketPart(t) {
    var s = String(t === undefined || t === null ? '' : t)
    var idx = s.indexOf('[')
    if (idx <= 0) return ''
    if (s.charAt(s.length - 1) !== ']') return ''
    if (s.substring(0, idx).indexOf(':') < 0) return ''
    return s.substring(idx)
  }

  function compsFromItemString(stack) {
    var t = ''
    try { t = String(stack.toItemString()) } catch (e) { t = '' }
    var part = bracketPart(t)
    if (part) return part
    try { part = bracketPart(String(stack)) } catch (e2) { part = '' }
    return part
  }

  // 대괄호/중괄호/따옴표 안쪽을 건너뛰고 최상위 구분자로만 나눈다.
  // 행 방지: 글자 단위 누적(cur += ch) 대신 구간 substring 으로 잘라낸다.
  function splitTopLevel(s, sep) {
    var out = []
    var depth = 0
    var inStr = false
    var escCh = false
    var start = 0
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (inStr) {
        if (escCh) escCh = false
        else if (ch === '\\') escCh = true
        else if (ch === '"') inStr = false
        continue
      }
      if (ch === '"') { inStr = true; continue }
      if (ch === '[' || ch === '{' || ch === '(') { depth++; continue }
      if (ch === ']' || ch === '}' || ch === ')') { depth--; continue }
      if (ch === sep && depth === 0) { out.push(s.substring(start, i)); start = i + 1 }
    }
    if (start < s.length || out.length > 0) out.push(s.substring(start))
    return out
  }

  // 컴포넌트 문자열의 순서 차이를 없앤 비교용 키
  function compsKey(comps) {
    var s = String(comps === undefined || comps === null ? '' : comps)
    if (!s || s === '[]') return ''
    if (s.charAt(0) === '[' && s.charAt(s.length - 1) === ']') s = s.substring(1, s.length - 1)
    var parts = splitTopLevel(s, ',')
    var norm = []
    for (var i = 0; i < parts.length; i++) {
      var t = String(parts[i]).trim()
      if (t) norm.push(t)
    }
    norm.sort()
    return norm.join('\u00a7')
  }

  function sameItemEntry(stack, entry) {
    if (!stack || stack.isEmpty()) return false
    if (String(stack.id) !== String(entry.itemId)) return false
    var want = String(entry.componentsStr === undefined || entry.componentsStr === null ? '' : entry.componentsStr)
    // 컴포넌트가 없는 일반 상품은 예전처럼 아이템 ID 로만 비교한다.
    if (!want) return true
    return compsKey(readComponents(stack)) === compsKey(want)
  }

  // ── 아이템 ID 존재 검사 (2026-12-15) ─────────────────────────────
  //   Item.of('없는:아이디') 는 KubeJS 안에서 KubeRuntimeException 을 던지는데,
  //   이 예외는 이 Rhino 빌드에서 **JS try/catch 로 잡히지 않는다**
  //   (로그: server_scripts:Shop_Server_v12.js#1790: Error in 'ServerEvents.tick' /
  //     'NetworkEvents.dataReceived' / '/상점' — Failed to read item stack ...)
  //   → 그래서 Item.of 를 부르기 **전에** 레지스트리 목록으로 먼저 거른다.
  //     목록은 한 번만 만들어 캐시한다 (Item.getTypeList = 게임 안 모든 아이템 ID).
  var ITEM_ID_SET = null
  var ITEM_ID_SET_TRIED = false
  var ITEM_ID_SET_SIZE = 0
  var ITEM_ID_SET_RETRY_AT = 0
  var MISSING_ID_WARNED = {}
  // 바닐라 아이템만 해도 1,000종이 넘는다. 이보다 적게 읽히면 레지스트리가
  // 아직 준비되지 않았거나 읽기에 실패한 것으로 보고 '없는 ID' 판정을 하지 않는다.
  var ITEM_ID_SET_MIN = 100

  // 목록을 정상으로 읽었을 때만 집합을 돌려준다. 비었거나 너무 적으면 null
  // (= 판정 불가). 예전에는 빈 목록을 정상으로 캐시해 purgeInvalidShop 이
  // 전 품목을 '없는 ID'로 지우고 저장까지 했다.
  function itemIdSet() {
    if (ITEM_ID_SET_TRIED && ITEM_ID_SET) return ITEM_ID_SET
    var now = 0
    try { now = Number(Date.now()) } catch (eNow) { now = 0 }
    if (ITEM_ID_SET_TRIED && !ITEM_ID_SET && now > 0 && now < ITEM_ID_SET_RETRY_AT) return null
    ITEM_ID_SET_TRIED = true
    var set = {}
    var n = 0
    try {
      var list = Item.getTypeList()
      try { n = list.size() } catch (eSize) { n = 0 }
      for (var i = 0; i < n; i++) {
        var one = list.get(i)
        if (one !== null && one !== undefined) set[String(one)] = 1
      }
    } catch (eList) {
      ITEM_ID_SET = null
      ITEM_ID_SET_SIZE = 0
      ITEM_ID_SET_RETRY_AT = now + 60000
      console.warn('[Shop] 아이템 ID 목록을 읽지 못했습니다 — 존재 검사를 건너뜁니다: ' + eList)
      return null
    }
    var size = 0
    for (var k in set) size++
    if (size < ITEM_ID_SET_MIN) {
      ITEM_ID_SET = null
      ITEM_ID_SET_SIZE = size
      ITEM_ID_SET_RETRY_AT = now + 60000
      console.warn('[Shop] 아이템 ID 목록이 비정상적으로 적습니다(' + size + '종) — 존재 검사를 건너뜁니다.')
      return null
    }
    ITEM_ID_SET = set
    ITEM_ID_SET_SIZE = size
    return set
  }

  function itemIdExists(itemId) {
    var set = itemIdSet()
    if (!set) return true // 목록을 못 얻으면 판단을 Item.of 에 맡긴다(예전 동작)
    return set[String(itemId)] === 1
  }

  function warnMissingId(itemId) {
    var id = String(itemId)
    if (MISSING_ID_WARNED[id]) return
    MISSING_ID_WARNED[id] = true
    console.warn('[Shop] 이 팩에 없는 아이템 ID 입니다 — 이 품목은 건너뜁니다: ' + id)
  }

  function makeStack(itemId, count, componentsStr) {
    var id = String(itemId)
    var n = Math.max(1, Math.floor(Number(count) || 1))
    var comps = String(componentsStr === undefined || componentsStr === null ? '' : componentsStr)
    var st = null
    // 존재하지 않는 ID 는 Item.of 를 부르지 않는다 (부르면 예외가 try/catch 를 뚫고 나온다)
    if (!itemIdExists(id)) {
      warnMissingId(id)
      return null
    }
    if (comps && comps !== '[]') {
      try { st = Item.of(id + comps) } catch (e) { st = null }
      if (!st || st.isEmpty()) return null
    } else {
      try { st = Item.of(id) } catch (e2) { st = null }
    }
    if (st && !st.isEmpty()) {
      try { st.setCount(n) } catch (e3) {}
      return st
    }
    return null
  }

  function entryDisplayName(entry, stack) {
    var name = ''
    try {
      if (stack && !stack.isEmpty()) name = flattenStr(stack.getHoverName().getString())
    } catch (e) {}
    if (!name) name = String(entry.itemId)
    if (entry.componentsStr) name = name + ' ✦'
    return name
  }

  // 거래기록 라벨: 서버 호버명은 영어라 그대로 저장하면 기록이 영어로 보인다.
  // 커스텀 이름이 붙은 상품만 이름을 남기고, 일반 상품은 비워 둔다
  // (클라이언트가 itemId 로 한글 이름을 조회한다). 컴포넌트 상품은 ✦ 만 남긴다.
  function logLabelOf(entry, stack) {
    var comps = String((entry && entry.componentsStr) || '')
    if (comps.indexOf('custom_name') >= 0 || comps.indexOf('item_name') >= 0) {
      return entryDisplayName(entry, stack)
    }
    return comps ? '✦' : ''
  }

  function isOp(p) { return p.hasPermissions(CONFIG.OP_LEVEL) }

  // ── 점검 모드 (/상점 점검 토글) ──────────────────────────────
  function isShopMaintenance(server) {
    try { return Boolean(server.persistentData.getBoolean(MAINTENANCE_KEY)) }
    catch (e) { return false }
  }
  function setShopMaintenance(server, on) {
    server.persistentData.putBoolean(MAINTENANCE_KEY, Boolean(on))
    return Boolean(on)
  }
  // 점검 중이고 비OP면 채팅 안내 후 true (호출측은 즉시 return). OP는 점검 중에도 이용 가능.
  function blockIfMaintenance(server, p) {
    if (!isShopMaintenance(server) || isOp(p)) return false
    njTell(p, '[상점] 현재 점검 중입니다. 잠시 후 다시 이용해 주세요.')
    return true
  }

  function pad2(n) {
    var v = Math.floor(Number(n) || 0)
    return v < 10 ? ('0' + v) : String(v)
  }

  // MM-DD HH:mm:ss (서버 로컬 시각)
  function nowStamp() {
    try {
      var d = new Date()
      return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds())
    } catch (e) {
      return '--:--:--'
    }
  }

  function playerName(p) {
    try { if (p.username) return String(p.username) } catch (e) {}
    try { return String(p.getName().getString()) } catch (e2) {}
    return '?'
  }

  // ── v7: 시세·배지 정규화 ─────────────────────────────────
  function clampRate(raw) {
    var n = Math.round(Number(raw))
    if (isNaN(n)) return 100
    if (n < RATE_MIN) n = RATE_MIN
    if (n > RATE_MAX) n = RATE_MAX
    return n
  }

  function normalizeDynamic(raw) {
    return Math.floor(Number(raw)) === 1 ? 1 : 0
  }

  // v9: 지난 1시간 거래량은 음수·거대값이 되지 않게 자른다
  function clampVolume(raw) {
    var n = Math.floor(Number(raw) || 0)
    if (isNaN(n) || n < 0) return 0
    if (n > MARKET_MAX_VOLUME) return MARKET_MAX_VOLUME
    return n
  }

  function normalizeBadge(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw).toLowerCase()
    if (s === 'hot' || s === '인기') return 'hot'
    if (s === 'pick' || s === '추천') return 'pick'
    return ''
  }

  function badgeLabel(badge) {
    if (badge === 'hot') return '인기'
    if (badge === 'pick') return '추천'
    return ''
  }

  // 실제 적용 가격: buyPrice > 0 ? max(1, round(buyPrice * priceRate / 100)) : 0
  function appliedPrice(raw, rate) {
    var p = Math.floor(Number(raw) || 0)
    if (p <= 0) return 0
    return Math.max(1, Math.round(p * clampRate(rate) / 100))
  }

  // v19 — 동적 시세 단계 적용 총액 (시세 펌프 차단)
  //   예전: 수량 전체에 거래 전 시세 적용 → 50개 사면 시세가 100→200%로 뛰고
  //         되팔 때 전량 200% 매입이라 한 바퀴 +5% (매입/구매 0.5 x 시세 2배 x 숙련 105%).
  //   지금: i번째 개(0부터)는 시세 (현재 + dir x RATE_STEP x i)% 로 계산한다.
  //         구매 dir=+1, 판매 dir=-1. 고정가 상품은 예전과 같은 단가 x 수량.
  //   검증: 시세 100%에서 50개 구매 = 시세 100,102,...,198% 합산(평균 149%),
  //         직후 50개 판매 = 200,198,...,102% 합산(평균 151%)에 매입/구매 최대 0.5와
  //         숙련 105%를 곱해도 구매 총액의 약 53%만 회수된다 — 반복해도 돈이 늘지 않는다.
  function steppedTotal(entry, basePrice, qty, dir) {
    var q = Math.max(0, Math.floor(Number(qty) || 0))
    if (q < 1) return 0
    if (!entry || entry.dynamic !== 1) return appliedPrice(basePrice, entry ? entry.priceRate : 100) * q
    var rate0 = clampRate(entry.priceRate)
    var sum = 0
    for (var i = 0; i < q; i++) {
      sum += appliedPrice(basePrice, rate0 + dir * RATE_STEP * i)
    }
    return sum
  }

  // ── 감사 수정: 가격 역전 금지 + 판매전용 판정 ─────────────────────
  // v25: 숙련 보너스 최대 150% 로 팔아도 구매가보다 싸야 한다: 매입 x 1.50 < 구매.
  // (구매 100 / 매입 67 은 67 x 1.5 = 100.5 라 사서 되파는 무한 루프였다)
  function maxSellPriceFor(buyPrice) {
    var buy = Math.floor(Number(buyPrice) || 0)
    if (!(buy > 0)) return 0
    return Math.max(0, Math.floor((buy * 100 - 1) / 150))
  }

  function pricePairOk(buyPrice, sellPrice) {
    var buy = Math.floor(Number(buyPrice) || 0)
    var sell = Math.floor(Number(sellPrice) || 0)
    if (buy <= 0 || sell <= 0) return true
    return sell * 150 < buy * 100
  }

  function clampPrice(raw) {
    var n = Math.floor(Number(raw) || 0)
    if (!isFinite(n) || n < 0) return 0
    if (n > PRICE_MAX) return PRICE_MAX
    return n
  }

  // 판매전용(구매 불가) 규칙 품목인가 — 저장된 구매가와 무관하게 거래 시점에 막는다.
  // 식재료 21종 · 광물 28종 · 엔더 진주 · 모드 음식(씨앗 2종 제외).
  function isSellOnlyItem(itemId, category) {
    var id = String(itemId)
    if (isPurchaseOnlyItem(id)) return false  // v25: 부싯돌·소금은 판매 전용이 아니라 구매 전용
    if (SELL_ONLY_PREV[id]) return true
    if (SELL_ONLY_MINERAL[id]) return true
    if (SELL_ONLY_PEARL[id]) return true
    if (isSellOnlyModFood(id, category)) return true
    return false
  }

  function isSellOnlyEntry(entry) {
    return entry ? isSellOnlyItem(entry.itemId, entry.category) : false
  }

  // 저장 목록/복원 목록의 가격 규칙을 강제한다. 바꾼 내용을 문자열 목록으로 돌려준다.
  //   · 판매전용 구매가 → 0 (옛 백업의 엔더 진주 구매가 부활 방지)
  //   · 역전 가격 → 매입가를 허용 최대치로 내림
  //   · splitFix=true(백업 복원)면 1:N 분해 차익 입력품 구매가를 차익+1 로 올림
  //     (옛 백업의 원목 8원 → 기계톱 판자 6개 매입 12원보다 비싸게)
  function sanitizeShopPrices(list, splitFix) {
    var changes = []
    if (!list) return changes
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      var buy = clampPrice(e.buyPrice)
      var sell = clampPrice(e.sellPrice)
      if (buy !== Math.floor(Number(e.buyPrice) || 0) || sell !== Math.floor(Number(e.sellPrice) || 0)) {
        changes.push(String(e.itemId) + ' 가격 범위 보정 ' + e.buyPrice + '/' + e.sellPrice + ' → ' + buy + '/' + sell)
        e.buyPrice = buy
        e.sellPrice = sell
      }
      if (buy > 0 && isSellOnlyEntry(e)) {
        changes.push(String(e.itemId) + ' 판매전용 구매가 ' + buy + ' → 0')
        e.buyPrice = 0
        buy = 0
      }
      if (!pricePairOk(buy, sell)) {
        var capped = maxSellPriceFor(buy)
        changes.push(String(e.itemId) + ' 역전 가격 매입 ' + sell + ' → ' + capped + ' (구매 ' + buy + ')')
        e.sellPrice = capped
      }
    }
    if (splitFix) {
      for (var s = 0; s < SPLIT_RECIPES.length; s++) {
        var inId = String(SPLIT_RECIPES[s][0])
        var outId = String(SPLIT_RECIPES[s][1])
        var cnt = Math.max(1, Math.floor(Number(SPLIT_RECIPES[s][2]) || 1))
        var sellUnit = 0
        for (var t = 0; t < list.length; t++) {
          if (String(list[t].itemId) === outId) {
            var sv = clampPrice(list[t].sellPrice)
            if (sv > sellUnit) sellUnit = sv
          }
        }
        if (sellUnit <= 0) continue
        var gain = Math.floor(sellUnit * cnt * SELL_BONUS_MAX)
        for (var u = 0; u < list.length; u++) {
          var ie = list[u]
          if (String(ie.itemId) !== inId) continue
          var iBuy = clampPrice(ie.buyPrice)
          if (iBuy > 0 && iBuy <= gain) {
            changes.push(inId + ' 분해 차익 방지 구매가 ' + iBuy + ' → ' + (gain + 1) +
              ' (' + outId + ' x' + cnt + ' 매입 ' + gain + ')')
            ie.buyPrice = gain + 1
          }
        }
      }
    }
    return changes
  }

  // ── 즐겨찾기: 플레이어 persistentData 에 줄바꿈으로 구분해 저장 ──
  function getFavs(p) {
    var out = []
    try {
      var data = p.persistentData
      if (!data) return out
      var raw = nbtStr(data, 'shop_favs')
      if (!raw) return out
      var parts = raw.split('\n')
      for (var i = 0; i < parts.length; i++) {
        var s = String(parts[i]).trim()
        if (!s) continue
        var dup = false
        for (var j = 0; j < out.length; j++) {
          if (out[j] === s) { dup = true; break }
        }
        if (!dup) out.push(s)
      }
    } catch (e) {
      console.error('[Shop] fav 읽기 실패: ' + e)
    }
    return out
  }

  function saveFavs(p, list) {
    try {
      p.persistentData.putString('shop_favs', list.join('\n'))
    } catch (e) {
      console.error('[Shop] fav 저장 실패: ' + e)
    }
  }

  // ── v11: 장바구니 서버 저장 — 플레이어 persistentData 에 "상품ID:수량" 줄로 보관 ──
  function getCartRaw(p) {
    try {
      if (!p || !p.persistentData) return ''
      return String(nbtStr(p.persistentData, CART_KEY) || '')
    } catch (e) {
      console.error('[Shop] 장바구니 읽기 실패: ' + e)
      return ''
    }
  }

  function encodeCartLines(lines) {
    var out = []
    for (var i = 0; i < lines.length; i++) {
      out.push(String(lines[i].id) + ':' + Math.floor(Number(lines[i].qty) || 1))
    }
    return out.join('\n')
  }

  // 저장 직전 한 번 더 거른다: 상품 ID 에 ':' 가 섮여 들어가면 다시 읽을 때 깨지므로 버린다
  function cleanCartLines(lines) {
    var out = []
    for (var i = 0; i < lines.length; i++) {
      var id = String(lines[i].id === undefined || lines[i].id === null ? '' : lines[i].id)
      if (!id || id.length > 48 || id.indexOf(':') >= 0) continue
      out.push({ id: id, qty: lines[i].qty })
    }
    return out
  }

  // 저장된 장바구니를 읽어 정규화한 텍스트로 돌려준다 (깨진 값·너무 긴 값은 잘라 낸다)
  function getCartText(p) {
    var raw = getCartRaw(p)
    if (!raw) return ''
    if (raw.length > CART_TEXT_MAX) raw = raw.substring(0, CART_TEXT_MAX)
    return encodeCartLines(cleanCartLines(parseCartText(raw)))
  }

  function saveCartText(p, text) {
    try {
      if (!p || !p.persistentData) return
      p.persistentData.putString(CART_KEY, String(text === undefined || text === null ? '' : text))
    } catch (e) {
      console.error('[Shop] 장바구니 저장 실패: ' + e)
    }
  }

  // ── 거래 기록: server persistentData 에 최신순 최대 100건 ──
  function pushLog(server, p, action, itemId, label, totalCount, amount) {
    try {
      var root = server.persistentData
      var list = new McListTag()
      var t = new McCompoundTag()
      t.putString('time', nowStamp())
      t.putString('player', playerName(p))
      t.putString('action', String(action))
      t.putString('itemId', String(itemId))
      t.putInt('totalCount', Math.max(0, Math.floor(Number(totalCount) || 0)))
      t.putLong('amount', Math.max(0, Math.floor(Number(amount) || 0)))
      t.putString('label', flattenStr(label || ''))
      list.add(t)
      if (root.contains('shop_logs')) {
        var old = root.getList('shop_logs', 10)
        for (var i = 0; i < old.size() && list.size() < MAX_LOGS; i++) {
          var o = old.getCompound(i)
          var c = new McCompoundTag()
          c.putString('time', nbtStr(o, 'time'))
          c.putString('player', nbtStr(o, 'player'))
          c.putString('action', nbtStr(o, 'action'))
          c.putString('itemId', nbtStr(o, 'itemId'))
          c.putInt('totalCount', Number(o.getInt('totalCount')))
          c.putLong('amount', Number(o.getLong('amount')))
          c.putString('label', nbtStr(o, 'label'))
          list.add(c)
        }
      }
      root.put('shop_logs', list)
    } catch (e) {
      console.error('[Shop] 거래 기록 실패: ' + e)
    }
  }

  // onlyPlayer 를 주면 그 이름의 기록만 남긴다 (일반 유저용)
  function encodeLogsText(server, onlyPlayer) {
    var lines = []
    var only = String(onlyPlayer === undefined || onlyPlayer === null ? '' : onlyPlayer)
    try {
      var root = server.persistentData
      if (!root.contains('shop_logs')) return ''
      var list = root.getList('shop_logs', 10)
      for (var i = 0; i < list.size(); i++) {
        var t = list.getCompound(i)
        var who = nbtStr(t, 'player')
        if (only && who !== only) continue
        lines.push([
          nbtStr(t, 'time'),
          who,
          nbtStr(t, 'action'),
          nbtStr(t, 'itemId'),
          String(Math.floor(Number(t.getInt('totalCount')))),
          String(Math.floor(Number(t.getLong('amount')))),
          escapeField(nbtStr(t, 'label'))
        ].join('|'))
      }
    } catch (e) {
      console.error('[Shop] 거래 기록 읽기 실패: ' + e)
    }
    return lines.join('\n')
  }

  function idNum(id) {
    var s = String(id || '')
    if (s.length < 2 || s.charAt(0) !== 's') return 0
    var n = Number(s.substring(1))
    if (isNaN(n)) return 0
    return Math.floor(n)
  }

  function nextId(server, list) {
    var root = server.persistentData
    var n = root.contains('shop_next_id') ? Number(root.getInt('shop_next_id')) : 0
    var used = {}
    for (var i = 0; i < list.length; i++) {
      var sid = String(list[i].id)
      used[sid] = true
      var k = idNum(sid)
      if (k > n) n = k
    }
    var id = ''
    while (true) {
      n = n + 1
      id = 's' + n
      if (!used[id]) break
    }
    root.putInt('shop_next_id', n)
    return id
  }

  // ── 자체 '원' 지갑 (global['RaksWallet'] · server.persistentData) ──────
  //   2026-12-23: Create: Numismatics 제거에 따라 지갑으로 전환.
  //   예전 계좌(acct) 자리에 { server, uuid } 핸들을 넘겨 기존 호출부를 그대로 쓴다.
  function walletObj() {
    try { return (typeof global !== 'undefined' && global) ? global['RaksWallet'] : null } catch (e) { return null }
  }

  function njInit() {
    return !!walletObj()
  }

  function njWarn(key, text, always) {
    var now = 0
    try { now = Number(Date.now()) } catch (e) { now = 0 }
    var last = NJ.warned[key]
    if (!always && last && (now - last) < 300000) return
    NJ.warned[key] = now
    console.error(text)
  }

  function njUuidOf(player) {
    if (!player) return null
    var u = null
    try { u = player.getUUID() } catch (e1) { u = null }
    if (!u) { try { u = player.uuid } catch (e2) { u = null } }
    if (u) return u
    var s = ''
    try {
      var raw = player.stringUuid
      s = (raw === undefined || raw === null) ? '' : String(raw)
    } catch (e3) { s = '' }
    return s || null
  }

  function njServerOf(player) {
    var s = null
    try { s = player.getServer() } catch (e1) { s = null }
    if (!s) { try { s = player.server } catch (e2) { s = null } }
    return s || null
  }

  function evictAccount(player) {}

  // 계좌 자리 핸들 — { server, uuid }. 지갑을 못 쓰면 null.
  function getBankAccount(player) {
    if (!player) return null
    var W = walletObj()
    if (!W || !W.srv || typeof W.srv.getBalance !== 'function') return null
    var srv = njServerOf(player)
    var u = ''
    try {
      var raw = njUuidOf(player)
      u = raw ? String(raw) : ''
    } catch (e) { u = '' }
    if (!srv || !u) return null
    return { server: srv, uuid: u, wallet: true }
  }

  function acctBalance(acct) {
    if (!acct || !acct.uuid) return -1
    var W = walletObj()
    if (!W || !W.srv || typeof W.srv.getBalance !== 'function') return -1
    try {
      var n = Math.floor(Number(W.getBalance(acct.server, acct.uuid)))
      if (isNaN(n) || n < 0) return -1
      return n
    } catch (e) {
      njWarn('balance', '[Shop] 잔액 조회 실패 → ' + e)
    }
    return -1
  }

  function balanceOf(acct) {
    var n = acctBalance(acct)
    return n < 0 ? 0 : n
  }

  function getBalance(player) {
    return balanceOf(getBankAccount(player))
  }

  // /상점 진단용 — 지갑 핸들 확인
  function njResolve(player) {
    var acct = getBankAccount(player)
    return { account: acct, steps: acct ? ['raks_wallet'] : [] }
  }


  // ── 거래 저널 ────────────────────────────────────────────────────
  // 돈이 움직이는 거래는 시작할 때 server persistentData 에 한 줄 남기고,
  // 깨끗이 끝나면 지운다. 보상(환불/아이템 반환)이 실패하거나 서버가 중간에
  // 죽으면 줄이 남아 /상점 진단(OP)에서 확인할 수 있다. 자동 복구는 하지
  // 않는다 — 아이템 지급 여부가 불확실한 상태에서 자동 재지급하면 복사가 된다.
  var JOURNAL_COUNTER = 0

  function journalLines(server) {
    try {
      var raw = nbtStr(server.persistentData, JOURNAL_KEY)
      if (!raw) return []
      var rows = raw.split('\n')
      var out = []
      for (var i = 0; i < rows.length; i++) if (rows[i]) out.push(rows[i])
      return out
    } catch (e) {
      return []
    }
  }

  function journalWrite(server, lines) {
    try {
      var kept = lines
      if (kept.length > JOURNAL_MAX_LINES) kept = kept.slice(kept.length - JOURNAL_MAX_LINES)
      server.persistentData.putString(JOURNAL_KEY, kept.join('\n'))
    } catch (e) {
      console.error('[Shop] 거래 저널 저장 실패: ' + e)
    }
  }

  function journalAdd(server, player, kind, amount, detail) {
    if (!server) return ''
    JOURNAL_COUNTER++
    var id = 'tx' + marketNow() + '-' + JOURNAL_COUNTER
    var who = ''
    try { who = String(player.uuid || player.getUUID()) } catch (e) { who = playerName(player) }
    var line = [id, nowStamp(), escapeField(who), escapeField(playerName(player)),
      String(kind), String(Math.floor(Number(amount) || 0)), escapeField(detail || '')].join('|')
    var lines = journalLines(server)
    lines.push(line)
    journalWrite(server, lines)
    return id
  }

  function journalRemove(server, id) {
    if (!server || !id) return
    var lines = journalLines(server)
    var out = []
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].indexOf(String(id) + '|') !== 0) out.push(lines[i])
    }
    if (out.length !== lines.length) journalWrite(server, out)
  }

  // 보상 실패처럼 운영자가 봐야 하는 일을 저널에 남긴다
  function journalFail(player, kind, amount, detail) {
    var server = njServerOf(player)
    var id = journalAdd(server, player, kind, amount, detail)
    console.error('[Shop] 거래 보상 실패 기록 ' + id + ' (' + playerName(player) + ', ' +
      kind + ', ' + amount + '원, ' + detail + ') — /상점 진단 에서 확인')
    return id
  }

  // ── 돈 입출금: 자체 지갑 (한 번의 쓰기로 차감/입금 — 부분 차감이 없다) ──
  // 입금. 반환 { ok, delta } — delta 는 실제로 늘어난 순금액.
  function depositExact(player, amount) {
    var amt = Math.floor(Number(amount) || 0)
    if (!(amt > 0)) return { ok: true, delta: 0 }
    var acct = getBankAccount(player)
    if (!acct) return { ok: false, delta: 0 }
    var W = walletObj()
    try {
      var res = W.deposit(acct.server, acct.uuid, amt)
      if (res && res.ok) {
        var delta = Math.floor(Number(res.added) || 0)
        return { ok: delta === amt, delta: delta }
      }
    } catch (e) {
      journalFail(player, 'deposit-error', amt, '지갑 입금 예외 ' + e)
    }
    return { ok: false, delta: 0 }
  }

  function depositMoney(player, amount) {
    return depositExact(player, amount).ok
  }

  // 정확히 amount 만큼 차감됐을 때만 true. 잔액 부족이면 아무것도 빠지지 않는다.
  function deductMoney(player, amount) {
    var amt = Math.floor(Number(amount) || 0)
    if (!(amt > 0)) return true
    var acct = getBankAccount(player)
    if (!acct) return false
    var W = walletObj()
    try {
      var res = W.deduct(acct.server, acct.uuid, amt)
      if (res && res.ok) return true
      if (res && res.reason === 'insufficient') return false
      njWarn('deduct', '[Shop] 지갑 차감 실패 (' + playerName(player) + ', ' + amt + '원, ' + (res ? res.reason : '응답없음') + ')', true)
    } catch (e) {
      njWarn('deduct', '[Shop] 지갑 차감 예외 (' + playerName(player) + ', ' + amt + '원): ' + e, true)
    }
    return false
  }


  function rarityOfStack(stack) {
    try {
      var r = String(stack.getRarity().name()).toLowerCase()
      if (r === 'epic') return 'epic'
      if (r === 'rare') return 'rare'
      if (r === 'uncommon') return 'uncommon'
    } catch (e) {}
    return 'common'
  }

  function stackMax(st) {
    try {
      var n = Number(st.getMaxStackSize())
      if (!isNaN(n) && n >= 1) return Math.floor(n)
    } catch (e) {}
    return 64
  }

  function maxStackOf(entry) {
    try {
      var st = makeStack(entry.itemId, 1, entry.componentsStr)
      if (st && !st.isEmpty()) return stackMax(st)
    } catch (e) {}
    return 64
  }

  function clampQty(raw) {
    var q = Math.floor(Number(raw) || 0)
    if (!(q >= 1)) q = 1
    if (q > MAX_QTY) q = MAX_QTY
    return q
  }

  // v15 — 클라이언트가 보낸 수량을 엄격히 검사한다.
  //   1 이상 MAX_QTY 이하의 '정수'만 통과. 0·음수·소수·NaN·Infinity·숫자가 아닌 문자열은 0(거래 거부).
  //   (예전 clampQty 는 모두 1 로 바꿔 버려서 "0개 구매" 같은 요청이 1개로 실행될 수 있었다)
  function parseQty(raw) {
    var n = Number(raw)
    if (!isFinite(n)) return 0
    if (n !== Math.floor(n)) return 0
    if (n < 1 || n > MAX_QTY) return 0
    return n
  }

  // v15 — 같은 틱에 똑같은 거래 요청이 두 번 들어오면 한 번만 처리한다.
  //   (더블 클릭·패킷 중복으로 돈이 두 번 빠지거나 아이템이 두 번 지급되는 일 방지)
  var REQ_SEEN = {}
  var REQ_SEEN_COUNT = 0

  function dupRequest(server, p, channel, key) {
    var tick = 0
    try { tick = Math.floor(Number(server.tickCount)) } catch (e) { tick = 0 }
    if (!(tick > 0)) {
      try { tick = Math.floor(Date.now() / 50) } catch (e2) { tick = 0 }
    }
    var who = ''
    try { who = String(p.uuid || p.getUUID()) } catch (e3) { who = playerName(p) }
    var k = who + '\u0001' + String(channel) + '\u0001' + String(key)
    var prev = REQ_SEEN[k]
    REQ_SEEN[k] = tick
    REQ_SEEN_COUNT++
    if (REQ_SEEN_COUNT > 4000) {
      REQ_SEEN = {}
      REQ_SEEN_COUNT = 1
      REQ_SEEN[k] = tick
      return false
    }
    return prev === tick
  }

  // 감사 수정 — 요청 속도 제한. dupRequest(같은 틱 중복)만으로는 틱마다
  // 새 요청을 보내 577종 목록 인코딩/인벤토리 스캔을 반복시킬 수 있었다.
  var RATE_SEEN = {}
  var RATE_SEEN_COUNT = 0

  function rateLimited(p, bucket, intervalMs) {
    var now = 0
    try { now = Number(Date.now()) } catch (e) { now = 0 }
    if (!(now > 0)) return false
    var who = ''
    try { who = String(p.uuid || p.getUUID()) } catch (e2) { who = playerName(p) }
    var k = who + '\u0001' + String(bucket)
    var prev = RATE_SEEN[k]
    if (prev && now - prev < intervalMs) return true
    RATE_SEEN[k] = now
    RATE_SEEN_COUNT++
    if (RATE_SEEN_COUNT > 4000) {
      var kept = {}
      var keptCount = 0
      for (var key in RATE_SEEN) {
        if (now - RATE_SEEN[key] < 60000) { kept[key] = RATE_SEEN[key]; keptCount++ }
      }
      RATE_SEEN = kept
      RATE_SEEN_COUNT = keptCount
    }
    return false
  }

  // v15 — 아이템을 실제로 지급하고, 실제로 늘어난 개수를 돌려준다.
  //   Inventory.add 가 마지막 칸을 반만 채우고 false 를 돌려주면 예전 코드는 그만큼을 '안 준 것'으로
  //   착각해 되돌리지 않았고, 그 아이템이 그대로 남았다(공짜 지급). 이제 늘어난 개수를 직접 세어 돌려준다.
  function giveItems(player, entry, amount) {
    var want = Math.floor(Number(amount) || 0)
    if (want <= 0) return 0
    var before = countItem(player, entry)
    var ms = maxStackOf(entry)
    var left = want
    var guard = 0
    while (left > 0 && guard < 1000) {
      guard++
      var chunk = Math.min(left, ms)
      var stack = makeStack(entry.itemId, chunk, entry.componentsStr)
      if (!stack || stack.isEmpty()) break
      var haveNow = countItem(player, entry)
      try { player.inventory.add(stack) } catch (eAdd) {}
      var got = Math.max(0, countItem(player, entry) - haveNow)
      if (got <= 0) break
      left -= got
    }
    return Math.max(0, Math.min(want, countItem(player, entry) - before))
  }

  function countItem(player, entry) {
    var have = 0
    var inv = player.inventory
    for (var i = 0; i < 36; i++) {
      var st = inv.getItem(i)
      if (st && !st.isEmpty() && sameItemEntry(st, entry)) have += Number(st.count)
    }
    return have
  }

  // ══════════════════════════════════════════════════════════════
  // 인벤토리 초과분 → 우편함 (/우편함) 자동 발송 (상점 구매 공용)
  //   인벤토리가 가득 차 못 들어간 수량은 바닥에 떨어뜨리거나 구매를 막지 않고
  //   우편함으로 보낸다. 우편 저장 성공(ok)을 확인한 뒤에만 호출자가 완료 처리한다.
  // ══════════════════════════════════════════════════════════════
  function overflowMailApi() {
    try {
      var m = global.Mail
      if (m && m.srv && typeof m.srv.sendOverflow === 'function') return m.srv
    } catch (e) {}
    return null
  }

  function uuidOfPlayer(player) {
    try { var u = player.uuid; if (u) return String(u) } catch (e) {}
    try { var u2 = player.getUUID(); if (u2) return String(u2) } catch (e2) {}
    return ''
  }

  function serverOfPlayer(player) {
    try { var s = player.server; if (s) return s } catch (e) {}
    try { var s2 = player.getServer(); if (s2) return s2 } catch (e2) {}
    return null
  }

  // 상점 상품(엔트리) → 우편 첨부 레코드 (컴포넌트·등급·강화 보존)
  function entryMailRec(entry, count) {
    var comps = String(entry.componentsStr === undefined || entry.componentsStr === null ? '' : entry.componentsStr)
    var name = String(entry.itemId)
    var grade = ''
    var enh = 0
    try {
      var probe = makeStack(entry.itemId, 1, comps)
      if (probe) {
        var rc = null
        try { rc = global.Mail.itemRec(probe) } catch (eRc) { rc = null }
        if (rc) {
          comps = String(rc.comps || '')
          name = String(rc.name || name)
          grade = String(rc.grade || '')
          enh = Math.floor(Number(rc.enh) || 0)
        } else {
          name = entryDisplayName(entry, probe)
        }
      }
    } catch (e) {}
    return {
      id: String(entry.itemId),
      count: Math.max(1, Math.floor(Number(count) || 1)),
      comps: comps, name: name, grade: grade, enh: enh
    }
  }

  // 반환: 우편 API 결과({ok, ...}). ok 일 때만 우편함 저장이 확정된 것
  function sendOverflowMail(player, items, title, body, idemKey) {
    if (!items || items.length === 0) return { ok: true, sent: 0, duplicate: true }
    var api = overflowMailApi()
    if (!api) return { ok: false, code: 'no_mail', why: '우편함 시스템을 찾지 못했습니다.' }
    var srv = serverOfPlayer(player)
    if (!srv) return { ok: false, code: 'no_server', why: '서버를 찾지 못했습니다.' }
    var uuid = uuidOfPlayer(player)
    var res = null
    try {
      res = api.sendOverflow(srv, {
        toUuid: uuid, toName: playerName(player), fromLabel: '상점',
        title: title, body: body, items: items, money: 0, idemKey: idemKey || ''
      })
    } catch (e) { res = null }
    if (!res) return { ok: false, code: 'error', why: '우편 발송 중 오류가 났습니다.' }
    return res
  }

  // 내용물(상자·가방)이 든 아이템인지. 팔면 안에 든 것까지 같이 사라지므로 제외한다.
  // 모드 가방은 custom_data 안에 내용물을 넣는 경우가 많아, 일반 상품 판매에서는
  // custom_data 자체를 아래 hasValuableComponents 로 함께 제외한다.
  function stackHasContents(stack) {
    if (!stack) return false
    var c = ''
    try { c = String(readComponents(stack)) } catch (e) { c = '' }
    if (!c) return false
    // 포션 내용물은 용기 내용물이 아니다
    c = c.split('potion_contents').join('potion_x')
    return c.indexOf('minecraft:container') >= 0 || c.indexOf('container=[') >= 0 ||
      c.indexOf('container={') >= 0 || c.indexOf('bundle_contents') >= 0 ||
      c.indexOf('backpack_contents') >= 0 || c.indexOf('stored_items') >= 0 ||
      c.indexOf('"items"') >= 0 || c.indexOf('items=[') >= 0 || c.indexOf('items={') >= 0 ||
      c.indexOf('"Items"') >= 0 || c.indexOf('Items=[') >= 0 || c.indexOf('Items:') >= 0 ||
      c.indexOf('items:') >= 0 ||
      c.indexOf('inventory_contents') >= 0 || c.indexOf('contents=[') >= 0 ||
      c.indexOf('sophisticatedbackpacks') >= 0 || c.indexOf('travelersbackpack') >= 0
  }

  // 인챈트·각인/강화(custom_data)·이름 등 일반가보다 값어치 있는 데이터가 붙었는지.
  // 일반 상품(componentsStr 없음)은 이런 스택을 팔지 않는다 — 일반가로 팔려
  // 인챈트/각인이 공짜로 사라지는 일 방지. 커스텀 상품은 정확히 일치할 때만 판다.
  function hasValuableComponents(stack) {
    var c = ''
    try { c = String(readComponents(stack)) } catch (e) { c = '' }
    if (!c) return false
    if (c.indexOf('custom_data') >= 0) return true
    if (c.indexOf('custom_name') >= 0) return true
    if (c.indexOf('minecraft:lore') >= 0 || c.indexOf('lore=[') >= 0) return true
    if (c.indexOf('trim=') >= 0 || c.indexOf('trim={') >= 0) return true
    if (c.indexOf('dyed_color') >= 0) return true
    if (c.indexOf('banner_patterns') >= 0) return true
    if (c.indexOf('charged_projectiles') >= 0) return true
    if (c.indexOf('written_book_content') >= 0 || c.indexOf('writable_book_content') >= 0) return true
    if (c.indexOf('map_id') >= 0) return true
    if (c.indexOf('lodestone_tracker') >= 0) return true
    // 빈 인챈트 컴포넌트({} / [])는 값어치가 없다
    var ench = c.indexOf('enchantments=')
    if (ench >= 0) {
      var rest = c.substring(ench + 'enchantments='.length)
      if (rest.indexOf('{}') !== 0 && rest.indexOf('[]') !== 0) return true
    }
    var stored = c.indexOf('stored_enchantments=')
    if (stored >= 0) {
      var srest = c.substring(stored + 'stored_enchantments='.length)
      if (srest.indexOf('{}') !== 0 && srest.indexOf('[]') !== 0) return true
    }
    return false
  }

  // 내구도가 1이라도 닳은 장비(갑옷·무기·도구 등 내구도 있는 모든 아이템)인가.
  //   isDamageableItem() 은 내구도 시스템이 없는 일반 아이템이면 false → 영향 없음.
  //   isDamaged() 는 1.21.1 ItemStack 에서 isDamageableItem() && getDamageValue() > 0 이다.
  function stackIsDamaged(stack) {
    if (!stack || stack.isEmpty()) return false
    try {
      var damageable = false
      if (typeof stack.isDamageableItem === 'function') damageable = Boolean(stack.isDamageableItem())
      else if (typeof stack.getMaxDamage === 'function') damageable = Number(stack.getMaxDamage()) > 0
      if (!damageable) return false
      if (typeof stack.isDamaged === 'function') {
        try { if (stack.isDamaged()) return true } catch (eD) {}
      }
      if (typeof stack.getDamageValue === 'function') return Number(stack.getDamageValue()) > 0
    } catch (e) {}
    return false
  }

  // 내구도 비율 (1 = 새것). 구매 롤백 비교용(지급된 새 아이템 판정).
  function stackDamageFactor(stack) {
    try {
      var max = Number(stack.getMaxDamage())
      if (!(max > 0)) return 1
      var dmg = Number(stack.getDamageValue())
      if (!(dmg > 0)) return 1
      if (dmg >= max) return 0
      return (max - dmg) / max
    } catch (e) {
      return 1
    }
  }

  // 이 스택을 이 상품으로 팔 수 있는지 + 가격 비율.
  // 반환 { ok, factor, reason } reason: '' | 'contents' | 'valuable' | 'damaged' | 'mismatch'
  function stackSellInfo(stack, entry) {
    if (!stack || stack.isEmpty()) return { ok: false, factor: 0, reason: 'mismatch' }
    if (String(stack.id) !== String(entry.itemId)) return { ok: false, factor: 0, reason: 'mismatch' }
    if (stackHasContents(stack)) return { ok: false, factor: 0, reason: 'contents' }
    var want = String(entry.componentsStr === undefined || entry.componentsStr === null ? '' : entry.componentsStr)
    if (want) {
      // 커스텀 상품은 컴포넌트가 정확히 같은 것만 (가격도 그 값 기준)
      if (compsKey(readComponents(stack)) !== compsKey(want)) {
        return { ok: false, factor: 0, reason: 'mismatch' }
      }
      if (stackIsDamaged(stack)) return { ok: false, factor: 0, reason: 'damaged' }
      return { ok: true, factor: 1, reason: '' }
    }
    if (hasValuableComponents(stack)) return { ok: false, factor: 0, reason: 'valuable' }
    // 내구도가 닳은 장비는 일반 상품으로 팔 수 없다 — 수리 후 판매
    if (stackIsDamaged(stack)) return { ok: false, factor: 0, reason: 'damaged' }
    return { ok: true, factor: 1, reason: '' }
  }

  // 실제로 팔 수 있는 개수 (인챈트/각인/내용물 든 것·내구도가 닳은 장비는 제외)
  function countSellable(player, entry) {
    var have = 0
    var inv = player.inventory
    for (var i = 0; i < 36; i++) {
      var st = inv.getItem(i)
      if (st && !st.isEmpty() && stackSellInfo(st, entry).ok) have += Number(st.count)
    }
    return have
  }

  // 이 상품으로 볼 때 '내구도가 닳아서'만 못 파는 개수 — 안내 문구용
  function countDamagedFor(player, entry) {
    var n = 0
    var inv = player.inventory
    for (var i = 0; i < 36; i++) {
      var st = inv.getItem(i)
      if (!st || st.isEmpty() || String(st.id) !== String(entry.itemId)) continue
      if (stackSellInfo(st, entry).reason === 'damaged') n += Number(st.count)
    }
    return n
  }

  // 판매 계획: 어떤 칸에서 몇 개를 팔지 정한다.
  // 내구도가 닳은 장비·인챈트/각인/내용물 든 것은 제외하고, 팔 수 있는 것만 계획한다.
  function planSell(player, entry, qty) {
    var want = Math.floor(Number(qty) || 0)
    var lines = []
    var excludedContents = 0
    var excludedValuable = 0
    var excludedDamaged = 0
    var inv = player.inventory
    for (var i = 0; i < 36; i++) {
      var st = inv.getItem(i)
      if (!st || st.isEmpty() || String(st.id) !== String(entry.itemId)) continue
      var info = stackSellInfo(st, entry)
      if (!info.ok) {
        if (info.reason === 'contents') excludedContents += Number(st.count)
        else if (info.reason === 'valuable') excludedValuable += Number(st.count)
        else if (info.reason === 'damaged') excludedDamaged += Number(st.count)
        continue
      }
      lines.push({ slot: i, stack: st, count: Number(st.count), factor: info.factor, take: 0 })
    }
    lines.sort(function (a, b) {
      if (b.factor !== a.factor) return b.factor - a.factor
      return a.slot - b.slot
    })
    var left = want
    var total = 0
    for (var j = 0; j < lines.length && left > 0; j++) {
      var take = Math.min(left, lines[j].count)
      lines[j].take = take
      total += take
      left -= take
    }
    return {
      lines: lines, total: total,
      excludedContents: excludedContents, excludedValuable: excludedValuable,
      excludedDamaged: excludedDamaged
    }
  }

  // 계획대로 실제로 꺼낸다. 하나라도 어긋나면 원래 개수로 되돌리고 false.
  function takeSellPlan(plan) {
    var done = []
    for (var i = 0; i < plan.lines.length; i++) {
      var line = plan.lines[i]
      if (!(line.take > 0)) continue
      try { line.stack.shrink(line.take) } catch (e) {}
      var now = -1
      try { now = Number(line.stack.count) } catch (e2) { now = -1 }
      if (now !== line.count - line.take) {
        restoreSellPlan({ lines: done.concat([line]) })
        return false
      }
      done.push(line)
    }
    return true
  }

  // 꺼낸 스택을 원래 개수로 되돌린다 (손상 상태 그대로 — 새 아이템 지급이 아님)
  function restoreSellPlan(plan) {
    var ok = true
    for (var i = 0; i < plan.lines.length; i++) {
      var line = plan.lines[i]
      if (!(line.take > 0)) continue
      try {
        var now = Number(line.stack.count)
        if (now < line.count) line.stack.grow(line.count - now)
      } catch (e) {}
      var after = -1
      try { after = Number(line.stack.count) } catch (e2) { after = -1 }
      if (after !== line.count) ok = false
    }
    return ok
  }

  // 구매 롤백용: 방금 지급된 '일반' 아이템만 회수한다.
  // 원래 있던 인챈트/각인/손상/내용물 든 스택은 건드리지 않는다.
  function stackMatchesGiven(stack, entry) {
    if (!stack || stack.isEmpty()) return false
    if (String(stack.id) !== String(entry.itemId)) return false
    var want = String(entry.componentsStr === undefined || entry.componentsStr === null ? '' : entry.componentsStr)
    if (want) return compsKey(readComponents(stack)) === compsKey(want)
    if (stackHasContents(stack)) return false
    if (hasValuableComponents(stack)) return false
    if (stackDamageFactor(stack) < 1) return false
    return true
  }

  function takeGivenItems(player, entry, amount) {
    var left = Math.floor(Number(amount) || 0)
    var want = left
    var inv = player.inventory
    for (var i = 0; i < 36 && left > 0; i++) {
      var st = inv.getItem(i)
      if (st && !st.isEmpty() && stackMatchesGiven(st, entry)) {
        var take = Math.min(left, Number(st.count))
        st.shrink(take)
        left -= take
      }
    }
    return want - left
  }

  function inventoryCapacity(player, entry, maxStack) {
    var cap = 0
    var ms = Math.max(1, Math.floor(Number(maxStack) || 64))
    var inv = player.inventory
    for (var i = 0; i < 36; i++) {
      var st = inv.getItem(i)
      if (!st || st.isEmpty()) {
        cap += ms
      } else if (stackMatchesGiven(st, entry)) {
        // 지급될 일반 아이템과 실제로 합쳐지는 칸만 여유로 센다
        // (인챈트/손상 스택 칸은 합쳐지지 않는다)
        var c = Number(st.count)
        if (c < ms) cap += (ms - c)
      }
    }
    return cap
  }

  // ── v7(8번): 장바구니 전체가 인벤토리에 실제로 들어가는지 미리 계산 ──
  // 여러 상품이 빈 칸을 나눠 써야 하므로, 칸 상태를 복사해 하나씩 채워 본다.
  function simulateCartFit(player, plan) {
    var inv = player.inventory
    var slots = []
    for (var i = 0; i < 36; i++) {
      var st = inv.getItem(i)
      if (st && !st.isEmpty()) {
        slots.push({
          key: String(st.id) + '\u0001' + compsKey(readComponents(st)),
          count: Number(st.count),
          ms: stackMax(st)
        })
      } else {
        slots.push(null)
      }
    }

    for (var pi = 0; pi < plan.length; pi++) {
      var line = plan[pi]
      var key = String(line.entry.itemId) + '\u0001' + compsKey(line.entry.componentsStr)
      var left = line.items
      // 1) 같은 아이템이 덜 찬 칸부터
      for (var a = 0; a < slots.length && left > 0; a++) {
        var s = slots[a]
        if (!s || s.key !== key || s.count >= s.ms) continue
        var room = s.ms - s.count
        var put = Math.min(room, left)
        s.count += put
        left -= put
      }
      // 2) 빈 칸
      for (var b = 0; b < slots.length && left > 0; b++) {
        if (slots[b]) continue
        var put2 = Math.min(line.ms, left)
        slots[b] = { key: key, count: put2, ms: line.ms }
        left -= put2
      }
      if (left > 0) return false
    }
    return true
  }

  function ensureShopInit(server) {
    var root = server.persistentData
    if (root.getBoolean('shop_items_init')) return
    root.putBoolean('shop_items_init', true)
    saveShop(server, DEFAULT_SHOP)
  }

  function normalizeStock(raw) {
    var n = Math.floor(Number(raw) || 0)
    if (!isFinite(n) || isNaN(n)) return -1
    if (n < 0) return -1
    if (n > 1000000) return 1000000
    return n
  }

  function normalizeComps(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    if (!s || s === '[]') return ''
    return s
  }

  function normalizeCategory(cat, itemId) {
    var c = String(cat === undefined || cat === null ? '' : cat)
    // v30: 'armor'(갑옷) 카테고리 폐지 — 옛 저장값('armor'·helmet·chest·legs·boots)은 자동 분류로 다시 매긴다 (갑옷류는 'etc')
    if (c === 'armor' || c === 'helmet' || c === 'chest' || c === 'legs' || c === 'boots') c = ''
    if (c === 'consumable') return SHARED.classifyItemId(itemId)
    if (!c) return SHARED.classifyItemId(itemId)
    return c
  }

  // 저장된 상점 목록 읽기 (v11 본문 그대로 — 초기화·id 보정 포함)
  function readShop(server) {
    ensureShopInit(server)
    var root = server.persistentData
    if (!root.contains('shop_items')) return []
    var raw = root.getList('shop_items', 10)
    var out = []
    var maxNum = 0
    for (var i = 0; i < raw.size(); i++) {
      var t = raw.getCompound(i)
      var itemId = String(t.getString('itemId'))
      var cat = normalizeCategory(String(t.getString('category')), itemId)
      var stock = -1
      try {
        if (t.contains('stock')) stock = normalizeStock(t.getInt('stock'))
      } catch (e) {
        stock = -1
      }
      var comps = ''
      try {
        if (t.contains('componentsStr')) comps = normalizeComps(t.getString('componentsStr'))
      } catch (e2) {
        comps = ''
      }
      // v7: 예전 저장 데이터에는 없는 필드 → 기본값(0 / 100 / '')
      var dyn = 0
      try {
        if (t.contains('dynamic')) dyn = normalizeDynamic(t.getInt('dynamic'))
      } catch (e3) {
        dyn = 0
      }
      var rate = 100
      try {
        if (t.contains('priceRate')) rate = clampRate(t.getInt('priceRate'))
      } catch (e4) {
        rate = 100
      }
      var badge = ''
      try {
        if (t.contains('badge')) badge = normalizeBadge(t.getString('badge'))
      } catch (e5) {
        badge = ''
      }
      // v9: 예전 저장 데이터에는 없는 필드 → 0 (지난 1시간 거래량)
      var periodBuy = 0
      var periodSell = 0
      try {
        if (t.contains('periodBuy')) periodBuy = clampVolume(t.getInt('periodBuy'))
      } catch (e6) {
        periodBuy = 0
      }
      try {
        if (t.contains('periodSell')) periodSell = clampVolume(t.getInt('periodSell'))
      } catch (e7) {
        periodSell = 0
      }
      // 시세 이력 (2026-12-31) — 예전 저장 데이터에는 없는 필드 → 빈 이력
      var hist = ''
      try {
        if (t.contains('hist')) hist = normalizeHist(t.getString('hist'))
      } catch (e8) {
        hist = ''
      }
      var readId = String(t.getString('id'))
      var num = idNum(readId)
      if (num > maxNum) maxNum = num
      out.push({
        id: readId,
        itemId: itemId,
        count: Number(t.getInt('count')),
        buyPrice: Number(t.getLong('buyPrice')),
        sellPrice: Number(t.getLong('sellPrice')),
        category: cat,
        rarity: String(t.getString('rarity')),
        stock: stock,
        componentsStr: comps,
        dynamic: dyn,
        priceRate: rate,
        badge: badge,
        periodBuy: periodBuy,
        periodSell: periodSell,
        hist: hist
      })
    }

    // id 가 비었거나 겹치는 예전 데이터는 새 id 로 고쳐서 저장한다 (수정/삭제가 엉뚱한 상품에 걸리지 않게)
    var seen = {}
    var repaired = false
    for (var j = 0; j < out.length; j++) {
      var cur = String(out[j].id)
      if (!cur || seen[cur]) {
        maxNum = maxNum + 1
        out[j].id = 's' + maxNum
        cur = out[j].id
        repaired = true
      }
      seen[cur] = true
    }
    if (repaired) {
      root.putInt('shop_next_id', maxNum)
      saveShop(server, out)
    }
    return out
  }

  // v18 — 저장된 상점 목록에서 이 팩에 없는 아이템 ID 를 지운다 (지운 개수 반환)
  //   아이템 존재 검사는 itemIdExists (Item.getTypeList 캐시) — Item.of 를 부르지 않아 안전하다.
  function purgeInvalidShop(server, list) {
    if (!list || !list.length) return 0
    // ID 목록을 정상으로 못 읽었으면 아무것도 지우지 않는다 (전 품목 삭제 방지)
    if (!itemIdSet()) return 0
    var keep = []
    var gone = []
    for (var i = 0; i < list.length; i++) {
      if (itemIdExists(list[i].itemId)) {
        keep.push(list[i])
        continue
      }
      gone.push(String(list[i].itemId))
    }
    if (!gone.length) return 0
    // 전부/절반 넘게 사라지는 상황은 레지스트리 이상으로 보고 지우지 않는다
    if (keep.length === 0 || gone.length * 2 > list.length) {
      console.warn('[Shop] 없는 아이템 ID 가 ' + gone.length + '/' + list.length +
        '종으로 비정상적으로 많아 상점 목록을 지우지 않았습니다. (레지스트리 확인 필요)')
      return 0
    }
    saveShop(server, keep)
    console.warn('[Shop] 이 팩에 없는 아이템 ID ' + gone.length + '종을 상점에서 지웠습니다 → ' + gone.join(', '))
    return gone.length
  }

  // 대표 진입점 — v12 이관(없는 품목 보충)이 필요하면 한 번 하고 목록을 다시 읽는다
  function loadShop(server) {
    // 메모리 캐시: 매 요청마다 577종 NBT 를 다시 파싱하지 않는다.
    // saveShop 이 캐시를 갱신하고, 예외 시 safe() 가 캐시를 무효화한다.
    if (SHOP_CACHE.ready && SHOP_CACHE.server === server && SHOP_CACHE.list) {
      return SHOP_CACHE.list
    }
    var list = readShop(server)
    // v18 — 저장된 목록에 이 팩에 없는 아이템 ID 가 남아 있으면 지운다
    //   (있으면 카탈로그를 만드는 모든 경로에서 Item.of 가 예외를 던져 상점이 죽는다)
    try {
      if (purgeInvalidShop(server, list) > 0) list = readShop(server)
    } catch (ePurge) {}
    var migrated = false
    try { migrated = ensureCatalog(server) } catch (eMig) {
      console.error('[Shop] v12 카탈로그 이관 실패: ' + eMig)
    }
    if (migrated) list = readShop(server)
    // 가격 규칙 강제(판매전용 구매가·역전 가격) — 어긋난 저장값이 있으면 고쳐 저장한다
    try {
      var priceFixes = sanitizeShopPrices(list, false)
      if (priceFixes.length > 0) {
        saveShop(server, list)
        console.warn('[Shop] 가격 규칙 보정 ' + priceFixes.length + '건 → ' + priceFixes.join(' | '))
      }
    } catch (eSan) {
      console.error('[Shop] 가격 규칙 보정 실패: ' + eSan)
    }
    // 카탈로그 이관이 보류된 상태면 캐시로 고정하지 않는다 (다음 로드에서 재시도)
    var catalogVerNow = 0
    try {
      if (server.persistentData.contains(CATALOG_KEY)) catalogVerNow = Number(server.persistentData.getInt(CATALOG_KEY))
    } catch (eVerNow) { catalogVerNow = 0 }
    SHOP_CACHE.ready = catalogVerNow >= CATALOG_VERSION
    SHOP_CACHE.server = server
    SHOP_CACHE.list = list
    return list
  }

  function saveShop(server, list) {
    var arr = new McListTag()
    for (var i = 0; i < list.length; i++) {
      var s = list[i]
      var t = new McCompoundTag()
      t.putString('id', String(s.id))
      t.putString('itemId', String(s.itemId))
      t.putInt('count', UNIT_COUNT)
      t.putLong('buyPrice', Math.max(0, Math.floor(Number(s.buyPrice) || 0)))
      t.putLong('sellPrice', Math.max(0, Math.floor(Number(s.sellPrice) || 0)))
      t.putString('category', String(s.category || SHARED.classifyItemId(s.itemId)))
      t.putString('rarity', String(s.rarity || 'common'))
      t.putInt('stock', normalizeStock(s.stock))
      t.putString('componentsStr', normalizeComps(s.componentsStr))
      t.putInt('dynamic', normalizeDynamic(s.dynamic))
      t.putInt('priceRate', clampRate(s.priceRate))
      t.putString('badge', normalizeBadge(s.badge))
      t.putInt('periodBuy', clampVolume(s.periodBuy))
      t.putInt('periodSell', clampVolume(s.periodSell))
      t.putString('hist', normalizeHist(s.hist))
      arr.add(t)
    }
    SHOP_CACHE.text = null
    server.persistentData.put('shop_items', arr)
    // v9: 상점 목록을 한 번이라도 저장했으면 초기화가 끝난 것으로 본다
    //     (백업 복원 직후 loadShop 이 기본 상품으로 되돌려 버리는 일을 막는다)
    server.persistentData.putBoolean('shop_items_init', true)
    // 캐시 갱신 (다른 서버 객체면 캐시를 버린다)
    if (SHOP_CACHE.server === server) {
      SHOP_CACHE.list = list
    } else {
      SHOP_CACHE.ready = false
      SHOP_CACHE.server = server
      SHOP_CACHE.list = list
    }
  }

  // 줄: id|itemId|count|buyPrice|sellPrice|category|rarity|stock|components|dynamic|priceRate|badge|hist
  //   hist(13번째) — 최근 시세(%) 스냅샷 "100,102,104" (예전 12필드 줄도 클라이언트가 그대로 읽는다)
  function encodeShopText(list) {
    var lines = []
    for (var i = 0; i < list.length; i++) {
      var s = list[i]
      lines.push([
        s.id,
        s.itemId,
        s.count,
        s.buyPrice,
        s.sellPrice,
        s.category,
        s.rarity,
        normalizeStock(s.stock),
        escapeField(normalizeComps(s.componentsStr)),
        normalizeDynamic(s.dynamic),
        clampRate(s.priceRate),
        escapeField(normalizeBadge(s.badge)),
        normalizeHist(s.hist)
      ].join('|'))
    }
    return lines.join('\n')
  }

  // 인벤토리 보유 수량을 "상품ID=개수" 줄로 만들어 클라이언트에 보낸다.
  // 감사 수정: 예전에는 상품 577종 x 인벤토리 36칸을 매번 스캔했다.
  // 이제 인벤토리를 한 번만 스캔해 아이템별 개수를 만들고 상품마다 조회만 한다.
  // 개수는 '팔 수 있는 것' 기준이다(인챈트/각인/내용물 든 것·내구도가 닳은 장비는 제외).
  function encodeInvCounts(player, shop) {
    var byItem = {}
    var inv = player.inventory
    for (var i = 0; i < 36; i++) {
      var st = inv.getItem(i)
      if (!st || st.isEmpty()) continue
      if (stackIsDamaged(st)) continue
      var id = String(st.id)
      var rec = byItem[id]
      if (!rec) {
        rec = { plain: 0, byComps: {} }
        byItem[id] = rec
      }
      if (stackHasContents(st)) continue
      var cnt = Number(st.count)
      var key = compsKey(readComponents(st))
      rec.byComps[key] = (rec.byComps[key] || 0) + cnt
      if (!hasValuableComponents(st)) rec.plain += cnt
    }
    var lines = []
    for (var j = 0; j < shop.length; j++) {
      var entry = shop[j]
      var r = byItem[String(entry.itemId)]
      if (!r) continue
      var c = 0
      if (entry.componentsStr) c = r.byComps[compsKey(entry.componentsStr)] || 0
      else c = r.plain
      if (c > 0) lines.push(String(entry.id) + '=' + c)
    }
    // 예전 클라이언트 호환: 컴포넌트 없는 상품은 아이템 ID 키도 함께 보낸다
    var done = {}
    for (var k = 0; k < shop.length; k++) {
      var en = shop[k]
      if (en.componentsStr) continue
      var itemKey = String(en.itemId)
      if (done[itemKey]) continue
      done[itemKey] = true
      var rr = byItem[itemKey]
      lines.push(escapeField(itemKey) + '=' + (rr ? rr.plain : 0))
    }
    return lines.join('\n')
  }

  // 내구도가 닳은 장비 보유 수량 — "상품ID=개수" 줄. 클라이언트가 '내구도 손상 · 판매 불가'
  // 안내를 띄우는 데 쓴다. 인챈트·각인 등 값어치 있는 데이터가 붙은 것과 내용물 든 것은
  // 어차피 다른 이유로 못 팔므로 여기서는 세지 않는다(순수 내구도 때문임을 분명히).
  function encodeDamagedCounts(player, shop) {
    var byItem = {}
    var inv = player.inventory
    for (var i = 0; i < 36; i++) {
      var st = inv.getItem(i)
      if (!st || st.isEmpty()) continue
      if (!stackIsDamaged(st)) continue
      if (stackHasContents(st)) continue
      if (hasValuableComponents(st)) continue
      var id = String(st.id)
      byItem[id] = (byItem[id] || 0) + Number(st.count)
    }
    var lines = []
    for (var j = 0; j < shop.length; j++) {
      var entry = shop[j]
      if (entry.componentsStr) continue
      var c = byItem[String(entry.itemId)] || 0
      if (c > 0) lines.push(String(entry.id) + '=' + c)
    }
    return lines.join('\n')
  }

  // NBT 문자열은 writeUTF 64KB 한계가 있어 긴 텍스트를 한 필드에 넣으면
  // 패킷 인코딩 실패로 접속이 끊긴다. 거래소와 같은 방식으로 12000자
  // 조각 필드(<key>0.. + <key>Parts)로 나눠 보내고, 원래 필드는 비운다.
  function putChunked(data, key, full) {
    var s = String(full || '')
    var parts = []
    for (var ci = 0; ci < s.length && parts.length < 512; ci += 12000) {
      parts.push(s.substring(ci, ci + 12000))
    }
    if (parts.length === 0) parts.push('')
    data[key + 'Parts'] = parts.length
    for (var pi = 0; pi < parts.length; pi++) data[key + pi] = parts[pi]
    data[key] = ''
  }

  function sendShopState(server, player, msg, clearCart, npcShop) {
    var mainHand = player.mainHandItem
    var heldId = (mainHand && !mainHand.isEmpty()) ? String(mainHand.id) : ''
    var heldComps = ''
    var heldName = ''
    if (heldId) {
      heldComps = readComponents(mainHand)
      try { heldName = flattenStr(mainHand.getHoverName().getString()) } catch (e) { heldName = '' }
    }
    var op = isOp(player)
    var me = playerName(player)
    var shop = loadShop(server)
    var acct = getBankAccount(player)
    var bal = balanceOf(acct)
    var statusMsg = String(msg || '')
    if (!statusMsg && !acct) {
      statusMsg = '지갑을 확인하지 못했습니다. (관리자에게 알려 주세요)'
    }
    // v12: 생활 숙련 배율이 100%가 아니면 창을 열었을 때 한 줄로 알려 준다
    // 표시가 = 실입금액이 되도록 배율을 패킷에 실어 보낸다 (새로고침도 이 경로를 탄다)
    var openPct = lifeSellPct(player)
    if (!statusMsg && openPct !== 100) {
      statusMsg = '생활 숙련 판매 ' + openPct + '% 가 적용됩니다. (숙련이 오를수록 매입가가 올라요)'
    }
    // v11: 저장된 장바구니 — 상점을 새로 열 때 클라이언트가 이 값으로 복원한다
    var cartText = getCartText(player)
    if (cartText !== getCartRaw(player)) saveCartText(player, cartText)
    // v30: 상점에서 빠진 상품(갑옷 등)은 즐겨찾기(★)에서도 정리한다 — ★N 이 사라진 상품을 세지 않게
    var favList = getFavs(player)
    var favKeep = []
    for (var fi = 0; fi < favList.length; fi++) {
      if (findEntry(shop, favList[fi])) favKeep.push(favList[fi])
    }
    if (favKeep.length !== favList.length) {
      saveFavs(player, favKeep)
      favList = favKeep
    }
    // 카탈로그 텍스트 캐시 — 열 때마다 577종 재인코딩 방지 (saveShop 에서 무효화)
    if (!SHOP_CACHE.text) SHOP_CACHE.text = encodeShopText(shop)
    var shopText = SHOP_CACHE.text
    // 카탈로그/기록/든 아이템 컴포넌트는 길어질 수 있어 아래에서 조각 전송한다
    // (단일 필드로 보내면 NBT 문자열 64KB 한계를 넘어 접속이 끊긴다).
    // v27 — NPC 상점 모드(무기·갑옷·잡화) · 처음 고를 카테고리
    //   npcShop 인자가 없으면(구매·판매 후 새로고침 등) 마지막으로 연 NPC 상점을 유지한다.
    var npcKey = (npcShop === undefined || npcShop === null)
      ? String(NPC_SHOP[uuidOfPlayer(player)] || '')
      : String(npcShop)
    if (!NPC_SHOP_KEYS[npcKey]) npcKey = ''
    // v30: 갑옷 탭 폐지 — 'armor' 로 열어도 전체 탭으로 (무기 탭은 그대로)
    var initCategory = (npcKey === 'weapon') ? 'weapon' : 'all'
    var payload = {
      balance: bal,
      isOp: op,
      selfName: escapeField(me),
      shopText: shopText,
      invCountsText: encodeInvCounts(player, shop),
      damagedCountsText: encodeDamagedCounts(player, shop),
      heldItemId: heldId,
      heldItemComponents: escapeField(heldComps),
      heldItemName: escapeField(heldName),
      favsText: favList.join('\n'),
      cartText: cartText,
      // 6번: OP 는 전체 기록, 일반 유저는 본인 기록만
      logsText: op ? encodeLogsText(server, '') : encodeLogsText(server, me),
      clearCart: Boolean(clearCart),
      lifeSellPct: openPct,
      statusMsg: statusMsg,
      npcShop: npcKey,
      initCategory: initCategory
    }
    putChunked(payload, 'shopText', payload.shopText)
    putChunked(payload, 'invCountsText', payload.invCountsText)
    putChunked(payload, 'damagedCountsText', payload.damagedCountsText)
    putChunked(payload, 'heldItemComponents', payload.heldItemComponents)
    putChunked(payload, 'favsText', payload.favsText)
    putChunked(payload, 'logsText', payload.logsText)
    player.sendData('shop:open', payload)
  }

  function findEntry(list, shopId) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === shopId) return list[i]
    }
    return null
  }

  // ── v27: NPC 상점 열기 — TownNpc_Server_v1.js 가 ShopShared.srv.openNpcShop 으로 부른다 ──
  //   shopKey: 'weapon' (무기 탭) · 'general' (포션 + 초기화권 4종 필터) · 'armor' (v30 부터 갑옷 탭 폐지 — 전체 탭으로 열림)
  function openNpcShop(player, shopKey) {
    if (!player) return false
    var key = String(shopKey || '')
    if (!NPC_SHOP_KEYS[key]) key = 'general'
    var server = null
    try { server = player.server } catch (e0) { server = null }
    if (!server) server = serverOfPlayer(player)
    if (!server) return false
    if (blockIfMaintenance(server, player)) return false
    if (rateLimited(player, 'open', 400)) return true
    NPC_SHOP[uuidOfPlayer(player)] = key
    sendShopState(server, player, '', false, key)
    return true
  }

  // ── 12번: JSON 백업 파일 ─────────────────────────────────
  function jsonQuote(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    // 행 방지: 글자 단위 문자열 누적 대신 배열 join. charCodeAt 대신 codePointAt.
    var out = ['\"']
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      var c = s.codePointAt(i)
      if (ch === '\"') out.push('\\\"')
      else if (ch === '\\') out.push('\\\\')
      else if (ch === '\n') out.push('\\n')
      else if (ch === '\r') out.push('\\r')
      else if (ch === '\t') out.push('\\t')
      else if (c < 32) {
        var h = c.toString(16)
        while (h.length < 4) h = '0' + h
        out.push('\\u' + h)
      } else out.push(ch)
    }
    out.push('\"')
    return out.join('')
  }

  function jsonInt(raw) {
    var n = Math.floor(Number(raw) || 0)
    if (isNaN(n)) n = 0
    return String(n)
  }

  function buildBackupJson(list) {
    var rows = []
    for (var i = 0; i < list.length; i++) {
      var s = list[i]
      var fields = []
      fields.push('\"id\":' + jsonQuote(String(s.id)))
      fields.push('\"itemId\":' + jsonQuote(String(s.itemId)))
      fields.push('\"count\":' + jsonInt(Math.max(1, Number(s.count) || 1)))
      fields.push('\"buyPrice\":' + jsonInt(Math.max(0, Number(s.buyPrice) || 0)))
      fields.push('\"sellPrice\":' + jsonInt(Math.max(0, Number(s.sellPrice) || 0)))
      fields.push('\"category\":' + jsonQuote(String(s.category || '')))
      fields.push('\"rarity\":' + jsonQuote(String(s.rarity || 'common')))
      fields.push('\"stock\":' + jsonInt(normalizeStock(s.stock)))
      fields.push('\"components\":' + jsonQuote(normalizeComps(s.componentsStr)))
      fields.push('\"dynamic\":' + jsonInt(normalizeDynamic(s.dynamic)))
      fields.push('\"priceRate\":' + jsonInt(clampRate(s.priceRate)))
      fields.push('\"badge\":' + jsonQuote(normalizeBadge(s.badge)))
      fields.push('\"periodBuy\":' + jsonInt(clampVolume(s.periodBuy)))
      fields.push('\"periodSell\":' + jsonInt(clampVolume(s.periodSell)))
      rows.push('    {' + fields.join(', ') + '}')
    }
    return '{\n  \"version\": 1,\n  \"savedAt\": ' + jsonQuote(nowStamp()) + ',\n  \"items\": [\n' + rows.join(',\n') + (rows.length > 0 ? '\n' : '') + '  ]\n}\n'
  }

  // ── v13: 상점 카탈로그 내보내기 (OP) ─────────────────────
  //   지금 서버 persistentData 에 들어 있는 상점 목록을 그대로 JSON 한 장으로 떨군다.
  //   게임 안에서 고친 가격을 GitHub(kubejs/exported/shop_catalog_export.json)에 올려 공유하는 용도.
  //   칸 구성은 "상점 백업" 파일과 같아서, 이 파일을 config/kubejs_shop_backup.json 으로 복사하면
  //   [백업 복원]으로 그대로 되살릴 수도 있다 (unitBuy / unitSell / name 은 참고용).
  // 내보내기 파일의 시간은 연도까지 적는다 (GitHub 에 올리면 언제 값인지 보이게)
  function exportStamp() {
    try {
      var d = new Date()
      return String(d.getFullYear()) + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' +
        pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds())
    } catch (e) {
      return nowStamp()
    }
  }

  function exportNameOf(entry) {
    var name = ''
    try {
      var comps = String(entry.componentsStr === undefined || entry.componentsStr === null ? '' : entry.componentsStr)
      var st = makeStack(String(entry.itemId), 1, comps)
      if (st && !st.isEmpty()) name = flattenStr(st.getHoverName().getString())
    } catch (e) { name = '' }
    if (!name) name = String(entry.itemId)
    return name
  }

  function buildExportJson(list) {
    var rows = []
    for (var i = 0; i < list.length; i++) {
      var s = list[i]
      var n = Math.max(1, Math.floor(Number(s.count) || 1))
      var buy = Math.max(0, Math.floor(Number(s.buyPrice) || 0))
      var sell = Math.max(0, Math.floor(Number(s.sellPrice) || 0))
      var fields = []
      fields.push('\"id\":' + jsonQuote(String(s.id)))
      fields.push('\"itemId\":' + jsonQuote(String(s.itemId)))
      fields.push('\"name\":' + jsonQuote(exportNameOf(s)))
      fields.push('\"count\":' + jsonInt(n))
      fields.push('\"buyPrice\":' + jsonInt(buy))
      fields.push('\"sellPrice\":' + jsonInt(sell))
      fields.push('\"unitBuy\":' + jsonInt(Math.round(buy / n)))
      fields.push('\"unitSell\":' + jsonInt(Math.round(sell / n)))
      fields.push('\"category\":' + jsonQuote(String(s.category || SHARED.classifyItemId(String(s.itemId)))))
      fields.push('\"rarity\":' + jsonQuote(String(s.rarity || 'common')))
      fields.push('\"stock\":' + jsonInt(normalizeStock(s.stock)))
      fields.push('\"components\":' + jsonQuote(normalizeComps(s.componentsStr)))
      fields.push('\"dynamic\":' + jsonInt(normalizeDynamic(s.dynamic)))
      fields.push('\"priceRate\":' + jsonInt(clampRate(s.priceRate)))
      fields.push('\"badge\":' + jsonQuote(normalizeBadge(s.badge)))
      rows.push('    {' + fields.join(', ') + '}')
    }
    return '{\n  \"version\": 2,\n  \"kind\": \"shop_catalog_export\",\n  \"exportedAt\": ' + jsonQuote(exportStamp()) +
      ',\n  \"catalogVersion\": ' + jsonInt(CATALOG_VERSION) +
      ',\n  \"count\": ' + jsonInt(list.length) +
      ',\n  \"items\": [\n' + rows.join(',\n') + (rows.length > 0 ? '\n' : '') + '  ]\n}\n'
  }

  // 아주 작은 JSON 파서 (quickjs/Rhino 어디서나 동작). 문자열·숫자·배열·객체만 다룬다.
  var JSON_TEXT = ''
  var JSON_POS = 0

  function jsonSkipWs() {
    while (JSON_POS < JSON_TEXT.length) {
      var ch = JSON_TEXT.charAt(JSON_POS)
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') { JSON_POS++; continue }
      break
    }
  }

  function jsonParseString() {
    JSON_POS++
    var out = ''
    while (JSON_POS < JSON_TEXT.length) {
      var ch = JSON_TEXT.charAt(JSON_POS)
      if (ch === '\"') { JSON_POS++; return out }
      if (ch === '\\') {
        var n = JSON_TEXT.charAt(JSON_POS + 1)
        JSON_POS += 2
        if (n === 'n') out += '\n'
        else if (n === 't') out += '\t'
        else if (n === 'r') out += '\r'
        else if (n === 'b') out += '\b'
        else if (n === 'f') out += '\f'
        else if (n === 'u') {
          var hex = JSON_TEXT.substring(JSON_POS, JSON_POS + 4)
          JSON_POS += 4
          out += String.fromCharCode(parseInt(hex, 16))
        } else out += n
        continue
      }
      out += ch
      JSON_POS++
    }
    throw new Error('JSON 문자열이 닫히지 않았습니다.')
  }

  function jsonParseNumber() {
    var start = JSON_POS
    while (JSON_POS < JSON_TEXT.length) {
      var ch = JSON_TEXT.charAt(JSON_POS)
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '+' || ch === '.' || ch === 'e' || ch === 'E') {
        JSON_POS++
        continue
      }
      break
    }
    var raw = JSON_TEXT.substring(start, JSON_POS)
    var n = Number(raw)
    if (isNaN(n)) throw new Error('JSON 숫자가 이상합니다: ' + raw)
    return n
  }

  function jsonParseValue() {
    jsonSkipWs()
    var ch = JSON_TEXT.charAt(JSON_POS)
    if (ch === '{') return jsonParseObject()
    if (ch === '[') return jsonParseArray()
    if (ch === '\"') return jsonParseString()
    if (ch === 't' && JSON_TEXT.substring(JSON_POS, JSON_POS + 4) === 'true') { JSON_POS += 4; return true }
    if (ch === 'f' && JSON_TEXT.substring(JSON_POS, JSON_POS + 5) === 'false') { JSON_POS += 5; return false }
    if (ch === 'n' && JSON_TEXT.substring(JSON_POS, JSON_POS + 4) === 'null') { JSON_POS += 4; return null }
    if (ch === '' || ch === undefined) throw new Error('JSON 이 갑자기 끝났습니다.')
    return jsonParseNumber()
  }

  function jsonParseArray() {
    JSON_POS++
    var out = []
    jsonSkipWs()
    if (JSON_TEXT.charAt(JSON_POS) === ']') { JSON_POS++; return out }
    while (JSON_POS < JSON_TEXT.length) {
      out.push(jsonParseValue())
      jsonSkipWs()
      var ch = JSON_TEXT.charAt(JSON_POS)
      if (ch === ',') { JSON_POS++; continue }
      if (ch === ']') { JSON_POS++; return out }
      throw new Error('JSON 배열 구분자가 이상합니다: ' + ch)
    }
    throw new Error('JSON 배열이 닫히지 않았습니다.')
  }

  function jsonParseObject() {
    JSON_POS++
    var out = {}
    jsonSkipWs()
    if (JSON_TEXT.charAt(JSON_POS) === '}') { JSON_POS++; return out }
    while (JSON_POS < JSON_TEXT.length) {
      jsonSkipWs()
      if (JSON_TEXT.charAt(JSON_POS) !== '\"') throw new Error('JSON 키가 문자열이 아닙니다.')
      var key = jsonParseString()
      jsonSkipWs()
      if (JSON_TEXT.charAt(JSON_POS) !== ':') throw new Error('JSON 에 ":" 가 없습니다.')
      JSON_POS++
      out[key] = jsonParseValue()
      jsonSkipWs()
      var ch = JSON_TEXT.charAt(JSON_POS)
      if (ch === ',') { JSON_POS++; continue }
      if (ch === '}') { JSON_POS++; return out }
      throw new Error('JSON 객체 구분자가 이상합니다: ' + ch)
    }
    throw new Error('JSON 객체가 닫히지 않았습니다.')
  }

  function jsonParse(text) {
    JSON_TEXT = String(text === undefined || text === null ? '' : text)
    JSON_POS = 0
    return jsonParseValue()
  }

  function writeTextFile(path, text) {
    // 1) KubeJS JsonIO.write 우선
    var viaJsonIO = safe('backup.jsonio', () => {
      if (typeof JsonIO === 'undefined' || !JsonIO || typeof JsonIO.write !== 'function') return false
      if (!GsonJsonParser) return false
      var el = GsonJsonParser.parseString(String(text))
      if (!el) return false
      JsonIO.write(path, el)
      return true
    })
    if (viaJsonIO === true) return true

    if (!FilesApi || !PathsApi) return false

    // 2) java.nio.file.Files (UTF-8)
    var viaFiles = safe('backup.files.write', () => {
      var p = PathsApi.get(path)
      var dir = p.getParent()
      if (dir) FilesApi.createDirectories(dir)
      FilesApi.writeString(p, String(text), CharsetsApi.UTF_8)
      return true
    })
    if (viaFiles === true) return true

    // 3) 옛 자바 호환 (writeString 이 없을 때)
    var viaBytes = safe('backup.files.writeBytes', () => {
      var p2 = PathsApi.get(path)
      var dir2 = p2.getParent()
      if (dir2) FilesApi.createDirectories(dir2)
      FilesApi.write(p2, String(text).getBytes('UTF-8'))
      return true
    })
    if (viaBytes === true) return true
    return false
  }

  function readTextFile(path) {
    // 1) KubeJS JsonIO.read 우선 (JsonObject → 문자열)
    var viaJsonIO = safe('backup.jsonio.read', () => {
      if (typeof JsonIO === 'undefined' || !JsonIO || typeof JsonIO.read !== 'function') return ''
      var obj = JsonIO.read(path)
      if (!obj) return ''
      return String(obj.toString ? obj.toString() : obj)
    })
    if (viaJsonIO) return String(viaJsonIO)

    if (!FilesApi || !PathsApi) return ''

    // 2) java.nio.file.Files (UTF-8)
    var viaFiles = safe('backup.files.read', () => {
      var p = PathsApi.get(path)
      if (!FilesApi.exists(p)) return ''
      return String(FilesApi.readString(p, CharsetsApi.UTF_8))
    })
    if (viaFiles) return String(viaFiles)

    // 3) 옛 자바 호환
    var viaBytes = safe('backup.files.readBytes', () => {
      var p2 = PathsApi.get(path)
      if (!FilesApi.exists(p2)) return ''
      var bytes = FilesApi.readAllBytes(p2)
      var out = ''
      for (var i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i])
      return out
    })
    if (viaBytes) return String(viaBytes)
    return ''
  }

  function itemFromBackup(raw, fallbackId) {
    if (!raw) return null
    var itemId = String(raw.itemId === undefined || raw.itemId === null ? '' : raw.itemId).trim()
    if (!itemId) return null
    if (itemId.indexOf(':') < 0) itemId = 'minecraft:' + itemId
    // v16: 날고기·날생선은 복원하지 않는다 (예전 백업 파일을 그대로 되살려도 상점에 다시 들어오지 않게)
    if (REMOVED_RAW_MEAT[itemId]) return null
    // v17: 구운 고기·생선 7종과 Create 품목 35종도 복원하지 않는다
    if (REMOVED_COOKED[itemId]) return null
    if (REMOVED_CREATE[itemId]) return null
    var comps = normalizeComps(raw.components)
    var count = Math.max(1, Math.min(64, Math.floor(Number(raw.count) || 1)))
    var st = null
    try { st = makeStack(itemId, count, comps) } catch (e) { st = null }
    if (!st || st.isEmpty()) return null
    var stored = readComponents(st)
    var cat = String(raw.category === undefined || raw.category === null ? '' : raw.category)
    var one = {
      id: String(raw.id === undefined || raw.id === null ? fallbackId : raw.id),
      itemId: itemId,
      count: count,
      buyPrice: clampPrice(raw.buyPrice),
      sellPrice: clampPrice(raw.sellPrice),
      category: (cat && cat !== 'auto' && cat !== 'all') ? normalizeCategory(cat, itemId) : SHARED.classifyItemId(itemId),
      rarity: String(raw.rarity || '').trim() || rarityOfStack(st),
      stock: normalizeStock(Number(raw.stock === undefined || raw.stock === null ? -1 : raw.stock)),
      componentsStr: stored,
      dynamic: normalizeDynamic(raw.dynamic),
      priceRate: clampRate(raw.priceRate),
      badge: normalizeBadge(raw.badge),
      periodBuy: clampVolume(raw.periodBuy),
      periodSell: clampVolume(raw.periodSell)
    }
    // v15: 옛 백업(count > 1)도 개당으로 환산해 복원한다
    toUnitEntry(one)
    // v16: 강화 재료 5종은 항상 '강화' 카테고리로 (예전 백업이 '기타'로 들고 있어도)
    if (ENHANCE_ITEM_IDS[itemId]) one.category = ENHANCE_CATEGORY
    // v16: 빵이 v15 값(30/60) 그대로인 백업이면 새 매입가(16)로 — 관리자 수정본은 그대로
    if (itemId === 'minecraft:bread') {
      // v17 시점 값(30)으로 복원한다 — v25 5배 상향은 새 백업의 값 그대로 쓰는 복원 경로에서는 강제하지 않는다
      var bWant = 30
      var bSell = Math.floor(Number(one.sellPrice) || 0)
      var bBuy = Math.floor(Number(one.buyPrice) || 0)
      if (bSell === BREAD_RAISE_PREV[0] || bSell === BREAD_REPRICE_PREV[0]) {
        if (bBuy === BREAD_REPRICE_PREV[1]) one.sellPrice = bWant
      }
    }
    // v17: 광물 28종은 백업에서도 '구매 불가'로 복원한다 (매입가·재고 등은 백업 값 그대로)
    var soMin = SELL_ONLY_MINERAL[itemId]
    if (soMin) {
      var minRowB = catalogRowOf(itemId)
      var minWantB = minRowB ? Math.max(0, Math.floor(Number(minRowB[2]) || 0)) : Math.floor(Number(one.sellPrice) || 0)
      one.buyPrice = 0
      if (Math.floor(Number(one.sellPrice) || 0) === 0 && minWantB > 0) one.sellPrice = minWantB
    }
    // v17: 식재료 21종은 판매 전용으로 복원한다 (백업 속 값이 v16 기본값 그대로이거나 매입가가 0 인 경우)
    var soPrev = SELL_ONLY_PREV[itemId]
    if (soPrev) {
      var soSellB = Math.floor(Number(one.sellPrice) || 0)
      var soBuyB = Math.floor(Number(one.buyPrice) || 0)
      var soRowB = catalogRowOf(itemId)
      var soWantB = soRowB ? Math.max(0, Math.floor(Number(soRowB[2]) || 0)) : soSellB
      if (soBuyB === 0 || soSellB === 0 || (soBuyB === soPrev[1] && soSellB === soPrev[0])) {
        one.buyPrice = 0
        if (soSellB === 0 && soWantB > 0) one.sellPrice = soWantB
      }
    }
    // v21: 모드 음식·요리·와인은 백업에서도 '구매 불가'로 복원한다 (매입가·재고 등은 백업 값 그대로)
    if (isSellOnlyModFood(itemId, one.category)) {
      var mfRowB = catalogRowOf(itemId)
      var mfWantB = mfRowB ? Math.max(0, Math.floor(Number(mfRowB[2]) || 0)) : Math.floor(Number(one.sellPrice) || 0)
      one.buyPrice = 0
      if (Math.floor(Number(one.sellPrice) || 0) === 0 && mfWantB > 0) one.sellPrice = mfWantB
    }
    // 감사 수정: 엔더 진주·식재료도 옛 백업에서 구매가가 되살아나지 않게 한다
    if (SELL_ONLY_PEARL[itemId] || SELL_ONLY_PREV[itemId]) {
      var soRowC = catalogRowOf(itemId)
      var soWantC = soRowC ? Math.max(0, Math.floor(Number(soRowC[2]) || 0)) : Math.floor(Number(one.sellPrice) || 0)
      one.buyPrice = 0
      if (Math.floor(Number(one.sellPrice) || 0) === 0 && soWantC > 0) one.sellPrice = soWantC
    }
    // v25: 구매 전용(부싯돌·소금)은 백업에서도 매입가 0 · 구매가가 비면 카탈로그 구매가로 복원한다
    if (isPurchaseOnlyItem(itemId)) {
      var poRowB = catalogRowOf(itemId)
      var poBuyB = poRowB ? Math.max(0, Math.floor(Number(poRowB[3]) || 0)) : Math.floor(Number(one.buyPrice) || 0)
      one.sellPrice = 0
      if (!(Math.floor(Number(one.buyPrice) || 0) > 0)) one.buyPrice = poBuyB
    }
    return one
  }

  // ── v9: 1시간 자동 시세 변동 ────────────────────────────
  // 시세 이력 — 쉼표로 이은 정수(50~200) 문자열 ↔ 정수 배열. 최대 HIST_MAX 개만 남긴다.
  function parseHistList(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var out = []
    if (!s) return out
    var parts = s.split(',')
    for (var i = 0; i < parts.length; i++) {
      var t = String(parts[i]).trim()
      if (!t) continue
      var n = Math.round(Number(t))
      if (isNaN(n)) continue
      out.push(clampRate(n))
    }
    if (out.length > HIST_MAX) out = out.slice(out.length - HIST_MAX)
    return out
  }

  function normalizeHist(raw) {
    return parseHistList(raw).join(',')
  }

  // 시세 값 하나를 뒤에 붙인다. skipSame 이면 직전 값과 같을 때는 그대로 둔다.
  function histAppend(raw, rate, skipSame) {
    var vals = parseHistList(raw)
    var v = clampRate(rate)
    if (skipSame && vals.length > 0 && vals[vals.length - 1] === v) return vals.join(',')
    vals.push(v)
    if (vals.length > HIST_MAX) vals = vals.slice(vals.length - HIST_MAX)
    return vals.join(',')
  }

  function marketNow() {
    try { return Number(Date.now()) } catch (e) { return 0 }
  }

  function marketDrift() {
    var span = MARKET_DRIFT_PCT * 2 + 1
    return Math.floor(Math.random() * span) - MARKET_DRIFT_PCT
  }

  // 동적 상품 하나를 한 시간치 정산한다. 바뀐 폭(%)을 돌려준다.
  //   1) 지난 1시간 거래량(구매-판매 묶음)이 순매수면 상승, 순매도면 하락 압력
  //   2) 거래가 없어도 ±MARKET_DRIFT_PCT 만큼 자연 변동
  //   3) 100%(기본가) 쪽으로 편차의 일부만큼 완만히 회귀
  //   4) 결과는 50~200% 로 자르고, 거래량은 0으로 되돌린다
  function settleMarketHour(entry) {
    var before = clampRate(entry.priceRate)
    var net = clampVolume(entry.periodBuy) - clampVolume(entry.periodSell)
    var flow = 0
    if (net > 0) flow = Math.min(MARKET_VOLUME_CAP, net * MARKET_VOLUME_STEP)
    else if (net < 0) flow = Math.max(-MARKET_VOLUME_CAP, net * MARKET_VOLUME_STEP)

    var pull = 0
    var diff = before - 100
    if (diff !== 0) {
      var back = Math.round(Math.abs(diff) * MARKET_PULL_RATIO)
      if (back < 1) back = 1
      pull = diff > 0 ? -back : back
    }

    entry.priceRate = clampRate(before + flow + marketDrift() + pull)
    entry.periodBuy = 0
    entry.periodSell = 0
    return clampRate(entry.priceRate) - before
  }

  // 상점 화면을 열어 둔 클라이언트에게만 새 시세를 밀어 준다 (화면이 닫혀 있으면 클라이언트가 무시한다)
  function onlinePlayers(server) {
    var list = []
    var src = null
    try { src = server.players } catch (e) { src = null }
    if (!src) {
      try { src = server.playerList.players } catch (e2) { src = null }
    }
    if (!src) return list
    try {
      if (typeof src.size === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) list.push(src.get(i))
      } else if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) list.push(src[j])
      } else if (typeof src.forEach === 'function') {
        src.forEach(function (pl) { list.push(pl) })
      }
    } catch (e3) {
      return []
    }
    return list
  }

  function pushMarketUpdate(server, shop) {
    var list = onlinePlayers(server)
    if (list.length < 1) return 0
    var text = encodeShopText(shop)
    var payload = {}
    putChunked(payload, 'shopText', text)
    var sent = 0
    for (var k = 0; k < list.length; k++) {
      var p = list[k]
      if (!p) continue
      try {
        p.sendData('shop:market_update', payload)
        sent++
      } catch (e3) {}
    }
    return sent
  }

  function runMarketTick(server) {
    var root = server.persistentData
    var now = marketNow()
    if (!(now > 0)) return
    var last = 0
    try {
      if (root.contains(MARKET_TICK_KEY)) last = Number(root.getLong(MARKET_TICK_KEY))
    } catch (e) {
      last = 0
    }
    // 첫 실행이거나 서버 시계가 뒤로 갔다면 지금을 기준점으로만 적어 둔다
    if (!(last > 0) || last > now) {
      root.putLong(MARKET_TICK_KEY, now)
      return
    }
    if (now - last < MARKET_INTERVAL_MS) return

    var shop = loadShop(server)
    var hasDynamic = false
    for (var d = 0; d < shop.length; d++) {
      if (normalizeDynamic(shop[d].dynamic) === 1) { hasDynamic = true; break }
    }
    root.putLong(MARKET_TICK_KEY, now)

    // 서버가 오래 꺼져 있었으면 폭주하지 않게 최대 MARKET_MAX_CATCHUP 시간분만 정산한다
    var steps = Math.floor((now - last) / MARKET_INTERVAL_MS)
    if (steps > MARKET_MAX_CATCHUP) steps = MARKET_MAX_CATCHUP
    if (steps < 1) steps = 1

    var before = []
    for (var b = 0; b < shop.length; b++) before.push(clampRate(shop[b].priceRate))

    for (var h = 0; h < steps; h++) {
      if (hasDynamic) {
        for (var i = 0; i < shop.length; i++) {
          if (normalizeDynamic(shop[i].dynamic) !== 1) continue
          settleMarketHour(shop[i])
        }
      }
      // 시세 이력 — 정산한 시간마다 전 품목의 현재 시세를 한 점씩 기록한다 (동적 품목이 없어도 기록)
      for (var hi = 0; hi < shop.length; hi++) {
        shop[hi].hist = histAppend(shop[hi].hist, shop[hi].priceRate, false)
      }
    }

    var touched = 0
    for (var t = 0; t < shop.length; t++) {
      if (before[t] !== clampRate(shop[t].priceRate)) touched++
    }

    saveShop(server, shop)
    if (touched < 1) return
    pushMarketUpdate(server, shop)
    console.info('[Shop] 시세 자동 변동: ' + steps + '시간분 정산, ' + touched + '개 상품 갱신')
  }

  // 60초마다 시각만 확인하고, 1시간이 지났을 때만 실제로 정산한다 (매 tick 비용 없음)
  var marketTickCounter = 0
  ServerEvents.tick(event => {
    marketTickCounter = marketTickCounter + 1
    if (marketTickCounter % MARKET_CHECK_TICKS !== 0) return
    safe('market_tick', () => {
      var server = null
      try { server = event.server } catch (e) { server = null }
      if (!server) return
      runMarketTick(server)
    })
  })

  // ── v10: /상점 진단 — 은행 연동 상태를 그대로 보여 준다 ──────────
  function njMark(v) { return v ? 'O' : 'X' }

  function njTell(p, s) {
    var text = String(s === undefined || s === null ? '' : s)
    try {
      if (typeof Text !== 'undefined' && Text && typeof Text.of === 'function') {
        p.tell(Text.of(text))
        return
      }
    } catch (e) {}
    try { p.tell(text) } catch (e2) {}
  }

  function njDiagnose(player) {
    njInit()
    var lines = []
    lines.push('[상점 진단]')
    var W = walletObj()
    lines.push('지갑: ' + njMark(!!(W && W.srv && typeof W.srv.getBalance === 'function')) +
      ' · 저장소: persistentData "raks_wallet"')
    var uuid = njUuidOf(player)
    lines.push('내 UUID: ' + (uuid ? String(uuid) : '없음'))
    var info = njResolve(player)
    lines.push('조회 경로: ' + (info.steps.length > 0 ? info.steps.join(' > ') : '없음'))
    lines.push('내 지갑: ' + (info.account ? '찾음' : '없음'))
    if (info.account) lines.push('잔액: ' + SHARED.formatMoney(balanceOf(info.account)) + '원')
    var server = njServerOf(player)
    if (server && W && W.srv && typeof W.srv.getAll === 'function') {
      var allW = W.getAll(server)
      var cntW = 0
      for (var wk in allW) if (Object.prototype.hasOwnProperty.call(allW, wk)) cntW++
      lines.push('지갑 등록 인원: ' + cntW + '명')
    }
    lines.push('아이템 ID 목록: ' + (itemIdSet() ? (ITEM_ID_SET_SIZE + '종') : '확인 불가'))
    if (server) {
      var journal = journalLines(server)
      lines.push('거래 저널 미완료: ' + journal.length + '건')
      var from = Math.max(0, journal.length - 5)
      for (var ji = from; ji < journal.length; ji++) lines.push('  ' + journal[ji])
    }
    return lines
  }

  ServerEvents.commandRegistry(event => {
    var Commands = event.commands
    event.register(
      Commands.literal('상점')
        .executes(ctx => {
          var p = ctx.source.player
          if (!p) return 0
          if (blockIfMaintenance(ctx.source.server, p)) return 1
          if (rateLimited(p, 'open', 1000)) {
            njTell(p, '[상점] 잠시 후 다시 열어 주세요.')
            return 1
          }
          // 일반 상점(/상점)은 NPC 전용 필터를 끈다
          NPC_SHOP[uuidOfPlayer(p)] = ''
          sendShopState(ctx.source.server, p, '', false, '')
          return 1
        })
        .then(Commands.literal('점검')
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            if (!isOp(p)) {
              njTell(p, '관리자(OP) 전용 명령입니다.')
              return 0
            }
            var server = ctx.source.server
            var on = setShopMaintenance(server, !isShopMaintenance(server))
            njTell(p, on
              ? '[상점] 점검 모드를 켰습니다. 일반 유저는 상점을 열거나 거래할 수 없습니다.'
              : '[상점] 점검 모드를 껐습니다. 상점을 다시 이용할 수 있습니다.')
            try { console.info('[Shop] 점검 모드 ' + (on ? 'ON' : 'OFF') + ' by ' + playerName(p)) } catch (e) {}
            // 전원 공지 + 점검 시작 시 비OP의 열려 있는 상점 창 강제 종료
            try {
              var players = onlinePlayers(server)
              for (var i = 0; i < players.length; i++) {
                var q = players[i]
                if (q === p) continue
                njTell(q, on ? '[상점] 점검을 시작합니다. 상점이 닫힙니다.' : '[상점] 점검이 끝나 상점을 다시 이용할 수 있습니다.')
                if (on && !isOp(q)) {
                  try { q.sendData('shop:close', {}) } catch (e2) {}
                }
              }
            } catch (e3) {}
            return 1
          })
        )
        .then(Commands.literal('진단')
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            // 진단은 계좌 캐시를 비우고 잔액/저널을 보여 주므로 OP 전용
            if (!isOp(p)) {
              njTell(p, '관리자(OP) 전용 명령입니다.')
              return 0
            }
            var lines = njDiagnose(p)
            for (var i = 0; i < lines.length; i++) njTell(p, lines[i])
            try { console.info('[Shop] 진단: ' + lines.join(' | ')) } catch (e) {}
            return 1
          })
        )
        .then(Commands.literal('내보내기')
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            if (!isOp(p)) {
              njTell(p, '관리자(OP) 전용 명령입니다.')
              return 0
            }
            var server = ctx.source.server
            // 지금 저장된 상점 그대로(이관·보충 포함)를 내보낸다
            var shop = loadShop(server)
            var text = buildExportJson(shop)
            if (!writeTextFile(CONFIG.EXPORT_PATH, text)) {
              njTell(p, '[상점] 내보내기 실패 — 파일을 쓰지 못했습니다. (' + CONFIG.EXPORT_PATH + ')')
              try { console.error('[Shop] 카탈로그 내보내기 실패 → ' + CONFIG.EXPORT_PATH) } catch (e0) {}
              return 0
            }
            njTell(p, '[상점] 상점 ' + shop.length + '개 품목을 내보냈습니다.')
            njTell(p, '[상점] 파일: ' + CONFIG.EXPORT_PATH + ' (게임 폴더 기준)')
            try { console.info('[Shop] 카탈로그 내보내기 ' + shop.length + '개 → ' + CONFIG.EXPORT_PATH + ' by ' + playerName(p)) } catch (e1) {}
            return 1
          })
        )
    )
  })

  NetworkEvents.dataReceived('shop:refresh', event => safe('refresh', () => {
    if (rateLimited(event.player, 'refresh', 1000)) return
    if (blockIfMaintenance(event.server, event.player)) return
    // v15: 같은 틱에 새로고침이 여러 번 오면 한 번만 (화면 전체를 다시 보내는 비싼 요청)
    if (dupRequest(event.server, event.player, 'refresh', '')) return
    sendShopState(event.server, event.player, '')
  }))

  // ── 구매: id + qty(묶음 수) ───────────────────────────────
  NetworkEvents.dataReceived('shop:buy', event => safe('buy', () => {
    var p = event.player
    var server = event.server
    if (rateLimited(p, 'trade', 250)) return
    if (blockIfMaintenance(server, p)) return
    var shopId = nbtStr(event.data, 'id')
    var qty = parseQty(nbtNum(event.data, 'qty', 0))
    if (qty < 1) {
      sendShopState(server, p, '수량이 올바르지 않습니다. (1~999개)')
      return
    }
    if (dupRequest(server, p, 'buy', shopId + ':' + qty)) return

    var shop = loadShop(server)
    var entry = findEntry(shop, shopId)
    // 판매전용 규칙은 저장된 구매가와 무관하게 거래 시점에 강제한다
    if (!entry || entry.buyPrice <= 0 || isSellOnlyEntry(entry)) {
      sendShopState(server, p, '구매할 수 없는 상품입니다.')
      return
    }
    if (entry.stock === 0) {
      sendShopState(server, p, '품절된 상품입니다.')
      return
    }
    if (entry.stock > 0 && entry.stock < qty) {
      sendShopState(server, p, '재고가 부족합니다. (남은 재고: ' + entry.stock + '개)')
      return
    }

    // v15: 개당 거래 — unit 은 1 (예전 묶음 값을 개당으로 환산해 두었으므로 항상 1)
    var unit = Math.max(1, Math.floor(Number(entry.count) || 1))
    var totalItems = unit * qty
    var unitPrice = appliedPrice(entry.buyPrice, entry.priceRate)
    // v19: 동적 상품은 개당 시세를 단계 적용해 합산한다 (고정가는 단가 x 수량 그대로)
    var totalPrice = steppedTotal(entry, entry.buyPrice, qty, 1)
    var rateBefore = clampRate(entry.priceRate)

    // 인챈트·커스텀 데이터가 있는 상품은 지급 전에 복원이 되는지 먼저 확인한다
    var probe = makeStack(entry.itemId, 1, entry.componentsStr)
    if (!probe || probe.isEmpty()) {
      sendShopState(server, p, '이 상품의 커스텀 데이터를 복원하지 못했습니다. (관리자에게 알려 주세요)')
      return
    }

    if (!getBankAccount(p)) {
      sendShopState(server, p, '지갑을 찾지 못했습니다. (관리자에게 알려 주세요)')
      return
    }
    var bal = getBalance(p)
    if (bal < totalPrice) {
      sendShopState(server, p, '잔액이 부족합니다. (필요: ' + SHARED.formatMoney(totalPrice) + '원 / 보유: ' + SHARED.formatMoney(bal) + '원)')
      return
    }

    // 인벤토리 공간이 부족해도 구매를 막지 않는다 — 들어가는 만큼 넣고 남는 수량은 우편함으로 보낸다.
    var txId = journalAdd(server, p, 'buy', totalPrice, entry.itemId + ' x' + totalItems)
    if (!deductMoney(p, totalPrice)) {
      journalRemove(server, txId)
      sendShopState(server, p, '지갑 결제에 실패했습니다.')
      return
    }

    var added = giveItems(p, entry, totalItems)
    var overflowCount = Math.max(0, totalItems - added)
    var mailedOk = true
    var mailWhy = ''
    if (overflowCount > 0) {
      var mailRes = sendOverflowMail(p, [entryMailRec(entry, overflowCount)],
        '구매한 상품 (' + entryDisplayName(entry, probe) + ')',
        '인벤토리가 가득 차 우편함으로 보낸 구매 상품입니다.\n' +
          entryDisplayName(entry, probe) + ' x' + overflowCount + '\n/우편함 에서 받아 주세요.',
        'shop-buy:' + txId)
      mailedOk = !!(mailRes && mailRes.ok)
      if (!mailedOk) mailWhy = (mailRes && mailRes.why ? String(mailRes.why) : '')
    }

    if (!mailedOk) {
      // 우편 저장 실패 — 인벤에 들어간 만큼만 회수하고 전액 환불한다 (복사·손실 없음)
      var takenBack = added > 0 ? takeGivenItems(p, entry, added) : 0
      var refund = depositExact(p, totalPrice)
      if (refund.ok && takenBack >= added) {
        journalRemove(server, txId)
        sendShopState(server, p, '우편함 저장에 실패해 구매를 취소했습니다.' + (mailWhy ? (' (' + mailWhy + ')') : ''))
      } else {
        // 환불/회수 실패 — 저널을 남겨 운영자가 확인할 수 있게 한다
        sendShopState(server, p, '구매 취소 중 환불에 문제가 생겼습니다. 관리자에게 알려 주세요. (기록 ' + txId + ')')
      }
      return
    }
    journalRemove(server, txId)

    var changed = false
    if (entry.stock >= 0) {
      entry.stock = Math.max(0, entry.stock - qty)
      changed = true
    }
    // 5번: 변동 상품은 구매할수록 시세가 오르고, 그 거래량은 1시간 정산에 반영된다
    if (entry.dynamic === 1) {
      // 시세 이력: 이력이 비어 있으면 거래 직전 시세(rateBefore)부터 남겨 변화가 바로 보이게 한다
      entry.hist = histAppend(entry.hist, rateBefore, true)
      entry.priceRate = clampRate(rateBefore + RATE_STEP * qty)
      entry.periodBuy = clampVolume(entry.periodBuy + qty)
      entry.hist = histAppend(entry.hist, entry.priceRate, true)
      changed = true
    }
    if (changed) saveShop(server, shop)

    pushLog(server, p, '구매', entry.itemId, logLabelOf(entry, probe), totalItems, totalPrice)
    auditLog({ kind: 'shop_buy', player: playerName(p), uuid: String(p.uuid || ''), counterparty: '상점',
      item: entry.itemId, count: totalItems, amount: -totalPrice,
      balanceBefore: bal, balanceAfter: getBalance(p), ref: txId, note: logLabelOf(entry, probe) })

    var rateNote = ''
    if (entry.dynamic === 1) {
      var d = entry.priceRate - rateBefore
      rateNote = ' [시세 ' + (d >= 0 ? '+' : '') + d + '% → ' + entry.priceRate + '%]'
    }
    var mailNote = overflowCount > 0 ? (' (인벤토리 초과분 ' + overflowCount + '개는 우편함으로 발송)') : ''
    sendShopState(server, p, '구매 완료! ' + entryDisplayName(entry, probe) + ' ' + qty + '개 (-' + SHARED.formatMoney(totalPrice) + '원)' + rateNote + mailNote)
  }))

  // ══════════════════════════════════════════════════════════════
  // v12.1 — 생활 숙련 판매 보너스 — 전체 생활 **총합 레벨 10당 +1%** (형락님 확정)
  //   예) 총합 Lv.50 → +5% (배율 105%) · Lv.120 → +12% (112%) · 최대 총합 500 → +50% (150%)
  //   계산은 Life_Shared_v4.sellBonusPct 한 곳 — 생활 화면 표기와 실제 입금액이 같은 식
  //   global.LifeShared 가 없거나 저장값이 깨졌으면 100% — 안전 폴백
  // ══════════════════════════════════════════════════════════════
  var LIFE_PCT_MIN = 100
  var LIFE_PCT_MAX = 150
  var LIFE_SKILL_KEY = 'life_skills'

  function lifeSellPct(player) {
    var LS = null
    try { LS = global.LifeShared } catch (e0) { LS = null }
    if (!LS || typeof LS.parseSkills !== 'function' || !LS.SKILLS) return 100
    var text = ''
    try { text = nbtStr(player.persistentData, LIFE_SKILL_KEY) } catch (e1) { text = '' }
    if (!text) return 100
    var skills = null
    try { skills = LS.parseSkills(text) } catch (e2) { skills = null }
    if (!skills) return 100
    var bonus = -1
    if (typeof LS.sellBonusPct === 'function') {
      try { bonus = Math.floor(Number(LS.sellBonusPct(skills))) } catch (eSh) { bonus = -1 }
    }
    if (!(bonus >= 0)) {
      // 폴백 — 총합 단계 10당 +1%
      var sum = 0
      for (var i = 0; i < LS.SKILLS.length; i++) {
        var cur = skills[LS.SKILLS[i].id]
        var lv = 1
        try {
          if (LS.clampLevel) lv = Number(LS.clampLevel(cur ? cur.level : 1))
          else lv = Math.floor(Number(cur ? cur.level : 1) || 1)
        } catch (e3) { lv = 1 }
        if (!(lv >= 1)) lv = 1
        if (lv > 50) lv = 50
        sum += lv
      }
      bonus = Math.floor(sum / 10)
    }
    var pct = 100 + bonus
    if (pct < LIFE_PCT_MIN) pct = LIFE_PCT_MIN
    if (pct > LIFE_PCT_MAX) pct = LIFE_PCT_MAX
    return pct
  }

  function runSell(p, server, shop, entry, qty, action) {
    var unit = Math.max(1, Math.floor(Number(entry.count) || 1))
    var totalItems = unit * qty
    // 감사 수정: 팔 수 있는 스택만 계획한다 — 인챈트/각인/커스텀 데이터와
    // 내용물 든 가방, 내구도가 닳은 장비(2026-12-19)는 제외한다.
    var plan = planSell(p, entry, totalItems)
    if (plan.total < totalItems) {
      var hint = ''
      if (plan.excludedDamaged > 0) hint = ' (내구도가 닳은 장비는 판매할 수 없습니다. 수리 후 판매해 주세요. 손상 ' + plan.excludedDamaged + '개)'
      else if (entry.componentsStr) hint = ' (인챈트·커스텀 데이터가 똑같은 것만 팔 수 있습니다)'
      else if (plan.excludedContents > 0) hint = ' (내용물이 든 가방·상자는 팔 수 없습니다. 안을 먼저 비워 주세요)'
      else if (plan.excludedValuable > 0) hint = ' (인챈트·각인 등 데이터가 붙은 장비는 일반가로 팔 수 없습니다)'
      sendShopState(server, p, '아이템이 부족합니다. (필요: ' + totalItems + '개 / 팔 수 있는 보유: ' + plan.total + '개)' + hint)
      return
    }
    if (!getBankAccount(p)) {
      sendShopState(server, p, '지갑을 찾지 못했습니다. (관리자에게 알려 주세요)')
      return
    }
    var unitPrice = appliedPrice(entry.sellPrice, entry.priceRate)
    // v12: 생활 숙련 판매 보너스 — 화면 가격에 배율을 곱해 실제 입금액을 정한다
    var lifePct = lifeSellPct(p)
    var rateBefore = clampRate(entry.priceRate)
    // v19 단계 합산 — 팔 수 있는 스택은 모두 온전한 장비라 factor 는 1 (곱셈은 그대로 둠)
    var weighted = 0
    var unitIndex = 0
    for (var li = 0; li < plan.lines.length; li++) {
      var line = plan.lines[li]
      for (var u = 0; u < line.take; u++) {
        var stepPrice = entry.dynamic === 1
          ? appliedPrice(entry.sellPrice, rateBefore - RATE_STEP * unitIndex)
          : unitPrice
        weighted += stepPrice * line.factor
        unitIndex++
      }
    }
    var income = Math.floor(weighted * lifePct / 100)
    if (income < 1 && unitPrice > 0) income = 1

    var auditBalBefore = getBalance(p)
    var txId = journalAdd(server, p, 'sell', income, entry.itemId + ' x' + totalItems)
    if (!takeSellPlan(plan)) {
      journalRemove(server, txId)
      sendShopState(server, p, '아이템을 꺼내지 못했습니다.')
      return
    }
    var dep = depositExact(p, income)
    if (!dep.ok) {
      if (dep.delta > 0) {
        // 일부만 입금되고 회수도 안 됐다 — 아이템을 돌려주면 돈+아이템 복사가
        // 되므로 돌려주지 않고, 모자란 금액을 저널에 남긴다.
        pushLog(server, p, action || '판매', entry.itemId,
          logLabelOf(entry, makeStack(entry.itemId, 1, entry.componentsStr)), totalItems, dep.delta)
        auditLog({ kind: 'shop_sell_partial', player: playerName(p), uuid: String(p.uuid || ''), counterparty: '상점',
          item: entry.itemId, count: totalItems, amount: dep.delta,
          balanceBefore: auditBalBefore, balanceAfter: getBalance(p), ref: txId, note: '입금 일부만 처리' })
        sendShopState(server, p, '입금이 일부만 처리됐습니다. (' + SHARED.formatMoney(dep.delta) +
          '원 입금, 나머지는 기록 ' + txId + ' 로 남겼으니 관리자에게 알려 주세요)')
        return
      }
      // 입금 실패 → 꺼낸 스택을 원래 상태 그대로 되돌린다(새 아이템 지급이 아님)
      if (restoreSellPlan(plan)) {
        journalRemove(server, txId)
        sendShopState(server, p, '지갑 입금에 실패했습니다.')
      } else {
        sendShopState(server, p, '입금 실패 후 아이템 반환에 문제가 생겼습니다. 관리자에게 알려 주세요. (기록 ' + txId + ')')
      }
      return
    }
    journalRemove(server, txId)
    // 5번: 변동 상품은 팔수록 시세가 내리고, 그 거래량은 1시간 정산에 반영된다
    if (entry.dynamic === 1) {
      entry.hist = histAppend(entry.hist, rateBefore, true)
      entry.priceRate = clampRate(rateBefore - RATE_STEP * qty)
      entry.periodSell = clampVolume(entry.periodSell + qty)
      entry.hist = histAppend(entry.hist, entry.priceRate, true)
      saveShop(server, shop)
    }
    pushLog(server, p, action || '판매', entry.itemId, logLabelOf(entry, makeStack(entry.itemId, 1, entry.componentsStr)), totalItems, income)
    auditLog({ kind: action === '전부판매' ? 'shop_sell_all' : 'shop_sell', player: playerName(p), uuid: String(p.uuid || ''),
      counterparty: '상점', item: entry.itemId, count: totalItems, amount: income,
      balanceBefore: auditBalBefore, balanceAfter: getBalance(p), ref: txId,
      note: logLabelOf(entry, makeStack(entry.itemId, 1, entry.componentsStr)) })
    var rateNote = ''
    if (entry.dynamic === 1) {
      var d = entry.priceRate - rateBefore
      rateNote = ' [시세 ' + (d >= 0 ? '+' : '') + d + '% → ' + entry.priceRate + '%]'
    }
    var lifeNote = lifePct === 100 ? '' : (' [생활 숙련 ' + lifePct + '%]')
    var dmgNote = plan.excludedDamaged > 0 ? ' (내구도가 닳은 장비 ' + plan.excludedDamaged + '개는 판매 불가로 남겼습니다)' : ''
    sendShopState(server, p, '판매 완료! ' + qty + '개 (+' + SHARED.formatMoney(income) + '원)' + lifeNote + rateNote + dmgNote)
  }

  // ── 판매: id + qty(개수) ───────────────────────────────
  NetworkEvents.dataReceived('shop:sell', event => safe('sell', () => {
    var p = event.player
    var server = event.server
    if (rateLimited(p, 'trade', 250)) return
    if (blockIfMaintenance(server, p)) return
    var shopId = nbtStr(event.data, 'id')
    var qty = parseQty(nbtNum(event.data, 'qty', 0))
    if (qty < 1) {
      sendShopState(server, p, '수량이 올바르지 않습니다. (1~999개)')
      return
    }
    if (dupRequest(server, p, 'sell', shopId + ':' + qty)) return

    var shop = loadShop(server)
    var entry = findEntry(shop, shopId)
    if (!entry || entry.sellPrice <= 0) {
      sendShopState(server, p, '판매할 수 없는 상품입니다.')
      return
    }
    runSell(p, server, shop, entry, qty, '판매')
  }))
  // ── 전부 팔기: 서버가 센 보유 수량만큼 ─────────
  NetworkEvents.dataReceived('shop:sell_all', event => safe('sell_all', () => {
    var p = event.player
    var server = event.server
    if (rateLimited(p, 'trade', 250)) return
    if (blockIfMaintenance(server, p)) return
    var shopId = nbtStr(event.data, 'id')
    if (dupRequest(server, p, 'sell_all', shopId)) return

    var shop = loadShop(server)
    var entry = findEntry(shop, shopId)
    if (!entry || entry.sellPrice <= 0) {
      sendShopState(server, p, '판매할 수 없는 상품입니다.')
      return
    }
    var unit = Math.max(1, Math.floor(Number(entry.count) || 1))
    // 전부 팔기도 팔 수 있는 것만 센다 (인챈트/각인/내용물 든 것은 남긴다)
    var have = countSellable(p, entry)
    var bundles = Math.floor(have / unit)
    if (bundles < 1) {
      var dmgHave = countDamagedFor(p, entry)
      var hint = entry.componentsStr ? ' (인챈트·커스텀 데이터가 똑같은 것만 팔 수 있습니다)'
        : (dmgHave > 0 ? ' (내구도가 닳은 장비는 판매할 수 없습니다. 수리 후 판매해 주세요. 손상 ' + dmgHave + '개)'
          : ' (인챈트·각인·내용물이 든 아이템은 일반가로 팔 수 없습니다)')
      sendShopState(server, p, '팔 수 있는 아이템이 부족합니다. (팔 수 있는 보유: ' + have + '개)' + hint)
      return
    }
    runSell(p, server, shop, entry, Math.min(bundles, MAX_QTY), '전부판매')
  }))

  // ── 8번: 장바구니 결제 (전 항목 검증 → 한 번에 결제) ──────
  function parseCartText(raw) {
    var out = []
    var s = String(raw === undefined || raw === null ? '' : raw)
    var rows = s.split('\n')
    for (var i = 0; i < rows.length; i++) {
      var row = String(rows[i]).trim()
      if (!row) continue
      var idx = row.lastIndexOf(':')
      if (idx <= 0) continue
      var id = String(row.substring(0, idx)).trim()
      if (!id) continue
      // v15: 0·음수·소수·NaN 같은 수량은 담지 않는다
      var qty = parseQty(row.substring(idx + 1))
      if (qty < 1) continue
      var merged = false
      for (var j = 0; j < out.length; j++) {
        if (out[j].id === id) {
          out[j].qty = Math.min(MAX_QTY, out[j].qty + qty)
          merged = true
          break
        }
      }
      if (!merged) {
        if (out.length >= MAX_CART_LINES) continue
        out.push({ id: id, qty: qty })
      }
    }
    return out
  }

  NetworkEvents.dataReceived('shop:buy_cart', event => safe('buy_cart', () => {
    var p = event.player
    var server = event.server
    if (rateLimited(p, 'trade', 250)) return
    if (blockIfMaintenance(server, p)) return
    var cartText = nbtStr(event.data, 'itemsText')
    var lines = parseCartText(cartText)

    if (lines.length < 1) {
      sendShopState(server, p, '장바구니가 비어 있습니다.')
      return
    }
    if (lines.length > MAX_CART_LINES) {
      sendShopState(server, p, '장바구니에 담을 수 있는 상품이 너무 많습니다.')
      return
    }
    if (dupRequest(server, p, 'buy_cart', textKey(cartText))) return

    var shop = loadShop(server)
    var plan = []
    var total = 0
    var totalItemsAll = 0

    // 1단계: 모든 항목 검증 (여기서 실패하면 아무것도 바꾸지 않는다)
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i]
      var entry = findEntry(shop, line.id)
      if (!entry || entry.buyPrice <= 0 || isSellOnlyEntry(entry)) {
        sendShopState(server, p, '구매할 수 없는 상품이 장바구니에 있습니다. (' + line.id + ')')
        return
      }
      var probe = makeStack(entry.itemId, 1, entry.componentsStr)
      if (!probe || probe.isEmpty()) {
        sendShopState(server, p, '커스텀 데이터를 복원하지 못한 상품이 있습니다. (' + entryDisplayName(entry, null) + ')')
        return
      }
      if (entry.stock === 0) {
        sendShopState(server, p, '품절된 상품이 있습니다. (' + entryDisplayName(entry, probe) + ')')
        return
      }
      if (entry.stock > 0 && entry.stock < line.qty) {
        sendShopState(server, p, '재고가 부족합니다. (' + entryDisplayName(entry, probe) + ' · 남은 재고 ' + entry.stock + '개)')
        return
      }
      var unit = Math.max(1, Math.floor(Number(entry.count) || 1))
      var unitPrice = appliedPrice(entry.buyPrice, entry.priceRate)
      var items = unit * line.qty
      // v19: 장바구니도 동적 상품은 개당 시세 단계 합산 (단일 구매와 같은 규칙)
      var lineCost = steppedTotal(entry, entry.buyPrice, line.qty, 1)
      plan.push({
        entry: entry,
        qty: line.qty,
        unit: unit,
        unitPrice: unitPrice,
        items: items,
        cost: lineCost,
        ms: maxStackOf(entry),
        name: logLabelOf(entry, probe)
      })
      total += lineCost
      totalItemsAll += items
    }

    if (!(total > 0)) {
      sendShopState(server, p, '결제할 금액이 없습니다.')
      return
    }

    // 2단계: 인벤토리 공간은 보지 않는다 — 모자란 만큼은 지급 후 우편함으로 보낸다

    // 3단계: 잔액
    if (!getBankAccount(p)) {
      sendShopState(server, p, '지갑을 찾지 못했습니다. (관리자에게 알려 주세요)')
      return
    }
    var bal = getBalance(p)
    if (bal < total) {
      sendShopState(server, p, '잔액이 부족합니다. (필요: ' + SHARED.formatMoney(total) + '원 / 보유: ' + SHARED.formatMoney(bal) + '원)')
      return
    }

    // 4단계: 결제 → 지급 (지급이 실패하면 전부 되돌린다)
    var txId = journalAdd(server, p, 'buy_cart', total, plan.length + '종 ' + totalItemsAll + '개')
    if (!deductMoney(p, total)) {
      journalRemove(server, txId)
      sendShopState(server, p, '지갑 결제에 실패했습니다.')
      return
    }

    // 감사 수정: Inventory.add 반환값만 믿지 않고 줄마다 실제로 늘어난
    // 개수를 센다(giveItems). 인벤토리에 못 들어간 몫은 우편함으로 보낸다.
    var givenByKey = {}
    var givenEntryByKey = {}
    var overflowItems = []
    var overflowTotal = 0
    for (var g = 0; g < plan.length; g++) {
      var pl = plan[g]
      var got = giveItems(p, pl.entry, pl.items)
      var key = String(pl.entry.itemId) + '\u0001' + compsKey(pl.entry.componentsStr)
      givenByKey[key] = (givenByKey[key] || 0) + got
      givenEntryByKey[key] = pl.entry
      if (got < pl.items) {
        var rest = pl.items - got
        overflowItems.push(entryMailRec(pl.entry, rest))
        overflowTotal += rest
      }
    }

    var mailedOk = true
    var mailWhy = ''
    if (overflowItems.length > 0) {
      var mailRes = sendOverflowMail(p, overflowItems,
        '장바구니 구매 상품',
        '인벤토리가 가득 차 우편함으로 보낸 구매 상품입니다. (총 ' + overflowTotal + '개)\n/우편함 에서 받아 주세요.',
        'shop-cart:' + txId)
      mailedOk = !!(mailRes && mailRes.ok)
      if (!mailedOk) mailWhy = (mailRes && mailRes.why ? String(mailRes.why) : '')
    }

    if (!mailedOk) {
      // 우편 저장 실패 — 지급된 일반 아이템만 회수하고 전액 환불한다
      // (원래 있던 인챈트/손상 장비는 회수하지 않는다)
      var rollbackOk = true
      for (var rk in givenByKey) {
        if (givenByKey[rk] > 0) {
          var tookBack = takeGivenItems(p, givenEntryByKey[rk], givenByKey[rk])
          if (tookBack < givenByKey[rk]) rollbackOk = false
        }
      }
      var refund = depositExact(p, total)
      if (refund.ok && rollbackOk) {
        journalRemove(server, txId)
        sendShopState(server, p, '우편함 저장에 실패해 장바구니 결제를 취소했습니다.' + (mailWhy ? (' (' + mailWhy + ')') : ''))
      } else {
        sendShopState(server, p, '장바구니 취소 중 환불에 문제가 생겼습니다. 관리자에게 알려 주세요. (기록 ' + txId + ')')
      }
      return
    }
    journalRemove(server, txId)

    // 5단계: 재고·시세·기록 반영
    for (var c = 0; c < plan.length; c++) {
      var pe = plan[c].entry
      if (pe.stock >= 0) pe.stock = Math.max(0, pe.stock - plan[c].qty)
      if (pe.dynamic === 1) {
        var ratePe = clampRate(pe.priceRate)
        pe.hist = histAppend(pe.hist, ratePe, true)
        pe.priceRate = clampRate(ratePe + RATE_STEP * plan[c].qty)
        pe.periodBuy = clampVolume(pe.periodBuy + plan[c].qty)
        pe.hist = histAppend(pe.hist, pe.priceRate, true)
      }
    }
    saveShop(server, shop)

    for (var lg = 0; lg < plan.length; lg++) {
      pushLog(server, p, '구매', plan[lg].entry.itemId, plan[lg].name, plan[lg].items, plan[lg].cost)
    }
    var auditCartItems = []
    for (var ag = 0; ag < plan.length; ag++) auditCartItems.push(plan[ag].entry.itemId + 'x' + plan[ag].items)
    auditLog({ kind: 'shop_buy_cart', player: playerName(p), uuid: String(p.uuid || ''), counterparty: '상점',
      item: auditCartItems.join(','), count: totalItemsAll, amount: -total,
      balanceBefore: bal, balanceAfter: getBalance(p), ref: txId, note: plan.length + '종 장바구니 결제' })

    // v11: 결제가 끝났으니 서버에 저장된 장바구니도 비운다 (클라이언트는 clearCart 로 비운다)
    saveCartText(p, '')

    sendShopState(server, p, '장바구니 결제 완료! ' + plan.length + '종 ' + totalItemsAll + '개 (-' + SHARED.formatMoney(total) + '원)' +
      (overflowTotal > 0 ? (' (인벤토리 초과분 ' + overflowTotal + '개는 우편함으로 발송)') : ''), true)
  }))

  // ── v11: 장바구니 저장 — 담기·수량·빼기·비우기 때마다 클라이언트가 보낸다 ──
  //     저장만 하고 화면은 다시 보내지 않는다 (응답을 보내면 상점 창이 새로 열리거나 깜빡인다)
  // v15 — 긴 문자열을 중복 요청 판정용 짧은 키로
  function textKey(s) {
    var t = String(s === undefined || s === null ? '' : s)
    var h = 5381
    for (var i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) | 0
    return String(t.length) + ':' + String(h)
  }

  // v15 — 장바구니 서버 저장
  NetworkEvents.dataReceived('shop:save_cart', event => safe('save_cart', () => {
    var p = event.player
    if (!p) return
    if (rateLimited(p, 'save_cart', 50)) return
    if (blockIfMaintenance(event.server, p)) return
    var raw = nbtStr(event.data, 'itemsText')
    if (raw.length > CART_TEXT_MAX) raw = raw.substring(0, CART_TEXT_MAX)
    var text = encodeCartLines(cleanCartLines(parseCartText(raw)))
    if (text === getCartRaw(p)) return   // 같은 내용이면 다시 쓰지 않는다
    saveCartText(p, text)
  }))

  // ── 즐겨찾기 토글: id ─────────────────────────────────────
  NetworkEvents.dataReceived('shop:toggle_fav', event => safe('toggle_fav', () => {
    var p = event.player
    var server = event.server
    if (rateLimited(p, 'fav', 500)) return
    var shopId = nbtStr(event.data, 'id')
    // v15: 더블 클릭으로 같은 틱에 두 번 오면 켰다 꺼지는 일이 없게 한 번만 처리
    if (dupRequest(server, p, 'toggle_fav', shopId)) return

    var shop = loadShop(server)
    var entry = findEntry(shop, shopId)
    if (!entry) {
      sendShopState(server, p, '상품을 찾지 못했습니다.')
      return
    }

    var favs = getFavs(p)
    var next = []
    var removed = false
    for (var i = 0; i < favs.length; i++) {
      if (favs[i] === shopId) {
        removed = true
      } else {
        next.push(favs[i])
      }
    }
    if (!removed) next.push(shopId)
    // v15: 즐겨찾기는 200개까지만 (저장 데이터가 끝없이 커지지 않게)
    if (next.length > 200) next = next.slice(next.length - 200)
    saveFavs(p, next)
    sendShopState(server, p, removed ? '즐겨찾기에서 뺐습니다.' : '즐겨찾기에 추가했습니다.')
  }))

  // 관리자 변경으로 새로 생기는 가격 위반만 골라낸다 (기존 위반 때문에
  // unrelated 한 수정까지 막히지 않게). 위반이 새로 생기면 변경을 거부한다.
  function newAuditViolations(beforeList, afterList) {
    var before = auditShopPrices(beforeList)
    var seen = {}
    for (var i = 0; i < before.length; i++) seen[before[i]] = true
    var after = auditShopPrices(afterList)
    var out = []
    for (var j = 0; j < after.length; j++) {
      if (!seen[after[j]]) out.push(after[j])
    }
    return out
  }

  function priceRejectMsg(buyPrice, sellPrice) {
    return '매입가는 구매가보다 충분히 낮아야 합니다. (숙련 105% 기준 매입 x 1.05 < 구매, ' +
      '구매 ' + buyPrice + '원이면 매입 최대 ' + maxSellPriceFor(buyPrice) + '원)'
  }

  // ── 거래 기록 비우기: OP 전용 ─────────────────────────────
  NetworkEvents.dataReceived('shop:admin_clear_logs', event => safe('admin_clear_logs', () => {
    var p = event.player
    var server = event.server
    if (rateLimited(p, 'admin:admin_clear_logs', 500)) return
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    server.persistentData.put('shop_logs', new McListTag())
    sendShopState(server, p, '거래 기록을 비웠습니다.')
  }))

  // ── 상품 등록: itemId, count, buyPrice, sellPrice, category, stock, componentsStr, dynamic, priceRate, badge ──
  NetworkEvents.dataReceived('shop:admin_add', event => safe('admin_add', () => {
    var p = event.player
    var server = event.server
    if (rateLimited(p, 'admin:admin_add', 500)) return
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    var itemId = nbtStr(event.data, 'itemId').trim()
    var count = UNIT_COUNT
    var buyPrice = clampPrice(nbtNum(event.data, 'buyPrice', 0))
    var sellPrice = clampPrice(nbtNum(event.data, 'sellPrice', 0))
    if (!pricePairOk(buyPrice, sellPrice)) {
      sendShopState(server, p, priceRejectMsg(buyPrice, sellPrice))
      return
    }
    var chosenCat = nbtStr(event.data, 'category')
    var stock = normalizeStock(nbtNum(event.data, 'stock', -1))
    var compsRaw = normalizeComps(nbtStr(event.data, 'componentsStr'))
    var dyn = hasKey(event.data, 'dynamic') ? normalizeDynamic(nbtNum(event.data, 'dynamic', 0)) : 0
    var rate = hasKey(event.data, 'priceRate') ? clampRate(nbtNum(event.data, 'priceRate', 100)) : 100
    var badge = hasKey(event.data, 'badge') ? normalizeBadge(nbtStr(event.data, 'badge')) : ''
    if (!itemId) {
      sendShopState(server, p, '아이템 ID가 비어 있습니다.')
      return
    }
    if (itemId.indexOf(':') < 0) itemId = 'minecraft:' + itemId
    if (!itemIdSet()) {
      sendShopState(server, p, '아이템 ID 목록을 확인할 수 없어 지금은 등록할 수 없습니다. 잠시 후 다시 시도해 주세요.')
      return
    }
    var stack = null
    try { stack = makeStack(itemId, count, compsRaw) } catch (e) {}
    if (!stack || stack.isEmpty()) {
      sendShopState(server, p, compsRaw ? ('커스텀 데이터를 복원하지 못했습니다: ' + itemId) : ('유효하지 않은 아이템 ID: ' + itemId))
      return
    }
    var stored = readComponents(stack)
    var finalCat = (chosenCat && chosenCat !== 'auto' && chosenCat !== 'all') ? chosenCat : SHARED.classifyItemId(itemId)
    if (buyPrice > 0 && isSellOnlyItem(itemId, finalCat)) {
      sendShopState(server, p, '판매전용 상품은 구매가를 정할 수 없습니다. (구매가 0으로 등록해 주세요)')
      return
    }
    var shop = loadShop(server)
    var newEntry = {
      id: nextId(server, shop),
      itemId: itemId,
      count: count,
      buyPrice: buyPrice,
      sellPrice: sellPrice,
      category: finalCat,
      rarity: rarityOfStack(stack),
      stock: stock,
      componentsStr: stored,
      dynamic: dyn,
      priceRate: rate,
      badge: badge,
      periodBuy: 0,
      periodSell: 0,
      hist: ''
    }
    // 분해/가공/동적 펌프 차익이 새로 생기는 등록은 거부한다
    var violationsAdd = newAuditViolations(shop, shop.concat([newEntry]))
    if (violationsAdd.length > 0) {
      sendShopState(server, p, '가격 차익이 생겨 등록할 수 없습니다. (' + violationsAdd.join(' | ') + ')')
      return
    }
    shop.push(newEntry)
    saveShop(server, shop)
    var extra = ''
    if (newEntry.dynamic === 1) extra = ' [시세변동 ' + newEntry.priceRate + '%]'
    if (newEntry.badge) extra = extra + ' [' + badgeLabel(newEntry.badge) + ']'
    sendShopState(server, p, '상점에 상품을 추가했습니다! (' + entryDisplayName(newEntry, stack) + ')' + extra)
  }))

  // ── 상품 수정: id, count, buyPrice, sellPrice, category, stock, componentsStr, dynamic, priceRate, badge ──
  NetworkEvents.dataReceived('shop:admin_edit', event => safe('admin_edit', () => {
    var p = event.player
    var server = event.server
    if (rateLimited(p, 'admin:admin_edit', 500)) return
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    var shopId = nbtStr(event.data, 'id')
    var count = UNIT_COUNT
    var buyPrice = clampPrice(nbtNum(event.data, 'buyPrice', 0))
    var sellPrice = clampPrice(nbtNum(event.data, 'sellPrice', 0))
    if (!pricePairOk(buyPrice, sellPrice)) {
      sendShopState(server, p, priceRejectMsg(buyPrice, sellPrice))
      return
    }
    var chosenCat = nbtStr(event.data, 'category')
    var stock = normalizeStock(nbtNum(event.data, 'stock', -1))
    var compsRaw = normalizeComps(nbtStr(event.data, 'componentsStr'))

    var shop = loadShop(server)
    var entry = findEntry(shop, shopId)
    if (!entry) {
      sendShopState(server, p, '수정할 상품을 찾지 못했습니다.')
      return
    }
    var finalCat = (chosenCat && chosenCat !== 'auto' && chosenCat !== 'all')
      ? chosenCat : SHARED.classifyItemId(entry.itemId)
    if (buyPrice > 0 && isSellOnlyItem(entry.itemId, finalCat)) {
      sendShopState(server, p, '판매전용 상품은 구매가를 정할 수 없습니다. (구매가 0으로 수정해 주세요)')
      return
    }
    // 후보 객체로 먼저 검증하고, 통과한 뒤에만 실제 항목을 바꾼다
    // (캐시된 목록을 검증 전에 오염시키지 않기 위해)
    var rateOldE = clampRate(entry.priceRate)
    var candidate = {}
    for (var fk in entry) candidate[fk] = entry[fk]
    if (compsRaw) {
      var st = makeStack(entry.itemId, 1, compsRaw)
      if (!st || st.isEmpty()) {
        sendShopState(server, p, '커스텀 데이터를 복원하지 못했습니다. (' + entry.itemId + ')')
        return
      }
      candidate.componentsStr = readComponents(st)
    }
    candidate.count = count
    candidate.buyPrice = buyPrice
    candidate.sellPrice = sellPrice
    candidate.stock = stock
    candidate.category = finalCat
    if (hasKey(event.data, 'dynamic')) {
      var newDyn = normalizeDynamic(nbtNum(event.data, 'dynamic', 0))
      if (newDyn === 1 && entry.dynamic !== 1) {
        candidate.priceRate = 100
        candidate.periodBuy = 0
        candidate.periodSell = 0
      }
      candidate.dynamic = newDyn
    }
    if (hasKey(event.data, 'priceRate')) candidate.priceRate = clampRate(nbtNum(event.data, 'priceRate', entry.priceRate))
    if (hasKey(event.data, 'badge')) candidate.badge = normalizeBadge(nbtStr(event.data, 'badge'))

    var candidateList = []
    for (var ci = 0; ci < shop.length; ci++) {
      candidateList.push(shop[ci] === entry ? candidate : shop[ci])
    }
    var violationsEdit = newAuditViolations(shop, candidateList)
    if (violationsEdit.length > 0) {
      sendShopState(server, p, '가격 차익이 생겨 수정할 수 없습니다. (' + violationsEdit.join(' | ') + ')')
      return
    }
    for (var ak in candidate) entry[ak] = candidate[ak]
    // 관리자 수정으로 시세가 실제로 바뀌었으면(동적 전환·수동 시세 변경) 이력에 한 점 남긴다
    entry.hist = histAppend(entry.hist, rateOldE, true)
    entry.hist = histAppend(entry.hist, entry.priceRate, true)
    saveShop(server, shop)
    sendShopState(server, p, '상품을 수정했습니다. (' + entryDisplayName(entry, makeStack(entry.itemId, 1, entry.componentsStr)) + ')')
  }))

  NetworkEvents.dataReceived('shop:admin_remove', event => safe('admin_remove', () => {
    var p = event.player
    var server = event.server
    if (rateLimited(p, 'admin:admin_remove', 500)) return
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    var shopId = nbtStr(event.data, 'id')
    var shop = loadShop(server)
    var next = []
    var removed = false
    for (var i = 0; i < shop.length; i++) {
      if (shop[i].id === shopId) {
        removed = true
      } else {
        next.push(shop[i])
      }
    }
    if (!removed) {
      sendShopState(server, p, '삭제할 상품을 찾지 못했습니다.')
      return
    }
    saveShop(server, next)
    sendShopState(server, p, '상점 상품을 삭제했습니다.')
  }))

  // ── 9번: 노출 순서 이동 (id, dir: -1 = 위 / 1 = 아래) ─────
  NetworkEvents.dataReceived('shop:admin_move', event => safe('admin_move', () => {
    var p = event.player
    var server = event.server
    if (rateLimited(p, 'admin:admin_move', 150)) return
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    var shopId = nbtStr(event.data, 'id')
    var dir = nbtNum(event.data, 'dir', 0) < 0 ? -1 : 1
    var shop = loadShop(server)
    var idx = -1
    for (var i = 0; i < shop.length; i++) {
      if (shop[i].id === shopId) { idx = i; break }
    }
    if (idx < 0) {
      sendShopState(server, p, '옮길 상품을 찾지 못했습니다.')
      return
    }
    var target = idx + dir
    if (target < 0 || target >= shop.length) {
      sendShopState(server, p, dir < 0 ? '이미 맨 위에 있습니다.' : '이미 맨 아래에 있습니다.')
      return
    }
    var tmp = shop[idx]
    shop[idx] = shop[target]
    shop[target] = tmp
    saveShop(server, shop)
    sendShopState(server, p, '상품 순서를 ' + (dir < 0 ? '위로' : '아래로') + ' 옮겼습니다.')
  }))

  // ── 12번: 백업 저장 (OP) ─────────────────────────────────
  NetworkEvents.dataReceived('shop:admin_backup', event => safe('admin_backup', () => {
    var p = event.player
    var server = event.server
    if (rateLimited(p, 'admin:admin_backup', 1000)) return
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    var shop = loadShop(server)
    var text = buildBackupJson(shop)
    if (!writeTextFile(CONFIG.BACKUP_PATH, text)) {
      sendShopState(server, p, '백업 파일을 쓰지 못했습니다. (' + CONFIG.BACKUP_PATH + ')')
      return
    }
    sendShopState(server, p, '상품 ' + shop.length + '개를 백업했습니다. (' + CONFIG.BACKUP_PATH + ')')
  }))

  // ── 12번: 백업 복원 (OP) ─────────────────────────────────
  NetworkEvents.dataReceived('shop:admin_restore', event => safe('admin_restore', () => {
    var p = event.player
    var server = event.server
    if (rateLimited(p, 'admin:admin_restore', 1000)) return
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    if (!itemIdSet()) {
      sendShopState(server, p, '아이템 ID 목록을 확인할 수 없어 지금은 복원할 수 없습니다. 잠시 후 다시 시도해 주세요.')
      return
    }
    var text = readTextFile(CONFIG.BACKUP_PATH)
    if (!text) {
      sendShopState(server, p, '백업 파일이 없습니다. 먼저 [백업 저장]을 눌러 주세요.')
      return
    }
    var doc = null
    try {
      doc = jsonParse(text)
    } catch (e) {
      console.error('[Shop] 백업 JSON 읽기 실패: ' + e)
      sendShopState(server, p, '백업 파일 형식이 올바르지 않습니다.')
      return
    }
    var rows = null
    if (doc && doc.items && doc.items.length !== undefined) rows = doc.items
    else if (doc && doc.length !== undefined && doc.length >= 0 && !doc.items) rows = doc
    if (!rows) {
      sendShopState(server, p, '백업 파일에 상품 목록(items)이 없습니다.')
      return
    }

    var restored = []
    var seen = {}
    var nextNum = 0
    var skipped = 0
    var meatSkipped = 0
    var modSkipped = 0
    for (var i = 0; i < rows.length; i++) {
      // v16: 날고기·날생선 줄은 복원 대상에서 빠진다(위 itemFromBackup 도 같은 규칙)
      var rawId16 = String(rows[i] && rows[i].itemId !== undefined && rows[i].itemId !== null ? rows[i].itemId : '').trim()
      if (rawId16 && rawId16.indexOf(':') < 0) rawId16 = 'minecraft:' + rawId16
      if (REMOVED_RAW_MEAT[rawId16]) { meatSkipped++; continue }
      // v17: 구운 고기·생선과 Create 품목도 복원하지 않는다
      if (REMOVED_COOKED[rawId16] || REMOVED_CREATE[rawId16]) { modSkipped++; continue }
      var one = null
      try { one = itemFromBackup(rows[i], '') } catch (e2) { one = null }
      if (!one) { skipped++; continue }
      var id = String(one.id)
      if (!id || seen[id] || idNum(id) <= 0) {
        nextNum = nextNum + 1
        while (seen['s' + nextNum]) nextNum = nextNum + 1
        id = 's' + nextNum
      }
      one.id = id
      seen[id] = true
      var k = idNum(id)
      if (k > nextNum) nextNum = k
      restored.push(one)
    }

    if (restored.length < 1) {
      sendShopState(server, p, '복원할 상품이 없습니다. (파일을 확인해 주세요)')
      return
    }

    // 감사 수정: 옛 백업의 역전 가격·판매전용 구매가(엔더 진주)·원목 옛 가격
    // (기계톱 차익)이 되살아나지 않게 가격 규칙을 강제하고 저장한다.
    var priceFixes = sanitizeShopPrices(restored, true)
    server.persistentData.putInt('shop_next_id', nextNum)
    saveShop(server, restored)
    if (priceFixes.length > 0) {
      console.warn('[Shop] 백업 복원 가격 보정 ' + priceFixes.length + '건 → ' + priceFixes.join(' | '))
      njTell(p, '[상점] 백업 가격 보정 ' + priceFixes.length + '건 (역전/판매전용/분해 차익)')
    }
    var auditRestore = auditShopPrices(restored)
    if (auditRestore.length > 0) njTell(p, '[상점] 가격 점검: ' + auditRestore.join(' | '))
    var msg = '상품 ' + restored.length + '개를 백업에서 복원했습니다.'
    if (skipped > 0) msg = msg + ' (잘못된 항목 ' + skipped + '개 제외)'
    if (meatSkipped > 0) msg = msg + ' (날고기·날생선 ' + meatSkipped + '개 제외)'
    if (modSkipped > 0) msg = msg + ' (구운 고기·Create 품목 ' + modSkipped + '개 제외)'
    if (priceFixes.length > 0) msg = msg + ' (가격 보정 ' + priceFixes.length + '건)'
    sendShopState(server, p, msg)
  }))

  // 로그아웃하면 NPC 상점 모드 기록을 지운다
  try {
    PlayerEvents.loggedOut(function (event) {
      try {
        var pl = event ? event.player : null
        if (pl) delete NPC_SHOP[uuidOfPlayer(pl)]
      } catch (e0) {}
    })
  } catch (eLogout) {}

  // ── TownNpc_Server_v1.js 연결 (global 새 키 없이 ShopShared 객체의 속성만 채운다) ──
  try {
    if (SHARED) {
      SHARED.srv = {
        openNpcShop: openNpcShop,
        NPC_SHOP_KEYS: NPC_SHOP_KEYS,
        RESET_TICKET_PRICES: RESET_TICKET_PRICES
      }
    }
  } catch (eExp) { console.error('[Shop] ShopShared.srv 내보내기 실패: ' + eExp) }
})()
