# 「내 정보」 능력치 · 상세 정보 (능력치 탭 리뉴얼 · 2026-12-30)

인벤토리 사이드 독의 **능력치** 탭(화면 제목 `내 정보`)을 형락님 참고 사진 구성으로 리뉴얼했다.
`main`에만 반영(릴리즈 태그 · `PATCH_NOTES.txt` 무변경).

## 화면 구성

머리띠: `내 정보` 제목 + 하위 탭 3개 — **능력치** · **상세 정보** · **스탯 분배**

### ① 능력치 탭
- 왼쪽 카드: 닉네임 · 직업·전직 칩 · 칭호 / 캐릭터 미리보기(바닐라 `InventoryScreen.renderEntityInInventoryFollowsMouse`) /
  장착 6칸(투구 · 갑옷 · 바지 · 신발 · 주무기 · 보조손) / `Lv.X` · 경험치 `%` 바
- 오른쪽 위: **전투력** · **생존력** 카드 (`기준의 ○○%` — 같은 레벨 권장 기준 대비). 누르면 상세 정보 탭으로 이동.
- 오른쪽 아래: **공격 / 생존 / 기타** 2열 표
  - 공격: 공격력 · 원거리 공격력 · 치명타 확률 · 치명타 피해 · 쿨타임 감소 · 공격 속도
  - 생존: 생명력 · 방어력 · 받는 피해 감소 · 넉백 저항
  - 기타: 마나(현재/최대) · 마나 회복(/초) · 이동 속도 · 구르기 재충전

### ② 상세 정보 탭
- 왼쪽: 출처별 분해표 — **능력치 | 장비 | 패시브/세트 | 합계**
  - 행: 공격력 · 치명타 확률 · 치명타 피해 · 쿨타임 감소 · 공격 속도 / 생명력 · 방어력 / 마나 · 마나 회복 · 이동 속도 · 구르기 재충전
  - `장비` 몫 = 합계 − 능력치 몫 − 패시브/세트 몫 (기본값 + 무기·방어구·장신구·기타)
- 오른쪽: **같은 레벨 대비** 5각형 레이더 — `내 장비`(금) vs `평균`(회색 = 기준 100% 오각형, 바깥 고리 150%)
  - 축: 공격력 · 치명타(기대 배율) · 마나 · 생명력 · 방어력 / 아래에 5지표 `%`

### ③ 스탯 분배 탭
기존 능력치 창(스탯 +/- · 되돌리기 · 적용 확인 모달 · 직업 선택 · 초기화권 3종 · 전직)을 그대로 옮겼다. 동작·패킷 변경 없음.

## 데이터 구조

| 파일 | 역할 |
|---|---|
| `startup_scripts/RpgDetail_Shared_v1.js` | `global.RpgDetail` — 행 정의 `ROWS` · 레이더 축 `AXES` · `baseline(level, job)` (같은 레벨 권장 기준) · `powerOfStats`(보스 던전과 같은 식) · `survivalOf` · `critMultOf` · 채널 `rpg:detail` / `rpg:detail_req` |
| `server_scripts/RpgDetail_Server_v1.js` | 능력치 상세 스냅샷 생성 → `rpg:detail`. 클라 요청(`rpg:detail_req {act:'sync'}`) 시 즉시, 그 외에는 20틱마다 바뀐 플레이어만. |
| `client_scripts/RpgDetail_Client_v1.js` | `rpg:detail` 수신 → `RpgDetail.cli.state()` / `request()` |
| `client_scripts/Menu_Client_v1.js` | `drawStatsSubTabs` · `drawStatsAbilityBody` · `drawStatsDetailBody` · `drawAllocBody`(기존) |

### 서버 스냅샷의 출처 몫 (실서버 계산 값)
- 합계: 공격력 `ATTACK_DAMAGE` 총합 · 방어력 RRPG 방어력 · 피해 감소·넉백 저항(RpgGearStats) · 치명타·쿨감(RpgLevel 상태) · 생명력 `MAX_HEALTH` · 마나·마나 회복(RpgJob onTick 식)
- 능력치 몫: `RpgLevel.statEffects(job, stats, level)`
- 패시브/세트 몫: 직업 무기 보너스(+`weaponCurveBonus`) · 직업 치명 기본 + 세트 치명(`J.srv.critBaseOf`) · 전사 패시브 체력(+4 · 부적 +2) · 4부위 세트 보너스(`J.srv.setBonusOf`) · 기본 치명 피해 150% · 직업 기본 마나 · 법사 지팡이 최대 마나 +20 · 기본 마나 회복 2/초(부적 +50%) · 도적 구르기 재충전(`J.srv.dodgeRechargeBonus`)
- 장비 몫: 위 둘을 뺀 나머지 (기본값 + 장비 + 장신구 · Curios)

### 같은 레벨 기준 (baseline)
지금 레벨이 입을 수 있는 가장 높은 직업 방어구 티어(Lv.5/10/15/20 · Lv.5 미만·무직은 Lv.1 공용 4) ·
직업 기본 무기(무직 초보자의 나무검 2.2) · 레벨×2 스탯 포인트를 주 스탯에 균등 분배 · 장신구 없음.
전투력 = `RpgBossSpore.powerOf(atk, def, lv, statPower)` (보스 던전 '내 전투력'과 같은 식).
생존력(UI 표시용 지표) = `유효체력(체력 ÷ (1−피해감소)) × 90 + 방어력 × 60 + 마나 × 5 + 넉백저항 × 500`.
치명타 축 = 치명타 기대 배율 `1 + 치명확률 × (치명피해 − 1)`.

## 재시작 필요
`RpgDetail_Shared_v1.js`(startup)가 새로 들어가므로 **클라·서버 모두 게임 재시작**이 필요하다
(서버 스크립트만이라면 `/reload`로도 되지만 startup 파일은 재시작 시에만 로드).

---

## 2026-12-31 — PF-A 모노 다크 글래스 리디자인 (`Menu_Client_v1.js`)

「내 정보」(능력치 3탭) 화면을 프로필 PF-C 와 같은 패밀리 룩으로 전면 리뉴얼했다. 논리 1600×900 캔버스에
화면 크기에 맞춰 k 배율 · 왼쪽 사이드 독(활성 `능력치`) · 상단 `● RAKS CREATE | 내 정보` · 닫기 동그라미 ·
머리띠(`내 정보` · 닉네임 · 칭호 칩 · 탭별 부제) · 오른쪽 분절 컨트롤 `능력치 / 상세 정보 / 스탯 분배` · 바닥 ESC 힌트.

| 탭 | 구성 |
|---|---|
| ① 능력치 | 왼쪽 캐릭터 카드(닉네임 · 직업·전직 칩 · 칭호 `[이름] 장착 중` · 3D 무대 · 장착 6칸 · Lv·EXP 바 · `상세 정보 ›`)+ 전투력·생존력 카드(기준의 N% 배지 · 0~150% 비교 바 + 100% 표식) + `능력치` 표(공격/생존/기타 2열 — 값·아이콘 기존 그대로) |
| ② 상세 정보 | 왼쪽 `출처별 분해표`(능력치 \| 장비 \| 패시브/세트 \| 합계 · 그룹 머리 + 교차 행 음영 + 행 아이콘) · 오른쪽 `같은 레벨 대비` 5각 레이더(격자 50/100/150 · 평균 회색 오각형 · 내 장비 골드 다각형 + 꼭짓점 글로우) + 5지표 % 바 |
| ③ 스탯 분배 | 왼쪽 카드(닉네임 · `Lv.N · 직업` 칩 · RPG 경험치 바 · 남은 스탯 포인트/임시 대기 · 스탯 4행 +/- 버튼 · 직업 선택 버튼 또는 `직업·전직` 카드 · `되돌리기`/`적용`) · 오른쪽 전투력 엠블럼 + 적용 전 미리보기(+증감 칩) + 장비/스탯/레벨 몫 · `능력치` 카드(임시 분배 반영 증감 표시) · `초기화권` 3칸(보유 수량 · 사용 가능) |

- 텍스처는 프로필 PF-C 와 공용 `assets/kubejs/textures/gui/profile_pfc/` (아이콘 아틀라스 `icons.png` · `backdrop.png` · `glow.png` · `disc.png` · `ringc.png` · 8-bit RGBA · 완전 검정 0픽셀). 모든 `blit` 은 `pfsRaw` 하나로 블렌드·셰이더 색을 강제·복원한다.
- 동작·패킷·데이터 변경 없음: `rpg:detail` / `rpg:detail_req` 스냅샷, `rpgRequest('alloc_batch' · 'reset' · 'job' · 'advance')`, `pending` 임시 분배, `allocConfirmOpen` 적용 확인 모달, `rpgResetModal` 초기화 2단계 확인 모달(보유 0장이면 확인 비활성), 직업 2단계 확인 · 전직 화면 이동(`rpg:advopen`), 하위 탭 `stsub:*`, 독 탭 `tab:*`, `close`.
- 모달(적용 확인 · 초기화 확인)도 다크 글래스로 같은 내용을 그리고, 모달이 열리면 뒤쪽 클릭 영역은 비운다(ESC 로 닫기).
- 스탯 행 호버 툴팁은 다크 글래스 패널로 `statLinesOf` · `softCapHintLines` 내용을 그대로 보여 준다.
- 검증: `profile_pfc_work/qa/qa.py` (278 CHECK 중 능력치 3탭 렌더·조작 포함, 8해상도 겹침 0) · `audit_qa/run_all.py` 9/9 ALL PASS · 프리뷰 `downloads/profile_pfc_applied_preview.png`.
- 반영: `Menu_Client_v1.js` 클라 스크립트(F3+T) — startup·서버 변경 없음.
