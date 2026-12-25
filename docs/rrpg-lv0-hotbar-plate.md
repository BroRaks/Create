# RRPG Lv.0 시작·초기화권 인식·` 핫바 토글·이름표 3D 고정 (2026-12-25)

형락님 실기 요청 4종 묶음 (`BroRaks/Create` `main` · 2026-12-25).

## 1) Lv.0 시작 · 레벨당 스탯 2 · 스킬 포인트(SP) 2

- 원문: `"0렙부터 시작으로할꺼라 스킬이랑 스탯포인트줘야해"` → `"레벨당 2개씩 줄꺼야"`
- `RpgLevel_Shared_v1.js`
  - `MIN_LEVEL = 0` · `POINTS_PER_LEVEL = 2` · `totalPoints(level) = clamp(level,0,100) × 2` (Lv.0=0 · Lv.1=2 · Lv.5=10 · Lv.20=40 · Lv.100=200).
  - `expNeed(level)`: 곡선을 한 칸 뒤로 민다 `n = level` → Lv.0→1 = 108(예전 Lv.1→2) · Lv.1→2 = 160 · `levelingMult` 구간도 Lv.0~3 / Lv.4~18 / Lv.19+.
  - `softCap(level) = 10 + clamp(level, 0, 100)` (Lv.0 → C=10) · `statsOfPlayer` 기본값 0 · `levelDiffMult` 가 Lv.0 을 1 로 바꾸지 않게 수정.
- `RpgSkill_Shared_v1.js`: `SP_PER_LEVEL = 2` · `spTotalOf(level) = clamp(level,0,100) × 2`.
- `RpgLevel_Server_v1.js`: `stateOf` 레벨 기본·하한 0 · `grantExp` 레벨업 안내 `(스탯 포인트 +2 · 스킬 포인트 SP +2)` · OP 명령(`/RRPG레벨 설정·추가`, `/RPG레벨`) 하한 0 · `levelOfPlayerEnt` 기본 0.
- Lv.0 기본값으로 바꾼 레벨 읽기: `RpgSkill_Server`·`RpgJob_Server`·`RpgJob_Shared`·`RpgCombatHud_Server`·`RpgPotion_Server`·`RpgAccessory_Server`·`RpgMageCast_Server`·`RpgGearStats_Server`·`RpgWeapon_Shared`·`SkillTab_Server`·`SkillTab_Client`·`Menu_Client`·`RpgHud_Client`·`RpgLevel_Client`.
- **기존 플레이어 보정** — 총량을 저장하지 않고 `level × 2` 에서 쓴 포인트(`str+vit+agi+luk`)를 뺀다: Lv.5 에 쓴 4 → 남은 6(누락분 자동 지급), 옛 규칙으로 12점을 쓴 경우 → 남은 0(음수 없음, 쓴 스탯은 그대로). 재접속·재동기화를 반복해도 늘지 않는다. SP 도 `level×2 − 투자 SP` 로 같은 방식.

## 2) 스킬 초기화권(4종) 인벤 인식 버그

- 원문: `"스킬 초기화권 인벤에있는데 스킬초기화권없다고 나와"`
- **원인** — 서버 `RpgLevel_Server` 의 1초 틱 동기화 서명(`syncSig`)에 `advTickets` 만 들어 있었고 `statTickets`·`jobTickets`·`skillTickets` 가 빠져 있었다. 상점에서 스킬 초기화권을 사도(또는 주워도) `rpg:state` 를 다시 보내지 않아 클라가 가진 `skillTickets` 가 0 으로 남았고, 스킬 창 버튼·모달은 `rpgState().skillTickets` 로 "보유 0장 · 스킬 초기화권이 없어요" 를 표시했다. 서버 `countTicketIn`·`takeOneTicket` 자체는 정상이었다.
- **수정**
  - `RpgLevel_Server_v1.js` `syncSig` 에 초기화권 4종 보유 수(adv·stat·job·skill)를 모두 넣는다 → 인벤 변화가 1초 안에 `rpg:state` 로 동기화.
  - `SkillTab_Client_v1.js`: `skilltab:state`·`skilltab:resetresult` 가 보내는 `tickets` 도 `skillStateTickets` 에 저장하고 `skillTicketsNow()` = `max(rpg:state.skillTickets, skillStateTickets)` 를 버튼·모달·확인 클릭에서 쓴다.

## 3) ` 키 = RRPG·보스 차원에서 그룹창 차단 → 바닐라 핫바 모드 토글

- 원문: `"RRPG에서 \` 누르면 그룹창 켜지지말고"` · `"\` 누르면 바닐라인벤토리 활성화/비활성화 시키자"` · `"... 슬롯 올라오고 마우스휠로 돌리거나 1 2 3 4 5 6 7 8 9키보드로 눌러서 조작가능하고 활성화시키면 1 2 번 포션만 작동하고 아니면 스킬지정해두면 스킬작동하고"`
- **상태** `RpgLevel.cli.vanillaHotbarMode()/vanillaHotbarToggle()/vanillaHotbarSet()/vanillaHotbarLift()` (`RpgHud_Client_v1.js` 가 채운다 · 기본 OFF · 접속·RRPG 이탈 시 자동 OFF · 생활 월드에서는 켜지지 않음).
- **OFF (기본 전투 모드)** — 지금과 100% 같다: `minecraft:hotbar` 레이어 숨김 · 1~9 클릭 대기열 비움·휠 차단·슬롯 0(무기) 고정 · Q 차단 · 지정 스킬 발동 · 포션 `[1]/[2]`.
- **ON (바닐라 핫바 모드)** — `minecraft:hotbar` 레이어만 숨김 해제(다른 레이어는 그대로 숨김) · 잠금 해제(휠·1~9·Q 바닐라 그대로) · 상단 HUD·채팅·액션바를 24 논리 px 위로 올려 바닐라 1~9 핫바와 겹치지 않게 한다 · 스킬 발동 잠금(`SkillTab_Client.canCastByKeyNow` 가 false) · `RpgPotionQuick_Client` 는 1/2 키를 가로채지 않아 **1·2 칸 선택도 되고 포션 [1]/[2] 퀵 사용도 그대로**.
- `VoiceGroup_Client_v1.js`: `InputEvent$Key` 와 tick 폴백 둘 다에서 `kubejs:rrpg` · `kubejs:rrpg_boss` 이면 `openByUI()` 대신 `hotbarToggleByGrave()`. 생활 월드는 기존 그룹 보이스 창 그대로(메뉴·파티 UI 버튼·`/그룹` 도 그대로).
- 액션바 안내: ON `§a[핫바] 바닐라 핫바 모드 ON …` / OFF `§6[핫바] 전투 모드 …`

## 4) 몹 이름표 3D 월드 고정 + `1000030660` 스타일

- 원문: `"몬스터머리위 체력바가 머리위에 고정이야하는데 내 시선에따라 확대도되었다가 위치도 약간 바뀌었다가 한다"` · `"각진거말고 이런느낌으로하고"` · `"몬스터 에 안가리게 좀더위쪽으로 뜨게"` · `"방어라고 적지말고 사진처럼 갑옷모양"`
- `RpgLevel_Client_v1.js`
  - **앵커** `entity.pos + (0, bbHeight + 0.80, 0)` (머리 꼭대기·버섯 갓·곰 머리보다 여유 — 기존 +0.35).
  - **실제 FOV** — `gameRenderer.getFov(cam, partialTick, true)` 로 그 프레임의 동적 FOV(질주·이동속도 보정 포함)를 읽고(실패 시 옵션 FOV 폴백) `partialTick` 은 `event.getPartialTick()` → `Timer.getGameTimeDeltaPartialTick` 폴백.
  - **세계 고정 크기** — `pxPerBlock = (h/2) / (tanH × zr)` (zr = 시선 방향 깊이) × `PLATE_WORLD_UNIT 0.0373`(풀) / `0.033`(에임). 화면 px 클램프(9/dist) 제거 → 월드 물체와 같은 1/zr 원근. 아주 먼 곳의 가독 하한만 0.62(풀) / 0.56(에임).
  - **스타일** — 각진 네모 박스 없음. ① 이름(크림색 · scale 1.15 · 그림자) ② `Lv.X`(위험도 색) + **갑옷 아이콘**(9×9 픽셀 아트 `ARMOR_ICON` · `"방어"` 글씨 삭제) + `0.05 (0.2%)` ③ 얇고 둥근 **빨간 알약 체력바**(`fillPill` 열 단위 둥근 캡 · 진한 빨강 테두리 `HP_EDGE` · 트랙 `HP_TRACK` · 채움 `HP_MAIN`/하이라이트 `HP_HI` · 저체력 주황) + 가운데 `25 / 25`.
  - 에임 모드(7~20블록·피격 5초)는 이름 + 얇은 알약 바(높이 6)만.

## 검증

- `KJ_PACK=work/Create_lv0hotbar/pack/kubejs python3 audit_qa/run_all.py` → 9/9 ALL PASS
- `KJ_PACK=work/Create_lv0hotbar/pack/kubejs python3 statui_qa/run_qa.py` → ALL PASS (Lv.0·2 포인트·틱 동기화 초기화권 4종 검사 `testLv0Start` 추가)
- `KJS_REPO=work/Create_lv0hotbar python3 rpghud_qa/run_qa.py` → ALL PASS
- `KJS_REPO=work/Create_lv0hotbar python3 rrpg_bearboar_qa/run_qa.py` → ALL PASS (3구역 6종 기대치 갱신)
- `KJ_PACK=work/Create_lv0hotbar/pack/kubejs python3 lv0hotbar_qa/run_qa.py` → 53/53 ALL PASS (이름표 스타일·앵커·세계 고정·FOV / 핫바 토글 ON·OFF·차원 / 정적)
- 미리보기: `/workspace/downloads/RRPG_이름표_3D고정_핫바토글_미리보기.png` (`lv0hotbar_qa/make_preview.py`)
- `skilltab_qa`·`rpgskill_qa` 는 main 기준으로도 낡은 스냅숏(기존 실패 9·10건 + 옛 SP=1·옛 스킬 id)이라 갱신하지 않았다.
