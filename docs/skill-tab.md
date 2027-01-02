# 🎯 스킬 탭 · 슬롯 · 단축키 지정 (SkillTab v1 · 2026-12-22)

> **2026-12-31 SKL-C «RPG 직업 엠블럼 집중형» 반영** — 현재 스킬 탭 화면은 논리 1600×900 다크 글래스 디자인이다(아래 §1~§9 의 초기 베이지 608×316 · 사이드 독 설명은 2026-12-22 당시 기록). 현재 화면·빈 상태(회피만 노출)는 **§12** 참고.


인벤토리 사이드바 `능력치` 아래에 전용 **`스킬` 탭**을 추가하고, 거기서 스킬 2종을
슬롯 2칸에 끼우고 원하는 단축키를 직접 지정해 저장할 수 있게 했다.
지정한 키는 **RRPG 차원(`kubejs:rrpg`)** 에서만 스킬을 즉시 발동한다.
새 단축키를 `options.txt` · `KeyMapping` 에 기본 등록하지 않는다(기본값 빈 슬롯/없음).

## 1. 파일 (기능별 분리)

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/SkillTab_Shared_v1.js` | **신규 · 게임 재시작 필요** — `global.SkillTabCore`: 채널 `skilltab:cast` · 저장 경로 `kubejs/config/raks_skill_keys.json` · 슬롯 2칸 기본값 · GLFW 키/마우스 버튼 라벨 표 · 조회 함수(`getSlots`·`getSlot`·`keyLabelOfSlot`·`skillOfSlot`·`slotOfSkill`·`bindingOfSkill`) · `cli`/`srv` 다리 |
| `kubejs/client_scripts/SkillTab_Client_v1.js` | **신규** — 스킬 탭 화면(608×316 · 밝은 베이지 `#A99B84` / 잉크 `#453D33` / 올리브 `#506B3E`) · 직업 요약 · 스킬 카드 2장 · 슬롯 2칸 · 키 지정/해제/취소 · 로컬 JSON 저장/불러오기 · 지정 키 감지(`InputEvent$Key` · `InputEvent$MouseButton` · tick 폴링) → `skilltab:cast` |
| `kubejs/server_scripts/SkillTab_Server_v1.js` | **신규** — `skilltab:cast` 수신 → `global.RpgSkill.srv.castByKey` 호출 · 무기 제한 안내 |
| `kubejs/startup_scripts/RpgSkill_Shared_v1.js` | `srv: {}` 다리 그릇 추가 |
| `kubejs/server_scripts/RpgSkill_Server_v1.js` | `castByKey(p, skillId, keyLabel)` · `keyCastTarget(p, skill)` 추가 + `S.srv` 노출. 기존 조건 발동 10종·`tryCast` 규칙은 그대로 |
| `kubejs/startup_scripts/Menu_Shared_v1.js` | `TABS` 8탭(능력치 아래 `skill`) · `markTabSwitch/isTabSwitch/takeTabSwitch/clearTabSwitch` 탭 전환 표시 |
| `kubejs/client_scripts/Menu_Client_v1.js` | `openScreen('skill')` → `SkillTabCore.cli.open()` 훅 1곳 · `openTabById('skill')` · 대체 안내 화면 · `reuseScreenFor` 같은 화면 재사용 · 탭 전환 시 열림 소리 생략 · `IC.skill = [288,192,48,48]` |
| 12개 화면 스크립트 (`Life_Client_v19`·`Profile_Client_v31`·`Shop_Client_v21`·`Exchange_Client_v1`·`Mail_Client_v1`·`Party_Client_v2`·`Attendance_Client_v1`·`Ranking_Client_v1`·`VoiceGroup_Client_v1`·`Map_Client_v1`·`RRPG_Map_Client_v1`·`Codex_Client_v1`) + `Map_Shared_v1.js` | 탭 배열에 `{ id: 'skill', label: '스킬', glyph: 'skill' }` 추가 · 아이콘 표에 `skill: [288,192,48,48]` 추가 (`Life_Client_v19.tapTab` 에 `skill` 분기) |
| `kubejs/assets/kubejs/textures/gui/life_parchment/icons.png` | 빈 칸 `(288,192)` 48×48 에 새 `skill` 글리프(금테 두른 남보라 마력 별 문장) 추가 — 다른 셀 픽셀 무변경 |

## 2. 화면 구성 (`SkillTab_Client_v1.js`)

* **왼쪽** — 현재 직업 · Lv · 마나 · 패시브 요약 + 내 직업의 액티브 스킬 2종(Lv.1 / Lv.5) 상세 카드
  * 발동 조건 · 쿨타임 · 마나 · 계수 · 범위/반경/넉백/지속 · 해금 여부(`Lv.N 해금` / `Lv.N 잠김`)
  * 현재 내 스탯 기준 **예상 피해/회복량** — `RpgSkill.skillPower(공격력 속성 + 직업 무기 보정, 스탯 보정, 계수, 소모 마나, 마나 몫)` 로 계산(회복진은 예상 회복, 결계는 `받는 피해 -25% · 8초`, 그림자 이동은 `이동 거리 7칸`)
  * 각 카드의 `[슬롯 1]` / `[슬롯 2]` 버튼으로 장착(같은 슬롯을 다시 누르면 해제 · 다른 슬롯에 같은 스킬이 있으면 옮김). 잠긴 스킬은 버튼 비활성
* **오른쪽** — 스킬 슬롯 2칸(슬롯 1 · 슬롯 2)
  * 장착 스킬 이름 · 요약 · `[비우기]` · 키 칸(`없음` / `R` / `마우스 4` …) · `[키 지정]` · `[해제]`
  * `[키 지정]` → `원하는 키를 누르세요 (ESC 취소 · 우클릭 해제)` 안내가 뜨고, 키보드 키(또는 마우스 버튼)를 누르면 그 키가 저장된다.
    ESC = 캡처 취소(화면 유지) · 우클릭 = 지정 키 해제 · 다른 마우스 버튼 = 그 버튼을 단축키로 저장
  * 같은 키를 다른 슬롯에 지정하면 이전 슬롯의 키는 해제된다(한 키가 두 슬롯에 겹치지 않게)
* ESC = 화면 닫기(캡처 중엔 캡처 취소). 다른 독 탭으로 이동 가능.
* 작은 화면에서는 608×316 창을 통째로 축소(`layout`).

## 3. 저장 — `kubejs/config/raks_skill_keys.json`

게임 폴더 기준 `kubejs/config/raks_skill_keys.json` (KubeJS 가 스크립트에 허용하는 config 저장 폴더 · 사용자 PC 로컬).
`java.nio.file.Files` 로 읽고 쓴다(없으면 `console.info` 후 메모리에서만 동작). 바꾸는 즉시 저장하고, 월드 입장 때 다시 읽는다.

```json
{
  "version": 1,
  "slots": [
    { "slot": 1, "skill": "shield_rush", "keyType": "keyboard", "keyCode": 82, "keyLabel": "R" },
    { "slot": 2, "skill": "whirl_slash", "keyType": "mouse", "keyCode": 3, "keyLabel": "마우스 4" }
  ]
}
```

* `keyType` = `keyboard`(GLFW 키 코드) 또는 `mouse`(GLFW 마우스 버튼: 0 왼쪽 · 1 오른쪽 · 2 가운데 · 3 마우스 4 · 4 마우스 5)
* 기본값은 빈 슬롯(`skill: ""`, `keyType: ""`, `keyCode: 0`, `keyLabel: ""`) — 파일이 없어도 새 단축키를 기본 등록하지 않는다.
* 깨진 파일 · 없는 슬롯은 안전하게 무시하고 기본 빈 상태로 시작한다.

## 4. 지정 키 즉시 발동

1. **클라 (`SkillTab_Client_v1.js`)** — `InputEvent$Key` · `InputEvent$MouseButton` (누름 action=1) + `ClientEvents.tick` 폴링(`InputConstants.isKeyDown` · `GLFW.glfwGetMouseButton`)으로 키를 감시한다.
   * `mc.screen != null`(GUI·채팅창 열림) 이면 보내지 않는다.
   * 차원이 `kubejs:rrpg` 가 아니면(생활 월드 등) 보내지 않는다.
   * 슬롯에 스킬과 키가 둘 다 있고, 같은 슬롯 150ms 디바운스 안이 아니면 `skilltab:cast { skill, slot, key }` 를 보낸다.
2. **서버 (`SkillTab_Server_v1.js`)** — `skilltab:cast` 를 받아 `global.RpgSkill.srv.castByKey(p, skillId, keyLabel)` 호출.
   * `castByKey` → `tryCast(p, skill, ctx, 'key')` : RRPG 차원 · 직업 일치 · Lv.1/Lv.5 해금 · 쿨타임 · 마나 · 직업/레벨 무기 제한(`RpgWeapon.restrictionOfPlayer`)을 기존 `RpgSkill` 규칙 그대로 검사한다.
   * 대상이 필요한 스킬(뒤치기 · 번개)은 사거리 안(뒤치기 4칸 · 번개 6칸) 바라보는 쪽 가장 가까운 적을 `ctx.target` 으로 고른다. 없으면 `대상이 없어요` 안내 후 미발동(쿨타임 미소모).
   * 무기 제한으로 막히면 `지금 든 무기로는 이 스킬을 쓸 수 없어요.` 안내(1.5초 스팸 방지).
3. **조건 자동 발동은 제거됨 (2026-12-24)** — 방패 막기 뒤 공격 · 웅크리기 공격/우클릭 · 공중 우클릭 · 구르기 뒤 우클릭 · 적 뒤에서 공격 · 대검/쌍도 공격 적중 시 자동 발동은 `RpgSkill_Server_v1.js` 에서 전부 뺐다. 평타(좌클릭)는 순수 평타(일반 타격 피해 + 일반 스윙 연출)만 내고, 스킬은 오직 이 지정 단축키로만 발동한다. (법사는 스킬 키 = 선택(프라이밍) → 우클릭 캐스팅 완료 시 `RpgMageCast_Server` 가 `castDirect` 로 발동 — 그대로 유지.)

## 5. 다른 화면(HUD 등)에서 읽는 함수 — `global.SkillTabCore`

```js
SkillTabCore.getSlots()             // [{ slot, skill, keyType, keyCode, keyLabel }, ...] (복사본)
SkillTabCore.getSlot(1)             // 슬롯 하나 (복사본)
SkillTabCore.keyLabelOfSlot(1)      // 'R' · '마우스 4' · '' (없음)
SkillTabCore.skillOfSlot(1)         // 'shield_rush' · '' (빈 슬롯)
SkillTabCore.slotOfSkill('fireball')// 장착된 슬롯 번호 (0 = 미장착)
SkillTabCore.bindingOfSkill('fireball') // { slot, skill, keyType, keyCode, keyLabel } | null
SkillTabCore.keyLabel('keyboard', 82)   // 'R'
SkillTabCore.skillNameOf('fireball')    // '화염구'
SkillTabCore.cli.getSlot / keyLabelOfSlot / skillOfSlot / slotOfSkill / bindingOfSkill
```

HUD 스킬 쿨타임 슬롯은 `SkillTabCore.cli.bindingOfSkill(스킬id)` 또는 `SkillTabCore.keyLabelOfSlot(slot)` 로 지정 키 라벨을 읽어 표시하면 된다.
조회 결과는 복사본이라 수정해도 내부 상태가 바뀌지 않는다.

## 6. 개선 7 — 사이드 탭 반응 · 아이콘 통일

* **깜빡임 줄이기** — `Menu_Client` 는 자기 화면(메뉴 · 능력치 · 서버 안내 · 조작 안내)을 새로 만들지 않고 `reuseScreenFor(kind)` 로 같은 Screen 객체의 종류만 바꾼다. `SkillTab_Client` 는 Screen 객체를 한 번 만들어 캐시해 다시 쓴다.
* **소리 겹침 줄이기** — 탭 클릭 경로가 `MenuCore.markTabSwitch()` 로 표시하면, 이어서 열리는 `Menu_Client` · `SkillTab_Client` 는 '열림' 소리를 건너뛴다(탭 클릭 소리만).
* **아이콘 통일** — 새 `skill` 글리프를 기존 `life_parchment/icons.png` 의 빈 48×48 셀에 같은 화풍으로 그려 넣어, 독(16×16) · 머리띠(18×18) · 카드(20~24px) 어디서나 기존 탭과 같은 화질로 보인다. 13개 화면 스크립트의 아이콘 표에 같은 좌표를 넣어 모든 화면에서 일관된다.

## 7. QA

```
KJ_PACK=work/Create_skilltab/pack/kubejs python3 skilltab_qa/run_qa.py    # 정적 + 클라 + 서버 + 통합
KJ_PACK=work/Create_skilltab/pack/kubejs python3 skilltab_qa/preview.py all
KJ_PACK=work/Create_skilltab/pack/kubejs python3 audit_qa/run_all.py
```

* `skilltab_qa` — 8탭 TABS/배치 · 스킬 탭 열기 · 직업 5종 카드 · 예상 피해/회복 · 슬롯 장착/해제/이동/비우기 · 키 지정/ESC 취소/우클릭 해제/마우스 버튼 · JSON 저장/불러오기/깨진 파일 · 탭 전환 시 Screen 재사용·열림 소리 생략 · 지정 키 RRPG 발동 요청 · GUI/채팅/생활 월드 미발동 · InputEvent/tick 폴링 · `SkillTabCore` 조회 함수 · 서버 10종 즉시 발동 + 규칙 검사 + 통합(클라 페이로드 → 서버 발동).
* 미리보기(코드 재현 이미지, 인게임 스크린샷 아님): `downloads/스킬탭_단축키_미리보기.png`, `downloads/스킬탭_단축키지정_안내_미리보기.png`, `downloads/스킬탭_법사_미리보기.png`.
* `menu7_qa` 는 7탭 기준으로 쓰였으므로 8탭 전환 뒤에는 탭 개수 단언이 맞지 않는다(참고용).

## 8. 2026-12-22 개편 — 상위 스킬 15종 · 슬롯 5칸 · RRPG 전용 단축키 분리 · 물약 퀵슬롯

### 슬롯 5칸 (Lv.1 · 5 · 10 · 20 · 30)
* `SkillTabShared.SLOT_COUNT = 5` — 직업마다 스킬 5종을 **슬롯 1~5** 에 각각 끼울 수 있다. 저장 JSON(`raks_skill_keys.json`)도 `slots` 5칸.
* 스킬 카드 5장(컴팩트 36px) — 이름 · `Lv.N 해금/잠김` · `발동 방식 · 쿨 · 마나 · 계수 · 반경/사거리(· 궁극기)` · `[1]~[5]` 장착 버튼(✓N) · 예상 피해/회복(`Lv.N 해금 후 사용 가능`).
* 슬롯 칸 5개(컴팩트 38px) — 슬롯칩 · 스킬 이름 · `[비우기]` · 키 칸 · `[키 지정]` · `[해제]` · `쿨 N초`.
* 우측 상단 **`RRPG 전용 단축키`** 배지 · 하단 안내 두 줄: `· RRPG 전용 — 생활 월드·화면 열림 시 무동작` / `· 1 HP포션 / 2 MP포션 (RRPG 전용 키)`.
* 추천 키 배치(안내용 · 자동 등록 없음): `Q / E / R / V / G` — 슬롯 1부터 차례로. `1`·`2` 는 물약 전용이라 지정 불가.

### RRPG 차원(`kubejs:rrpg`) 전용 단축키
* 클라(`SkillTab_Client_v1.js`) `InputEvent$Key` / `InputEvent$MouseButton` 는 **RRPG 차원 + 화면 닫힘**일 때만 동작한다.
  * 스킬 키를 누르면 `skilltab:cast` 를 보내고 **그 입력을 가로챈다(`event.setCanceled(true)`)** — 같은 키의 바닐라/모드 동작이 함께 실행되지 않는다.
  * 생활 월드 · 다른 차원 · 화면 열림 · 채팅창에서는 패킷 0회, 입력 취소 0회(바닐라 키 그대로), tick 폴링 폴백도 상태만 갱신하고 전송하지 않는다.
* `options.txt` · `KeyMapping` · `Keys.*` 에 아무것도 등록하지 않는다(지정 키는 기존 키 코드를 그대로 감시).
* 키 지정 캡처 중 **키보드 1(GLFW 49) · 2(GLFW 50)** 를 누르면 지정되지 않고 경고 `1·2 는 포션 전용 키라 지정할 수 없어요` 를 1.6초 표시하며 캡처가 유지된다. `SkillTabCore.isReservedKey('keyboard', 49|50)` 로도 막는다.

### RRPG 전용 물약 퀵슬롯 — `1` = HP 포션 · `2` = MP 포션
* 클라 `RpgPotionQuick_Client_v1.js` — RRPG + 화면 닫힘에서 키 1/2 누름(action=1)만 `rpg:potion_quick { slot: 1|2 }` 를 보내고 입력을 가로챈다. 생활 월드에서는 핫바 1·2 전환이 그대로 동작한다(미전송 · 미가로채기).
* 서버 `RpgPotionQuick_Server_v1.js` — 차원 · 슬롯 · 같은 플레이어 250ms 중복 패킷을 다시 검증하고 `RpgPotion.srv.quickUse(p, 'heal'|'mana')` 를 부른다. 우클릭과 **같은 `applyPotion`** 을 공유해 회복량 · 쿨타임(12/15/20초 · 같은 종류 공유) · 사운드 · 파티클 · 안내 문구가 완전히 같다. 인벤토리에서 하급 → 중급 → 상급 순으로 찾아 1개 소모, 없으면 미소모 안내.
* HUD(`RpgHud_Client_v1.js`) — 스킬 슬롯 위 오른쪽에 `[1] HP ×N` / `[2] MP ×N` 칩(개수 · 쿨타임 덮개 + 남은 초 + 진행 바). `rpg:potion_hud { hRem, hCd, mRem, mCd, inRrpg }` 는 쿨타임 종료 시각/차원이 바뀔 때만 전송된다. 생활 월드에서는 HUD 자체가 그려지지 않는다.

### HUD · 도감 · 메뉴 연동
* `RpgCombatHud_Server_v1.js` — 쿨타임 패킷 `s0..s4`(+`sNrem`·`sNcd`) 5칸으로 확장. 서명에는 쿨타임 종료 시각만 넣는다.
* `RpgHud_Client_v1.js` — 스킬 슬롯 5칸(24px · 4px 차 = 136px · x0=336, XP 바 끝 331과 겹침 없음). 상위 15종 12×12 픽셀 아이콘 추가. 잠긴 칸 `Lv.N`, 쿨타임 남은 초 + 줄어드는 게이지, 마나 부족 표시, 이름은 칸 폭에 맞춰 자동 축소.
* `Codex_Client_v1.js` — 직업 상세에 액티브 스킬 5종(이름·발동 조건 / 쿨타임·마나 / 효과·상세), 잘림(…) 없음. 무기 상세의 스킬 연동은 5종 한 줄씩.
* `Menu_Client_v1.js` — 능력치 탭 직업 스킬 목록 5종 컴팩트 행(마나 포함 · 잘림 방지).

### QA
```
KJ_PACK=work/Create_tier15/pack/kubejs python3 skilltab_qa/run_qa.py
KJ_PACK=work/Create_tier15/pack/kubejs python3 tier_qa/run_qa.py
KJS_REPO=work/Create_tier15 python3 rpghud_qa/run_qa.py
KJ_PACK=work/Create_tier15/pack/kubejs python3 codex_qa/run_qa.py
KJ_PACK=work/Create_tier15/pack/kubejs python3 audit_qa/run_all.py
```


## 9. 스킬 초기화 버튼 · 스킬 초기화권 (2026-12-24)

- **아이템** `kubejs:skill_reset_ticket` (스킬 초기화권 · 64×64 도트 마법서+검 룬 인장 · `SkillTab_Shared_v1.js` startup 등록) — 우클릭 사용 없음. 스킬 탭의 `[스킬 초기화]` 버튼으로만 소모한다.
- **버튼** — 오른쪽 슬롯 5칸 아래(y 249 · 226×20)에 `스킬 초기화` + `스킬 초기화권 N장`(보유 수량). 슬롯 카드 높이 38 → 35 · 간격 1.
- **2단계 확인 모달** (`drawSkillResetModal`) — `투자한 스킬과 스킬 포인트(SP)를 모두 회수합니다.` · `장착한 스킬 슬롯과 단축키도 함께 비워집니다.` · `투자 SP N · 장착 슬롯 M칸` · 소모/차단 안내 · `[취소]`/`[초기화]`. 모달이 열리면 독·헤더·본문 클릭 차단(noop push), ESC로 닫기.
- **채널 분리** — `skilltab:reset {act:'request', bound}` (클라→서버) · `skilltab:resetresult {act:'result', kind:'skill', ok, msg, tickets}` (서버→클라). 발동 채널 `skilltab:cast` 와 분리.
  - `SkillTab_Server.onResetRequest`: 스킬 초기화권 보유/차감(전후 개수 재확인) · 투자 SP(`RpgSkill.srv.investedSpOf`) 또는 장착 슬롯(bound)이 있어야 소모(아니면 ok=0 미소모) · `RpgSkill.srv.resetSkills(p)` → 스킬별 투자 레벨(`raks_skill_lv_<id>`)·`raks_skill_sp`·스킬 쿨타임 0 · `rpg:state` 동기화.
  - 클라 결과 ok=1 → `clearAllBindings()` 로 9개 트리 슬롯·단축키 전부 비우고 `raks_skill_keys.json` 저장 · 둘째 안내 줄에 결과 6초 표시. ok=0 → 빨간 안내, 바인딩 유지.
- **SP 기반 12트리 스킬 개편 호환** — `SkillTabCore.SKILL_RESET_ITEM` · `K_SKILL_LV_PREFIX` · `K_SP_TOTAL` 상수와 `RpgSkill.srv.investedSpOf/resetSkills` 다리를 그대로 쓴다.
- **버튼 눌림 좌표** — 슬롯 5칸(66 + 5×36 − 1 = 245) 아래 249..269, 안내 272·282.
- **2026-12-25** — Lv.0 시작과 함께 레벨당 SP 1 → **2** (`RpgSkill_Shared.SP_PER_LEVEL = 2` · 총 SP = 레벨×2) · 스킬 초기화권 보유 수는 `rpg:state.skillTickets`(서버 1초 틱 동기화 — 4종 초기화권 보유 수를 서명에 포함)과 `skilltab:state.tickets` 중 큰 값. 자세한 내용은 `docs/rrpg-lv0-hotbar-plate.md`.

## 10. Lv.1 전 직업 회피 선택 — 「구르기」 / 「스텝」 (2026-12-30)

> 형락님 지시: **"스킬에 1렙에 구르기 배울수있게해줘 모든직업"** → **"구르기아니면 스탭 선택지로"**
> `main` only · 릴리즈 태그·`PATCH_NOTES.txt` 무변경 · 기존 스킬·전직·슬롯·단축키 데이터 100% 보존.

- **전 직업 공통 Lv.1 스킬 2종 (상호 배타 택1)** — `RpgSkill_Shared_v1.js` `SKILLS` 에 `common: true · job: '*' · tree: 'common' · exclusive: 'evade'` 로 추가. 직업 4종·전직 8종 모두 `treeAccessible` 통과 · 스킬 탭에서 SP 1로 배우고 슬롯(1~5)에 장착해 지정 키로 발동한다.
- **수치 (2026-12-31 최종 확정)** — 형락님 **"구르기 스텝 1렙은 이동거리 더줄여버리고 쿨도 좀더길게해"** → **"렙하나씩 찍어야 쿨줄고 이동거리도늘고"** → **"렙별로 무적시간도 차이나야해"** → **"구르기 5렙 4칸으로하고 아래로 더늘리고 / 스텝은 2칸 하고 아래로 늘리고"** → **"마나 사용량확 올려야겠어"**. Lv.1이 가장 짧은 거리·긴 쿨타임·짧은 무적이고, SP를 1씩 더 찍을 때마다 거리·무적이 늘고 쿨타임이 준다. `atLevel` 이 `evadeDist`→`evadeDistMax` · `cooldownMs`→`cooldownMsMax` · `iframeTicks`→`iframeTicksMax` 를 Lv.1~Lv.5 선형 보간한다(무적 1틱 = 50ms · 소수 틱 허용: `iframeTicks×50` 을 반올림해 ms 로 적용).

| | 구르기 `evade_roll` Lv.1 → Lv.5 | 스텝 `evade_step` Lv.1 → Lv.5 |
|---|---|---|
| 해금 · SP | Lv.1 · SP 1 (최대 Lv.5) | Lv.1 · SP 1 (최대 Lv.5) |
| 이동 거리 | 2.4 → 2.8 → 3.2 → 3.6 → **4.0칸** | 1.2 → 1.4 → 1.6 → 1.8 → **2.0칸** |
| 쿨타임 | 12 → 11 → 10 → 9 → **8초** | 6.0 → 5.5 → 5.0 → 4.5 → **4.0초** |
| 무적 프레임 | 0.28 → 0.36 → 0.44 → 0.52 → **0.60초** (5.6→7.2→8.8→10.4→12틱) | 0.14 → 0.18 → 0.22 → 0.26 → **0.30초** (2.8→3.6→4.4→5.2→6틱) |
| 마나 | 30 (고정) | 15 (고정) |

> 마나 상향 근거 — 자연 회복 2/초 기준 Lv.5 쿨마다 써도 구르기 8초 회복 +16 < 30(순손실 -14) · 스텝 4초 회복 +8 < 15(순손실 -7) 로 계속 쓰면 마나가 줄어든다.

- **상호 배타** — 하나를 배우면(투자 Lv.1 이상) 다른 하나는 잠김: 카드에 자물쇠 + `잠김 — 구르기 선택 중`, 클릭 시 `구르기/스텝을 배우는 중이라 … 잠겨 있어요 — 바꾸려면 [스킬 초기화]` 안내. 서버 `applySkillBatch` 도 최종 상태에 둘 다 >0 · 이미 배운 쪽을 0으로 내리기 · 반대쪽으로 갈아타기를 거부한다. **스킬 초기화(resetSkills)로 둘 다 비운 뒤 다시 고른다.**
- **발동 (2027-01-02 최종 — Epic Fight 정식 `DodgeSkill` 그대로 사용)** — 형락님 **"너왜 Epic Fight 에있는 구르기 안쓰고 직접만들어쓰냐?"**
  - 왼쪽 Alt(`key.epicfight.dodge` — `CombatAddonKeys_Client_v1.js` 가 공격/가드처럼 지정) → Epic Fight `ControlEngine.maybeDodge` → EF **DODGE 슬롯 스킬** → `CPSkillRequest` → 서버 `SkillContainer.requestCasting` → **`DodgeSkill.executeOnServer`** (`epicfight:roll` · `epicfight:step`).
  - 애니메이션(`playAnimationSynchronized` → `SPAnimatorControl`, 추적자+본인) · 모델 yaw · 루트 모션(클라 `LocalPlayerPatch` → `ActionAnimation.move` → `LivingEntity.move(SELF, …)` — 충돌 판정 그대로) · EF 자체 회피 무적(`ATTACK_RESULT=DODGEABLE_SOURCE_VALIDATOR`)은 **전부 Epic Fight 원본 동작**이다. KubeJS·raks_mobs 가 모션을 직접 재생하거나 좌표를 옮기지 않는다.
  - **방향** — EF `DodgeSkill.gatherArguments` 그대로(누르고 있는 WASD → 앞/뒤 애니메이션 + 카메라 기준 yaw 회전, 왼쪽 −90° · 오른쪽 +90°). 구르기 `epicfight:roll` = `roll_forward`/`roll_backward`, 스텝 `epicfight:step` = `step_forward/backward/left/right`.
  - **슬롯 장착 (`RpgSkill_Server_v1.js` `syncEvadeEfSkill`)** — 서버가 1초마다(그리고 SP 적용·초기화 직후) EF `SkillContainer(SkillSlots.DODGE).setSkill(...)` 로 플레이어가 투자한 스킬을 맞춘다: 구르기 → `epicfight:roll`, 스텝 → `epicfight:step`, 미투자 → 비움. `SPChangeSkill`(본인·추적자) 동기화 + `addLearnedSkill`. 생활 월드·일반(핫바) 모드는 EF 모드 자체가 VANILLA 로 강제되어(ControlEngine.maybeDodge 는 EPICFIGHT 모드에서만) 발동하지 않는다.
  - **성장·비용 훅 (`RpgSkill_Server_v1.js` `onEfDodgeCast`)** — EF `CAST_SKILL` 이벤트(서버 · EF 스태미나 차감 전 · 우선순위 10)에서 `epicfight:roll`/`epicfight:step` 만 잡아 처리한다: ① 마나(구르기 30 · 스텝 15) 부족 · 쿨타임(구르기 12→8초 · 스텝 6→4초) · EF 기력 부족 · 미투자 → `setSkillExecutable(false)` + `cancel()` 로 **발동 자체를 취소**하고 안내(쿨·마나 미차감) ② 통과 → 마나 차감 · `raks_skill_cd_<id>`(HUD 쿨타임) · 무적 프레임(`EVADE_IFRAME` — `iframeTicks×50ms`, 낙하·세계 밖·kill 피해 제외) · **거리 배율** `raks_mobs:dodge_motion`(목표 거리 ÷ EF 원본 3.52/1.342 → 루트 모션 수평 x·z 에만 곱함, y 보존)만 얹는다. EF 자체 조건(지상 등)이 이미 미충족(`!isExecutable`)이면 손대지 않는다.
  - **폴백·연출 없음** — `castEvade` · `evadeTeleport`(서버 `tp`) · `fxEvade`(파티클·소리) · `EpicFightAnimBridge.playDodgeAnimation` 을 **삭제**했다. 회피가 실패하면 이동·파티클 없이 EF 가 거절하거나(EF 조건) 이 훅이 취소 + 안내한다. 스킬 탭 슬롯 단축키로 회피를 눌러도 발동하지 않고 "왼쪽 Alt(Epic Fight 회피 키)로 발동해요" 안내만 한다.
  - **공허 낙하 가드** — `EpicFightAttackNoMoveMixin` 이 `DodgeAnimation` 루트 모션의 수평 좌표를 EF `LivingEntity.move` 에 넘기기 전에, RRPG 모험 차원의 플레이어 목표 지점 아래(1.1칸 까지)에 발판·벽·유체가 전혀 없으면 그 틱 수평 이동을 0 으로 막는다(반칸·1칸 단차는 정상 통과). 바닥을 뚫거나 공허로 떨어지지 않는다.
- **HUD** — `RpgCombatHud_Server_v1.js` `skillListOf` 가 보유한 공통 스킬을 `rpg:hud_cd` 목록에 포함 → 슬롯 5칸의 쿨타임 덮개·남은 초·발동 번쩍임이 그대로 동작한다. `RpgHud_Client_v1.js` `iconKeyOf` 는 `evade_roll`/`evade_step` → `shadow_step` 아이콘 키로 넘긴다(raks_mobs 자바 HUD 아이콘표에 있는 키, 모드 수정 없음).
- **UI** (`SkillTab_Client_v1.js`) — 2026-12-26 부터 비워 둔(`SKILL_WINDOW_EMPTY = true`) 12트리 격자 표시는 그대로 두고, 왼쪽 본문에 **Lv.1 회피 선택** 화면만 그린다: 직업 띠 · `Lv.1 회피 선택` · 카드 2장(아이콘 · 이름 · 성격 · 전방 N칸 · 무적 · 쿨타임 · 마나 · Lv.5 성장치 · `[−]` `[+]` `Lv.N/5` `[장착]`) · 안내 상자(선택 완료/미리 선택/잠김·전환 안내). 오른쪽 SP 박스 · 단축키 슬롯 5칸 · `[되돌리기]` `[적용]` · `[스킬 초기화]` 는 기존 화면을 공유한다. `[장착]` 은 첫 빈 슬롯에 바로 장착, 슬롯 클릭 피커 보유 목록에도 공통 스킬이 나온다. 헤더 부제 `· Lv.1 회피 선택 — 구르기 / 스텝 (모든 직업 공통 · 하나만 선택)`. 아이콘은 `icons_skills.png` 빈 칸 `[1,3]`(구르기 · 회전 화살표) · `[2,3]`(스텝 · 이중 화살표).
- **QA** — `KJ_PACK=roll_step_work/repo/pack/kubejs python3 roll_step_work/qa/run_qa.py` (서버 467 · 클라 328 검사) · `audit_qa/run_all.py` 9/9 ALL PASS. 미리보기: `roll_step_work/preview/*.png` (코드 재현 이미지).
- **2026-12-31 레벨 성장 확장** — `RpgSkill_Shared_v1.js` `atLevel` 이 구르기·스텝의 거리·쿨타임을 레벨에 따라 보간한다. 서버 `tryCast` 는 `atLevel(skill, 투자 Lv)` 사본으로 쿨타임(`cooldownMs`)·액션바(`cooldownSec`)·이동(`evadeDist`)을 적용하고, `RpgCombatHud_Server_v1.js` `skillListOf` 도 투자 레벨 사본을 실어 `rpg:hud_cd` 의 `cd`(총 쿨타임 ms)가 레벨 값을 따른다(클라 `RpgHud_Client` 는 그 `cdMs` 로 쿨타임 막대를 그린다). 스킬 창 카드·툴팁은 현재 레벨 수치(전방 N칸 · 무적 · 쿨타임)와 `다음 Lv.N → N칸 · 쿨 N초`(최대 레벨이면 최대 성장치)를 `atLevel` 계산 그대로 표시한다. 툴팁의 쿨타임 줄·`현재 Lv.N`·`미리 찍음`·`다음 Lv.N` 모두 `atLevel` 사본을 쓰고, `fmtEvadeSec` 은 소수 틱(0.28초 등)을 그대로 표시한다. 상호 배타는 그대로 — 한쪽을 고르면 반대쪽은 잠기고, 고른 쪽만 Lv.2~5로 올릴 수 있다. QA: `roll_lv_scale_work/qa/run_qa.py` (Lv.1·중간·Lv.5 이동거리/쿨타임 계산 검증 · 상호 배타 상태에서 선택한 쪽만 레벨업 검증 포함).

## 11. 왼쪽 Alt = 구르기/스텝 회피 전용 키 (2026-12-31) — 2027-01-02 Epic Fight 자체 회피 키로 되돌림

> **2027-01-02 (1.5.83 피드백)**: 형락님 **"너왜 Epic Fight 에있는 구르기 안쓰고 직접만들어쓰냐?"** → 이 절의 자작 Alt 발동은 제거하고 `key.epicfight.dodge` 를 다시 왼쪽 Alt 로 지정해 **Epic Fight 정식 DodgeSkill(epicfight:roll · epicfight:step)** 을 왼쪽 Alt 로 실행한다(위 「발동 (2027-01-02 최종)」). 아래 2026-12-31 기록은 이력으로만 남긴다.

> 형락님: **"EF 자체 Alt 회피는 끄고, 왼쪽 Alt를 우리 구르기/스텝 스킬 발동 키로 연결"** · `main` only · 릴리즈 태그·`PATCH_NOTES.txt` 무변경.

- **Epic Fight 자체 회피 OFF** — `client_scripts/CombatAddonKeys_Client_v1.js` 에서 `key.epicfight.dodge` 의 `key.keyboard.left.alt` 예외를 없애고 다른 Epic Fight 키와 같이 `key.keyboard.unknown` 으로 해제한다. 기존 유저 옵션에 `left.alt` 로 저장돼 있으면 `applyOnce()` 가 unknown 으로 바꿔 저장한다. `client_scripts/RpgEpicMode_Client_v1.js` 의 모험 차원 회피 키 복원 로직도 제거했고, `pack/options.txt` 기본값도 `key_key.epicfight.dodge:key.keyboard.unknown`.
- **발동 (`SkillTab_Client_v1.js`)** — 모험 월드(`kubejs:rrpg` · `kubejs:rrpg_boss` 정확히) · GUI/채팅 닫힘(`mc.screen == null`) · 생존·비관전(`isAlive` · `isDeadOrDying` · `isSpectator` 가드) · 기존 스킬 키와 같은 RRPG/바닐라 핫바 게이트를 모두 통과했을 때, 왼쪽 Alt(`GLFW_KEY_LEFT_ALT` = 342)를 누르면 지금 투자(Lv.1 이상)한 회피 스킬(`evade_roll` 우선, 없으면 `evade_step`)을 기존 `skilltab:cast` 채널로 보낸다.
  - 페이로드: `{ skill: 'evade_roll' | 'evade_step', slot: 장착 슬롯 번호(없으면 0), key: 'L-Alt', dir: 'forward' | 'backward' | 'left' | 'right' | '' }` — `dir` 은 누른 순간 눌린 WASD(없으면 `''` = 바라보는 방향).
  - 서버는 기존 `SkillTab_Server_v1.js` → `RpgSkill.srv.castByKey(p, skillId, keyLabel, dir)` 경로 그대로라 차원·직업·레벨·투자·쿨타임·마나 규칙이 동일하다.
- **엣지/중복 방지** — `InputEvent$Key` 는 `action === 1`(GLFW_PRESS)만 처리하고 `GLFW_REPEAT`(2)는 무시한다(꾹 눌러도 연타 없음). 누름 엣지에서는 `requestEvadeByAlt()` 로 접수만 하고 `flushAltEvade()` 가 같은/다음 클라 틱(≤50ms)에 1회만 보낸다 — 그 사이 같은 틱에 Alt+Tab·다른 모드 키·마우스 버튼이 함께 들어오거나 창 포커스(`mc.isWindowActive`)가 사라지면 조합으로 보고 취소한다(WASD 는 회피 방향 입력이라 취소하지 않음). tick 폴링은 `altPrevDown` 으로 눌림 전이(false→true) 때만 1회 접수하고, InputEvent 와 tick 폴백이 같은 누름에 겹쳐도 150ms 디바운스로 1회만 전송한다. Shift/Ctrl/Super 조합(다른 모드 단축키)은 건너뛰고, 마우스 버튼·GUI 열림은 무시한다.
- **미발동(무해 스킵)** — 생활 월드(overworld · nether · end 등) 완전 no-op · 구르기/스텝 미습득(Lv.0) 스킵(패킷 0회, 안내 남발 없음) · 사망/관전자/GUI·채팅 열림 미발동.
- **기존 슬롯 키 경로 유지** — 다른 키로 지정한 스킬 슬롯 발동은 그대로. 왼쪽 Alt(342)는 회피 전용으로 슬롯 키 발동(`tryCastFromKey`)에서는 제외한다.
- **QA** — `KJ_PACK=/workspace/repo/pack/kubejs python3 /workspace/audit_qa/run_all.py` → **9/9 ALL PASS** · `python3 /workspace/alt_evade_qa/run_qa.py` (QuickJS: dodge 해제 unknown · 모험 월드 Left Alt → `skilltab:cast` + `dir` · 생활 월드/GUI/Lv.0/연타/관전자/Alt+Tab 조합 미발동 · 기존 슬롯 키 회귀 — 64 클라 검사). 실기 확인은 게임 재시작 후.


## 12. SKL-C «RPG 직업 엠블럼 집중형» 디자인 반영 (2026-12-31 · 회피만 유지)

> 형락님: **[SKL-C 반영]** 버튼 → **"회피만남겨"** · `main` only · 릴리즈 태그·`PATCH_NOTES.txt` 무변경 · 새 명령어 없음.
> `SKILL_WINDOW_EMPTY = true` 는 **그대로** — 12트리 격자(4티어 16스킬)는 그리지 않고 Lv.1 전 직업 공통 회피 선택(구르기 / 스텝 — 상호 배타 택1)만 노출한다.

- **화면 (`SkillTab_Client_v1.js`)** — 설계 좌표 **논리 1600×900**(ESC-A·사운드 믹서·출석부 AT-B 와 같은 캔버스 · `layout()` 이 화면에 맞춰 k 배율). 좌측 9탭 사이드 독은 확정 시안대로 제거(ESC 닫기 · K/메뉴 탭 열기 유지).
  - 상단: `● RAKS CREATE | 스킬` 브랜드 필 · 닫기 ✕(원형) / 하단: `ESC` 키캡 힌트(닫기 · 카드 클릭 = SP +1 미리 찍기 · [키 지정] 후 키를 누르면 단축키 등록).
  - 왼쪽 엠블럼 패널(96..456): 금장 메달리온 링(24눈금 · r=94) 안에 직업별 금빛 글리프(전사 검 · 도적 단검 · 궁수 조준 · 법사 지팡이 · 전직 8종은 방패·표적 등) → 세리프 자간 **직업 이름**(46em) → `Lv.N · 전직 전/전직 · 역할` → 패시브(최대 3줄) → 마나 바 → **가용 SP 박스**(큰 숫자 · `/ 총 SP 사용 가능` · 투자 · 미리 찍음 안내 · 다이아몬드) → `[되돌리기]` `[적용]` → `[스킬 초기화] 초기화권 N장` → 안내 2줄 → **다음 전직**(`Lv.20 달성 + 1번째 보스 처치 후 해금` · 직업별 전직 갈래 `수호기사(검방) · 광전사(대검)` · 전직 완료 시 완료 정보).
  - 오른쪽(496..1504): `1차 스킬`(금장 밑줄) · `2차 스킬 (Lv.20+ · 보스)` 잠금 · 우측 `전사 1차 스킬 · Lv.1 회피 2종` → **`Lv.1 회피 선택`**(금장 세리프) + `모든 직업 공통 · 하나만 배울 수 있어요` + `상호 배타 · 하나만 선택` 칩.
  - **회피 카드 2장**(497×110): 선택 카드 = 금장 테 + 금빛 글로우 + 에메랄드 원형 아이콘 + `슬롯 N` 금 배지 + `[장착됨]` 금 버튼 · 호버 = 금장 테 · 기본 = 유리 · 잠김 = 어두운 카드 + 빨간 자물쇠 + `잠김 — 구르기 선택 중` + `Lv.5 …` 성장치. 이름 · 성격(`긴 거리 · 넉넉한 무적` / `짧은 거리 · 빠른 쿨타임`) · 현재 레벨 수치(`전방 N칸 · 무적 N초 · 쿨타임 N초 · 마나 N`) · `[−]` `[+]` `Lv.N / 5` · `Lv.5 …` 미리보기 · `[장착]`.
  - **회피 안내 패널**: 선택 완료 / 미리 선택 / 고르기 머리말 + 안내 3줄(잠김 클릭·장착 안내는 4번째 줄에 3초 표시).
  - **Lv.1~5 성장표**: 구르기·스텝 2열 × Lv.1~5 행 — 이동 거리 · 무적 · 쿨타임 · 마나(`atLevel` 실제 값). 현재 투자(또는 미리 찍은) 레벨 행을 에메랄드로, 확정 투자 레벨 행을 금색으로 강조. 잠긴 스킬 열은 흐리게 + `잠김 — … 선택 중`.
  - **선택한 스킬 상세 스트립**(496..1504 · 72): 마지막으로 마우스를 올린 회피 카드(기본 구르기) — 아이콘 · 이름 `Lv.N / 5` · `직업 · 해금 Lv.1 · 스킬당 최대 Lv.5` · 현재 레벨 설명 + `쿨타임 N초 · 마나 N · 지정 키 발동` · `현재 Lv.N` 값 · `다음 Lv.N` 값(최대 레벨이면 `최대 성장 달성`).
  - **스킬 단축키 5칸 가로 바**(778..850): `슬롯N` · 키 칸(없음/키 라벨 + `해제`) · `[키 지정]` · 아이콘 + 스킬명 + `비우기`(또는 `빈 칸`). 키 캡처 중에는 크림색 안내 필(`키를 누르세요 (ESC 취소 · 우클릭 해제)` / `1·2 는 포션 전용 키라 지정할 수 없어요`).
  - **오버레이**(모두 SKL-C 다크 글래스로 재구성): 호버 툴팁 · 슬롯 장착 피커(4열 격자 + [비우기] [닫기]) · [적용] 2단계 확인 모달 · [스킬 초기화] 확인 모달.
- **텍스처** `assets/kubejs/textures/gui/skill_sklc/` 19장 + `CREDITS.txt` — 모두 8bit RGBA · 완전 검정(RGB 0,0,0·A=255) 0픽셀 · rgb<4 0픽셀.
  - `backdrop.png` 800×450(시안 `make_bg` 블러 배경 오버레이) · `glow.png` 128×128 · `emblem.png` 376×376(메달리온 링) · `icons.png` 18칸×128px (Phosphor Icons MIT: sword · knife · crosshair · magic-wand · shield · target · sparkle · lock · diamond · check · arrows-clockwise · footprints · plus · minus · caret-right · x · arrow-clockwise · info — 흰 글리프 → 셰이더 색 틴트).
  - 9-slice 유리(코너 논리 px): `win9`(48 · r34 금장 창 + 8px 안쪽 금 링 + 네 모서리 다이아몬드) · `card_gold/card_hover/card_soft/card_lock`(24 · r18) · `panel_gold/panel_soft`(22 · r16) · `chip_on/chip_off`(18 · r14) · `btn_primary/btn_ghost/btn_dim`(20 · r20) · `btn_reset`(18 · r18) · `circle`·`circle_sel`(원형 아이콘 배경).
  - 생성기: `skill_sklc_art/build_textures.py` (수치는 확정 시안 `skill_tab_ui_design_work/render_c.py` 그대로).
- **검정 뭉개짐 방지**: 모든 blit 은 `rawBlit` 하나를 거쳐 `RenderSystem.enableBlend()` · `defaultBlendFunc()` · `setShaderColor(1,1,1,1)` → (틴트) → `g.blit` → finally 복원. 텍스처가 없으면 그 자리만 fill 폴백. `renderBackground` 호출 1회.
- **기능 100% 유지**: Lv.1~5 성장표(`atLevel`) · 상호 배타 잠금 · 마나 30/15 · 카드 클릭/[+]/[−] 미리 찍기 · 되돌리기 · [적용] 2단계 → `skilltab:batch` · [스킬 초기화] 2단계 → `skilltab:reset` · 카드 [장착] → 첫 빈 슬롯 · 피커 · 키 지정/캡처/해제 · `raks_skill_keys.json` · 지정 키 발동(`skilltab:cast`) · **왼쪽 Alt 회피 발동**(342 · `L-Alt` · `dir` WASD) · 서버 `EpicFightAnimBridge` 경로 — 패킷 채널·필드명 무변경.
- **제거**: 12트리 격자 그리기 함수(`drawTreeGrid`·`drawSkillTile`·`drawTreeTabs` 등)와 옛 베이지 창 틀·8탭 사이드 독 렌더 — 되살리려면 git 이력의 12-26 이전 화면 참고.
- **QA** — `KJ_PACK=/workspace/sklc_work/repo/pack/kubejs python3 /workspace/skill_sklc_qa/qa.py` → **707/707 PASS** (텍스처 19장 규격 · 소스 규칙 · 11상태×8논리해상도 + 특수 3상태 렌더 — ops/텍스트 겹침 0 · 콘솔 에러 0 · 흐름/Alt 회귀) · `audit_qa/run_all.py` **9/9 ALL PASS** · `ALT_EVADE_REPO=… alt_evade_qa/run_qa.py` **64 클라 검사 PASS**. 미리보기: `downloads/skill_tab_sklc_applied_preview.png`.
