# ⚔️ RRPG 보스전 딜 미터기 HUD — 추가 7 (2026-12-30)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 형락님 선택 **추가 10종 중 `7`번 「보스전 딜 미터기」**

`kubejs:rrpg_boss` 차원의 보스전(균사체 포자 군주 · 공허의 꽃 · 강철 기사 · Cataclysm 8종 · 삼두 흑요석 드래곤) 중
화면 우측 중간에 **실시간 딜 미터기(순위 · 닉네임 · 누적 피해량 · 기여도% · DPS + 비율 바)** 를 띄우고,
**보스 처치 시 8초간 최종 딜량 요약**을 보여 준다.

## 파일

| 파일 | 역할 |
|---|---|
| `kubejs/server_scripts/RpgBossDpsMeter_Server_v1.js` | 피해 누적(`EntityEvents.afterHurt`) · 0.5초 스냅샷(`raks:boss_dps`) · 처치 요약(`EntityEvents.death`) · 정리 |
| `kubejs/client_scripts/RpgBossDpsMeter_Client_v1.js` | 우측 중간 패널 렌더(`RenderGuiEvent$Post` LOWEST) · 8초 결과 요약 · `HudEdit` 위젯 `boss_dps_meter` |
| `docs/rpg-boss-dps-meter.md` | 이 문서 |

- startup 파일 변경 없음 → **게임 재시작 불필요**(서버 `/reload` + 클라이언트 스크립트 갱신·재접속).
- 다른 스크립트를 고치지 않는 독립 스크립트다. 저장 파일 · 명령어 · 단축키 없음.
- 기존 `RpgBossMeter_Server_v1.js` 의 처치 채팅 요약은 그대로 둔다 — 이 기능은 채팅을 보내지 않아 중복 스팸이 없다.

## 보스 판정 (서버)

- 차원: `kubejs:rrpg_boss` 전용.
- 태그: `rrpg_boss` · `rrpg_boss_spore` · `rrpg_boss_void` · `rrpg_dragon_boss` · `rrpg_boss_knight` · `rrpg_boss_cataclysm` 중 하나.
- 제외: `rrpg_boss_add`(쫄) · `rrpg_boss_minion`(소환수) · `rrpg_dummy`(허수아비) · `rrpg_zone_spawn` · 플레이어.
- 균사체 포자 군주 확정 처치용 마지막 1피해(`persistentData raks_boss_finishing = 1`)는 집계하지 않는다.

## 피해 누적 · 공격자 귀속

- `EntityEvents.afterHurt`(= `LivingDamageEvent$Post`)의 **최종 피해** `event.getDamage()` 를 그대로 누적한다
  (방어력 · 저항 감소 후 · 게임이 실제로 깎은 값).
- 공격자: `source.getEntity()` → (플레이어가 아니면) `getOwner()` 사슬(투사체 · 길들인 펫 · 소환수, 최대 3단)
  → `source.getDirectEntity()` → `source.causingEntity` / `source.player` 순으로 플레이어를 찾는다.
- 보스 엔티티 id 별 `FIGHTS` 해시에 플레이어 UUID 키로 `{ name, dmg }` 숫자만 더한다(O(1) · 문자열 누적 없음).
- 보스 표시 이름: 커스텀 이름(`Lv.N ` 접두사 제거) → 타입 id 표(균사체 포자 군주 · 공허의 꽃 · 강철 기사 ·
  Cataclysm 8종 · 삼두 흑요석 드래곤) → 엔티티 기본 이름 → `보스`.

## 전송 (`raks:boss_dps` · 서버 → 클라)

| t | 필드 | 시점 |
|---|---|---|
| `live` | `id, name, total, sec, n, rows` | 전투 중 10틱(0.5초)마다 |
| `end` | 위와 같음 | 보스 처치 순간 1회 |
| `clear` | `id` | 60초 넘게 피해 없음(전멸 · 시간 초과 · 이탈) 또는 보스 엔티티 소멸 |

- `rows` = `닉네임|누적피해|DPS` 줄들(`\n` 구분 · 누적 피해 내림차순 · 최대 8줄 · 넘으면 상위 8명만, `n` 은 전체 인원).
- `DPS = 누적 피해 ÷ 경과 초` (분모 최소 1초 · `sec` = 첫 타격부터의 경과 초, 소수 1자리).
- 수신 대상
  - `live` / `clear`: `kubejs:rrpg_boss` 차원에 있고 (**이 보스에 피해를 넣은 참여자** 또는 **보스 128블록 안**).
  - `end`: 참여자(온라인이면 차원 무관) + 보스 차원 128블록 안.
- 처치 · 정리 후 기록은 바로 삭제(같은 보스에 대한 중복 발송 없음). 기록은 서버 메모리만 사용.

## HUD (클라이언트)

```
◆ 균사체 포자 군주                          0:12
──────────────────────────────────────────────
1  형락                  12,345   48.6%  1,004/s
   ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ (금)
2  민수                   8,210   32.3%    667/s
   ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░ (은)
3  지우                   4,845   19.1%    394/s
   ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░ (동)
총 피해 25,400 · 3명 · 12.3초
```

- **모노 다크 글래스**: 반투명 차콜 `0xCC0B0E15` · 스틸 테두리 `0x663C4A62` · 왼쪽 금색 띠 `0xFFFFD166` · 흰 글자.
- 각 줄: `순위`(1 금 · 2 은 · 3 동 · 그 외 회색) · `닉네임`(61px 넘으면 `..` 말줄임) · `누적 피해량` · `기여도%` · `DPS` +
  가로 비율 바(1위 피해 기준 · 2px · 1·2·3위는 금·은·동, 그 외 스틸 블루). **본인 줄은 금색 틴트 + 금색 이름**.
- 헤더: `◆` + 보스 이름(헤더 폭에 맞춰 말줄임) + 오른쪽 경과 시간(`m:ss`).
- 꼬리: `총 피해 {total} · {인원}명 · {경과}` — 1,000,000 이상은 `1.23M`, DPS 10,000 이상은 `12.3K/s` 로 줄여 표시.
- **처치 후 8초**: 헤더가 `◆ {보스} 처치 … 최종 딜량`(금색)으로 바뀌고 같은 줄들을 최종 값(DPS = 누적 ÷ 전투 시간)으로
  보여 준다. 패널 맨 아래 금색 진행선이 8초에 걸쳐 줄어들고 마지막 0.6초에 페이드아웃한다.
- 실시간 패널은 서버 스냅샷이 3초 넘게 끊기면(차원 이탈 · 전투 종료) 자동으로 숨는다. `clear` 를 받으면 즉시 숨는다.
- `kubejs:rrpg_boss` 밖 · 다른 화면 열림 · F1(숨은 HUD)에서는 그리지 않는다(HUD 편집 중 예외).

## HUD 편집

- 위젯 id `boss_dps_meter` · 라벨 **`보스 딜 미터기`**.
- 기본 자리: 화면 오른쪽 중간(오른쪽 여백 8 · 세로 가운데) · 폭 216 · 높이 `42 + 15 × 줄 수`(3줄 = 87 · 960×540 기준 `736,227 ~ 952,314`).
  하단 HUD(`rpg_hud`) · 우하단(`money` · `voice_mic`) · 좌상단(`zone_corner_badge`) · 상단(`boss_spore_clock`)과 겹치지 않는다.
- 드래그 · 휠 배율(0.6~1.6) · 숨김 · 초기화 그대로 지원. 기본값(dx=0, dy=0, scale=1)이면 pose 변환 없음.
- 편집 중 실데이터가 없으면 데모 3줄(`형락 12,345 · 민수 8,210 · 지우 4,845` · 25,400 · 12.3초)을 보여 준다.

## 블렌드 가드

그리기 전 `RenderSystem.enableBlend()` · `defaultBlendFunc()` · `setShaderColor(1,1,1,1)`,
끝나면 이전 셰이더 색 복원 + `enableBlend()` + `defaultBlendFunc()` (RpgHud · RRPG_ZoneBadge 와 같은 방식).

## 처치 기록판 연동 (추가 5 · 2027-01-01)

처치(`onDeath`) 요약을 만든 직후 `safe('record', …)` 로 `global.RpgBossSpore.recordSrv.onBossCleared(...)` 를 부른다
(`RpgBossRecord_Server_v1.js` — 보스별 최단 처치 시간 · 최고 단위 DPS · 최근 5건 저장 · 신기록 [신기록!] 알림).
넘기는 값은 위 처치 요약과 같은 `sec` · `total` · 참가자(`rec.by`) · 보스 엔티티 그대로이며, 기록 서버가 없거나 오류가 나도
딜 미터기 동작에는 영향이 없다. 자세한 내용은 `docs/rpg-boss-record.md`.
