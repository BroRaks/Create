# 🏪 RRPG 전용 상인 상점 (무기 · 갑옷 · 잡화) — `RpgShop`

모험가 마을 상인 NPC 3명(무기상인 · 갑옷상인 · 잡화상인)이 여는 **RRPG 전용 상점**.
생활 월드 상점(`Shop_Server_v12.js` · `Shop_Client_v21.js` · `Shop_Shared_v2.js`)과는 완전히 분리되어 있고,
**'원' 지갑(`global.RaksWallet`)만 그대로 공유**한다. (2026-12-24)

## 파일 세트

| 경로 | 내용 |
|------|------|
| `pack/kubejs/startup_scripts/RpgShop_Shared_v1.js` | `global.RpgShop` — 상점 3종 · 카탈로그(갑옷 32 = 기본 16 + Lv.20 16 · 잡화 12) · 가격표 · 필터 · 툴팁 상세 · 채널 (`rpgshop:open` · `rpgshop:sync` · `rpgshop:buy`) |
| `pack/kubejs/server_scripts/RpgShop_Server_v1.js` | `RpgShop.srv` — `openShop` · 구매 검증(세션 · RRPG 차원 · NPC 12칸 · 품목 · 수량 · 잔액) · 지갑 차감 · 인벤 지급 · 우편 초과분 · 실패 시 회수/환불 |
| `pack/kubejs/client_scripts/RpgShop_Client_v1.js` | `RpgShop.cli` — 베이지 & 올리브 상점 창 (설계 420×240 · 화면에 맞게 스케일) |
| `pack/kubejs/server_scripts/TownNpc_Server_v1.js` | 상인 3명 우클릭 → `RpgShop.srv.openShop(player, 'weapon'\|'armor'\|'general')` (기존 `ShopShared.openNpcShop` 연결 제거) |

`Shop_Server_v12.js` · `Shop_Client_v21.js` · `Shop_Shared_v2.js` 는 **건드리지 않았다.**

## 상점별 품목

### 무기상인 (`weapon`) — RRPG 직업 전용 무기 59종

- `RpgWeapon.JOB_WEAPONS`(직업 전용 무기표)와 100% 같은 목록 — 커스텀 RPG 무기 49종(`RpgCustomWeapons`) + 직업 Lv.1 기본 무기 5종
  (`warrior_sword` · `rogue_dagger` · `archer_bow` · `mage_staff` · `shaman_talisman`) + `mycelia_halberd` + 바닐라 직업 무기 4종(`mace` · `trident` · `bow` · `crossbow`).
- 직업 탭: **전체 · 전사(4) · 도적(13) · 궁수(11) · 법사(31)**
- 정렬: **필요 레벨 오름차순** → 직업 순 → 이름 순
- 생활 건축·농사·음식 잡템 0개. 공용 바닐라 검 6종(나무~네더라이트 검)은 이 상점에 넣지 않았다.

### 갑옷상인 (`armor`) — RRPG 직업 전용 방어구 32종 (기본 Lv.5 16 + Lv.20 16)

- `RpgJob.JOBS` 의 직업 장비 4부위 × 4직업 + **Lv.20 세트 4부위 × 4직업**(2026-12-25 · `gear20`). 다른 직업 갑옷도 살 수 있고, 적용은 RRPG에서 직업이 맞을 때만(`RpgGearStats.pieceDefense` 그대로).
- 직업 탭(전체/전사/도적/궁수/법사) + **부위 필터(전체/투구/갑옷/바지/신발)** — 직업 탭 8종(기본 4 + Lv.20 4) · 부위 탭 8종

### 잡화상인 (`general`) — RRPG 포션 8종 + 초기화권 4종

- 카테고리 탭: **전체 · 포션 · 초기화권**
- 가격은 기존 상점 v27 값 그대로.

## 가격표 (원 · 임시 가격 — `RpgShop_Shared_v1.js` 숫자만 고치면 된다)

### 무기 — 필요 레벨 기준

| 필요 레벨 | 가격 | 예 |
|---|---:|---|
| Lv.1 | 10,000 | 전사 검 · 도적 단검 · 궁수 활 · 법사 지팡이 · 일반 등급 커스텀 무기 |
| Lv.5 | 45,000 | 고급 등급 커스텀 무기 · 석궁 |
| Lv.10 | 150,000 | 희귀 등급 커스텀 무기 · 철퇴 |
| Lv.12 | 220,000 | 삼지창 |
| Lv.15 | 500,000 | 전설 등급 커스텀 무기 |
| 예외 | 600,000 | `kubejs:mycelia_halberd` (균사왕의 도끼창) |

### 갑옷 — 부위 방어력 기준

| 방어력 | 가격 |
|---:|---:|
| +1 | 18,000 |
| +2 | 30,000 |
| +3 | 48,000 |

- 세트 합계: 전사 126,000(방어 8) · 도적 84,000(5) · 궁수 102,000(6) · 법사 72,000(4)

### 갑옷 — Lv.20 세트 (등급 전설 · 배지 `Lv.20` · 필요 레벨 Lv.20)

| 방어력 | 2 | 3 | 4 | 5 |
|---|---:|---:|---:|---:|
| 부위 가격 | 120,000 | 180,000 | 240,000 | 320,000 |

- 세트 합계: 전사 800,000(방어 13) · 궁수 600,000(10) · 도적 540,000(9) · 법사 480,000(8)
- 4부위 풀세트 시 세트 보너스(최대 체력 · 도적 치명타 +2%p) — `docs/rpg-lv20-armor.md`

### 잡화 — 기존 가격 그대로 (구매 전용 · 판매 없음)

| 아이템 ID | 이름 | 가격 |
|-----------|------|-----:|
| `kubejs:potion_hp_minor` / `potion_mp_minor` | 하급 체력 / 마나 물약 | 120 |
| `kubejs:potion_hp_mid` / `potion_mp_mid` | 중급 체력 / 마나 물약 | 320 |
| `kubejs:potion_hp_major` / `potion_mp_major` | 상급 체력 / 마나 물약 | 800 |
| `kubejs:potion_tonic_power` / `potion_tonic_guard` | 전투의 비약 / 수호의 비약 | 650 |
| `kubejs:job_reset_ticket` | 직업 초기화권 | 120,000 |
| `kubejs:stat_reset_ticket` | 스탯 초기화권 | 50,000 |
| `kubejs:skill_reset_ticket` | 스킬 초기화권 | 50,000 |
| `kubejs:adv_change_ticket` | 전직 초기화권 | 80,000 |

## UI (클라이언트 `RpgShop_Client_v1.js`)

- 설계 **420 × 240** · 화면에 맞게 통째로 스케일(최대 2.2배) · 베이지 & 올리브 팔레트(대장장이 카드 · 능력치 창과 동일)
- 헤더: 상점 아이콘 + 제목(`무기 상인` / `갑옷 상인` / `잡화 상인`) + `RRPG 전용 · …` + [✕]
- 탭 줄(오른쪽에 `1 / 5` 페이지 표시) · 갑옷은 부위 필터 줄 하나 더
- 격자: 카드 **4열 × 3행 (96×45)** — 아이콘 + 이름 + 가격 + [구매] 버튼
  - 아이콘 아래 작은 배지: 무기 `Lv.N` · 갑옷 부위 · 잡화 종류(체력/마나/비약/초기화)
  - 잔액이 모자라면 **빨간색 [잔액 부족]** 버튼(클릭해도 패킷을 보내지 않음)
  - 마우스 휠로 행 단위 스크롤 · 오른쪽 얇은 스크롤바
- **호버 툴팁** (마우스를 올린 카드 위에 떠서 따라옴): 이름(등급 색) · 전용 직업/레벨 · 능력치(공격력 · 공격 속도 / 원거리 공격력 / 방어력 · 세트 합계 / 회복량 · 쿨타임) · 설명 · 가격(잡화 수량 ×N 합계) · 보유 잔액/구매 가능 여부
- 하단 바: 🪙 **보유 골드(원)** 실시간 표시 · 잡화는 **수량 [1][5][10]** 선택(버튼 라벨 `구매 ×N`) · 오른쪽에 결과/안내 문구
- 닫기: `ESC` · `E` · [✕]. 바깥 클릭으로는 닫지 않는다(실수 방지)
- 카탈로그는 클라이언트가 startup `RpgShop` 에서 직접 읽는다 — 서버는 `{ shop, balance, msg }` 만 보낸다 (큰 페이로드 없음)

## 서버 검증 (`RpgShop_Server_v1.js`)

1. **세션** — 그 상인이 연 상점(`openShop`)에서만 구매 요청을 받는다.
2. **차원** — `kubejs:rrpg` 에서만.
3. **거리** — 해당 NPC(무기·갑옷·잡화)의 좌표(TownNpcCore)에서 **3D 12칸 이내**.
4. **품목** — 그 상점 카탈로그에 있는 아이템만 (무기 상점에서 포션 구매 불가).
5. **수량** — 정수 1~10(잡화) · 무기·갑옷은 1. `0` · 음수 · 소수 · 11 이상 거부.
6. **잔액** — `RaksWallet.getBalance` 확인 후 `RaksWallet.deduct` + 전후 잔액 델타 검증(어긋나면 되돌림).
7. **지급** — 실제로 늘어난 개수를 세어 확인. 최대 스택(무기·갑옷 1 · 포션·초기화권 16) 단위.
8. **오버플로우** — 인벤토리에 못 들어간 수량은 `Mail.srv.sendOverflow` 로 우편함 발송(발신자 `RRPG 상점`).
   우편함 저장이 실패하면 방금 넣은 만큼 회수(`removeItems`) + 전액 환불(`RaksWallet.deposit`).
9. **중복·연타** — 같은 틱 중복 요청 무시 · 구매 200ms · 열기 300ms 속도 제한.

결과는 `rpgshop:sync { shop, balance, msg, ok }` 로 돌아가고, 클라이언트는 잔액과 하단 문구를 갱신한다.

## QA

- `KJS_REPO=work/Create_rpgshop python3 rpgshop_qa/run_qa.py` — 정적 + QuickJS 서버 통합(153) + 클라 UI(128) **328 checks ALL PASS**
- `KJS_REPO=work/Create_rpgshop python3 town_npc_qa/run_qa.py` — 674 checks ALL PASS (상인 3명 → RpgShop 전환 반영)
- `KJ_PACK=work/Create_rpgshop/pack/kubejs python3 audit_qa/run_all.py` — **9/9 ALL PASS**
- 미리보기: `python3 rpgshop_qa/preview.py` → `downloads/RRPG_전용상점_3종_미리보기.png`
