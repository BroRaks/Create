# 📖 인벤토리 도감 탭 — 도감 v2 (생활 도감 / RRPG 도감 차원 분리 · 3열 수집 도감 · 2026-12-24)

NeoForge 1.21.1 / KubeJS 2101.7.2. 인벤토리 8탭 사이드 독(`도감` 탭)의 **도감 화면 v2**다.
형락님 요청: **"도감도 생활 도감 따로 RRPG 도감따로 뜨게하고"** · **"도감도 사진처럼 저렇게"**

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/Codex_Shared_v1.js` | **v2로 교체 (게임 재시작 필요)** — `global.CodexCore`: 두 도감(`SIDES`)·분류 14종(`CATS`)·생활 품목 표(상점 카탈로그 v26 매입가)·RRPG 몬스터 표(`MONSTERS`)·몬스터 재료 표(`MATERIALS`)·런타임 목록 빌더(`entriesOf`)·서버용 키 색인(`itemKeyMap`·`fishBaseMap`·`monsterKeySet`·`huntKeyForZone`) |
| `kubejs/client_scripts/Codex_Client_v1.js` | **v2로 교체** — 3열 수집 도감 화면(좌: 분류+내 도감 · 중: 미리보기+최근 등록 · 우: 검색+그리드+보상). 차원을 읽어 지금 차원의 도감만 그린다 |
| `kubejs/server_scripts/Codex_Server_v1.js` | **신규** — 수집 기록 서버. persistentData `raks_codex_v1` 에 처음 얻은 시각을 저장하고 `codex:sync` 로 내려 준다 |
| `kubejs/client_scripts/Menu_Client_v1.js` | **무변경** — 기존 `openScreen('codex')` 훅(`CodexCore.cli.open()`)을 그대로 쓴다 |
| `docs/codex.md` | 이 문서 |

건드리지 않은 것: `능력치`·`메뉴`·`서버 안내`·`직업 초기화권` 화면, 새 단축키, 새 명령어, `PATCH_NOTES.txt`, `AppVersion`, `pack/options.txt`, `pack/mods`, 릴리즈 태그, 기존 저장 기록(`fishing_records_v1` 등).
무기 **스킬 연동 표시 없음**(형락님 확정: 무기 스킬 연동 기능 없음) — v1 상세 패널에 있던 `스킬 연동` 블록은 통째로 뺐다.

## 차원별 분리 — 생활 도감 vs RRPG 도감

화면은 열릴 때마다 **지금 서 있는 차원**을 읽어 도감을 통째로 바꾼다(`dimName()` → `CodexCore.dimSideOf`).

| 차원 | 도감 | 분류 |
|---|---|---|
| 생활 월드 = `kubejs:rrpg` · `kubejs:rrpg_boss` 가 **아닌 모든 차원** (오버월드 · 네더 · 엔더 등) | **생활 도감** | 광물 · 작물 · 축산 · 어물 · 요리 · 약초 · 음식 · 잡화 (8종 · 291개) |
| RRPG 월드 = `kubejs:rrpg` · `kubejs:rrpg_boss` | **RRPG 도감** | 장비 · 몬스터 · 몬스터 재료 · 던전 · 사냥터 · 보스 (6종 · 139개) |

* 헤더 배지·전체 달성률(`전체 N% · 획득/전체`)·`내 도감`(다음 칭호·진행 바·보상 단계)·`최근 등록` 모두 **그 차원의 도감 기준**으로만 계산한다.
* 다른 쪽 분류 탭은 아예 그려지지 않는다(생활 월드에서 장비·몬스터가, RRPG 월드에서 광물·작물이 뜨지 않음).
* `kubejs:rrpg_boss`(보스 전용 차원)도 `RRPG 도감`으로 뜬다.

## 화면 구성 — 베이지&올리브 3열 (참고 사진 그대로)

창 틀·8탭 독·크기(608×316)는 `Menu_Client_v1.js` 와 같은 텍스처(`life_parchment` frame·widgets·icons). 화면이 작으면 통째로 k 배율.
본문 `(60,44) 534×260` — 베이지/회색 바탕 · 잉크 · 세이지 올리브 강조.

### 좌열 (x 66 · 폭 120)
1. **분류 목록** — 링 아이콘 + 분류 이름 + 달성률 `%` (선택 분류는 올리브 강조). 생활 8줄 / RRPG 6줄(RRPG 는 남는 자리에 차원 안내 한 줄).
2. **내 도감** (아래 고정) — `다음 칭호` 칭호 이름 + `획득/전체` · 진행 바 · `달성률 N%` · `보상 n/3` · `생활 월드 전용 도감`/`RRPG 월드 전용 도감`.
   * 다음 칭호(전체 달성률 기준): 생활 `25% 생활 도감 입문자 · 50% 생활의 달인 · 100% 생활 도감 완성`, RRPG `25% RRPG 도감 입문자 · 50% RRPG 수집가 · 100% RRPG 도감 완성`.

### 중열 (x 192 · 폭 160)
1. **미리보기 상자** — 획득한 항목은 실제 아이템 아이콘(3.2배) 또는 분류 글리프. **미수집은 어두운 실루엣 + `???`**.
2. **상세** — 이름 · `분류 · No.001` · 한 줄 설명(직업·등급 / 등급·서식지 / 구역·레벨 등) · `매입가 N원`(매입가 0 이면 `획득처 · …`) · `처음 얻은 날 · 2026.12.24 | 이전 기록 | 아직 없음`.
3. **최근 등록** — 최근에 획득한 항목 16개 아이콘(2줄 × 8칸 · 획득 시각 내림차순).

### 우열 (x 358 · 폭 230)
1. `{분류} 도감` + `획득/전체`.
2. **검색칸**(EditBox · `이름 · 얻는 곳 검색`) — 이름·아이디·얻는 곳·분류에서 대소문자 무시 부분 일치, 띄어쓰기로 여러 낱말(AND).
3. **`못 얻은 것만`** 토글 + `표시 N종` + 페이지 `◀ n/N ▶` (마우스 휠도 페이지 이동).
4. **슬롯 그리드** — 8열 × 4행 = 페이지당 32칸. 획득은 아이콘, 미수집은 작은 실루엣. 선택 칸은 올리브 테두리.
5. **보상** — 25% / 50% / 100% 마일스톤 바(달성 칸은 올리브+금색 점, 미달성은 빈 원) + `n/3`.
   * 분류별 보상 이름은 `Codex_Shared_v1.js#CATS[].ms` (예: 광물 `견습 광부 · 광석 감정가 · 광맥의 주인`).

## 수집 기록 (`Codex_Server_v1.js`)

* 저장: 플레이어 `persistentData` 키 **`raks_codex_v1`** — `{ "<entryKey>": <처음 얻은 시각 ms> }` JSON 문자열.
  * entryKey: 아이템 `i:<itemId>` · 몬스터 `m:z<구역>:<엔티티Id>` · 던전 `d:boss_spore` / `d:poi:<poiId>` · 사냥터 `h:<poiId>` · 보스 `b:<엔티티Id>`.
* 기록 시점
  1. **1초(20틱)마다** 인벤토리(41칸: 핫바·가방·방어구·보조손)를 훑어 도감 품목이 있으면 기록. 로그인 직후에도 1회 스캔.
  2. **낚시 기록 합치기** — 기존 `fishing_records_v1`(Fishing_Server_v1.js)을 **읽기만 해서** 잡은 물고기를 어물 도감에 합친다(처음 잡은 날이 없으므로 `-1` → 화면 `이전 기록`). 기존 낚시 기록은 덮어쓰지 않는다.
  3. **몬스터 처치**(`EntityEvents.death`, RRPG 차원) — 처치 위치의 구역(`RRPGWorld.starterZoneOf`)과 엔티티 id 로 몬스터 항목 기록. 보스(`raks_mobs:spore_lord` 또는 `rrpg_boss_spore` 태그)는 보스 + 보스 던전 기록.
  4. **RRPG 차원 위치**(1초마다) — `kubejs:rrpg` 의 1~4구역이면 그 구역 사냥터, `kubejs:rrpg_boss` 이면 보스 던전(균사체 심장부) 기록.
* 동기화: 서버 → 클라 **`codex:sync`** `{ rec: JSON, ts }` (로그인 · 요청 · 변경 시) / 클라 → 서버 **`codex:req`** (도감 화면을 열 때).
* 클라이언트는 화면을 열 때 `codex:req` 를 보내고, 받은 기록으로 획득/달성률/보상/최근 등록을 그린다.

## 카테고리별 데이터 출처 (지어낸 값 없음)

| 분류 | 개수 | 출처 |
|---|---|---|
| 광물 | 28 | `Shop_Server_v12.js` CATALOG_TABLE `mineral` (실제 매입가) |
| 작물 | 24 | CATALOG_TABLE `food` 중 작물·씨앗·과일 |
| 축산 | 7 | 달걀·우유·꿀 + 가죽·토끼가죽·깃털·거북 등딱지 |
| 어물 | 24 | `Fishing_Shared_v1.js` `FISH` 20종(이름·등급·서식지·기본가) + 바닐라 대구·연어·열대어·복어 |
| 요리 | 117 | CATALOG_TABLE `food` 중 조리식 |
| 약초 | 23 | 바닐라 꽃·버섯·네더 사마귀·균사 + 상점 매입가 |
| 음식 | 55 | CATALOG_TABLE `food` 중 음료·간식·가공식품 |
| 잡화 | 13 | CATALOG_TABLE `etc` 중 몬스터·기타 드롭 |
| 장비 | 103 | `RpgWeapon`(공용 검 6 + 직업 무기) · `RpgCustomWeapons` 50 · `RpgAccessory` 14 · `RpgJob.JOBS[].gear` 방어구 (전부 중복 제거) |
| 몬스터 | 23 | `RRPG_MobSpawner_Server_v1.js` ZONES(2~4구역) + `RRPG_MeadowMushroomSpawn_Server_v1.js`(1구역 포자쟁이 2종) — 이름·레벨·성향 그대로 |
| 몬스터 재료 | 6 | `RpgBossSpore` 보상(균사체 포자 코어·강화석·마력 결정·성공률 보석·파괴 방지석) + 하락 방지권 |
| 던전 | 2 | `RpgBossSpore.DUNGEON`(균사체 심장부 · `kubejs:rrpg_boss`) + `RRPGWorld.POIS` type `boss`(늪지 보스 입구) |
| 사냥터 | 4 | `RRPGWorld.POIS` type `hunt` (초원·숲·어두운 숲·늪지) |
| 보스 | 1 | `RpgBossSpore.BOSS` (raks_mobs:spore_lord · Lv.20 · 체력 16,000) |

* 장비·사냥터·던전·보스는 화면을 열 때 **런타임 글로벌**을 읽어 만든다 — 다른 스크립트가 무기를 추가하면 도감에도 자동 반영.
* 보상 25/50/100% 칭호는 도감 화면의 달성 단계 표시(칭호 데이터를 새로 만들거나 지급하지는 않는다).

## 유지보수 메모

* `Shop_Server_v12.js` CATALOG_TABLE 가격·품목을 바꾸면 `Codex_Shared_v1.js` 의 `LIFE_*` 표도 맞춘다 — `codex_qa/run_qa_split.py` 가 매입가를 대조한다.
* `RRPG_MobSpawner_Server_v1.js` 몬스터 표를 바꾸면 `Codex_Shared_v1.js#MONSTERS` 도 맞춘다.
* `Codex_Shared_v1.js` 는 startup 스크립트라 게임을 **재시작**해야 바뀐다. `Codex_Client_v1.js` 는 `F3+T` 리로드로 반영된다. `Codex_Server_v1.js` 는 `/reload` 로 반영된다.
* 수집 기록 키 `raks_codex_v1` 을 지우면 그 플레이어의 도감 기록이 초기화된다(낚시 기록은 별도 키라 남아 다시 합쳐진다).

## QA

```
KJ_PACK=work/Create_codexsplit/pack/kubejs python3 codex_qa/run_qa_split.py    # 183/183 PASS
KJ_PACK=work/Create_codexsplit/pack/kubejs python3 audit_qa/run_all.py         # 9/9 PASS
KJ_PACK=work/Create_codexsplit/pack/kubejs python3 codex_qa/preview_split.py   # 미리보기
```

* `codex_qa/run_qa_split.py` — 정적(분류 14종·생활 8/RRPG 6·`스킬 연동` 금지·새 단축키 없음) · 카탈로그(레지스트리 id·상점 매입가 일치·FishingCore 22종·실제 몬스터/장소/보스) · 생활 월드(오버월드·네더·엔더 → 생활 도감만) · RRPG 월드(`kubejs:rrpg`·`kubejs:rrpg_boss` → RRPG 도감만) · 수집 기록(owned·달성률·보상·최근 등록·`이전 기록`) · 조작(분류·선택·`못 얻은 것만`·검색·페이지·ESC 두 번·작은 화면·닫기·독 탭) · 서버(로그인 동기화·인벤토리 스캔·낚시 기록 합치기/원본 보존·몬스터/보스 처치·보스 던전/사냥터 위치·`codex:req`·persistentData).
* `codex_qa/preview_split.py` — 코드 재현 미리보기(인게임 스크린샷 아님) `downloads/도감_생활_RRPG_분리_미리보기.png` (생활 도감 vs RRPG 도감 나란히).
* 미검증: 실제 NeoForge 클라이언트에서의 인게임 확인(EditBox 한글 입력, 실제 아이템 아이콘 렌더, 서버 `codex:sync` 패킷 실수신, 차원 이동 중 화면 전환).
