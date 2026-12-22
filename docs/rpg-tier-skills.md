# 🔥 RRPG 상위 스킬 15종 — Lv.10 · 20 · 30 (2026-12-22)

> **2026-12-22 전 직업 밸런스 조정 반영** — 아래 계수·마나·쿨타임은 조정 후 값이다. 기본 10종의 조정 후 값과 조정 전후 비교는 `docs/rpg-balance.md` 참고.

직업 5종 × 상위 스킬 3개(Lv.10 · 20 · 30)를 더해 **직업마다 액티브 스킬 5종(전체 25종)** 이 됐다.
모든 상위 스킬은 **`trigger: 'key_only'`** — 스킬 탭에서 지정한 단축키(RRPG 차원 전용)로만 발동하고, 기존 조건 발동(방패 막기·웅크리기 등)은 기존 10종 그대로다.

> **2026-12-22 법사(mage) 예외 — “스킬 키로 선택 → 우클릭 캐스팅 발동”** (`docs/rpg-mage-cast.md`):
> 법사 스킬 5종(`fireball` · `lightning` · `frost_lance` · `meteor_fall` · `thunder_storm`)은 단축키를 누르면 바로 발동하지 않고 **선택(프라이밍)** 만 된다.
> 우클릭을 유지해 스킬별 캐스팅 시간(600/700/750/1000/1200ms)을 채우면 `RpgSkill_Server.castDirect` 가 같은 스킬 실행 로직을 그대로 호출한다.
> 캐스팅 완료 후 선택은 자동 해제되고, 선택 없이 우클릭하면 기본 원소 마법탄이 나간다. 타 직업 단축키·조건 발동은 기존 그대로다.

## 파일

| 파일 | 역할 |
|---|---|
| `startup_scripts/RpgSkill_Shared_v1.js` | `SKILLS` 에 상위 15종 메타데이터(슬롯 2·3·4 · unlock 10/20/30 · tier · ult · cooldownMs/Sec · manaCost · coef · manaPower · range · radius · knockback · 고유 필드) |
| `server_scripts/RpgSkillTier_Server_v1.js` | **신규** — 15종 실행(`S.srv.tier.cast`) · 상태이상(`addEffect`/`cleanseHarmful`) · 신수 등불 장판(`zones` · `totemTick`) · 파티 영향(`partyAffected`) · 지면 조준(`groundAim`) · 직선 관통(`lineHits`) · 순간이동 |
| `server_scripts/RpgSkillTierFx_Server_v1.js` | **신규** — 원신풍 다층 이펙트 15종(`FX.tier.emit`) · 궁극기 비네트 플래시(`rpg:vfx` alpha ≤0.16 · zoom ≤2.5 · kind `ult`) · 카메라 흔들림(`rpg:skillfx`) · 24블록 RRPG 플레이어 한정 파티클 · 파티클 예산(일반 ≤260 · 궁극기 ≤320) · `DustParticleOptions`+`Vector3f` 폴백 |
| `server_scripts/RpgSkill_Server_v1.js` | `executeSkill` 끝에 `S.srv.tier.cast` 위임 · `castByKey` 대상 필요 목록에 `abyss_exec` 추가 · `S.srv.util` 공용 헬퍼 노출 |
| `client_scripts/RpgHud_Client_v1.js` | 스킬 슬롯 5칸 + 상위 15종 아이콘 + `[1] HP ×N` / `[2] MP ×N` 물약 퀵슬롯 |
| `server_scripts/RpgCombatHud_Server_v1.js` | 쿨타임 패킷 `s0..s4` 확장 |
| `client_scripts/SkillTab_Client_v1.js` · `startup_scripts/SkillTab_Shared_v1.js` | 5장 카드 · 5슬롯 · `RRPG 전용 단축키` 배지 · 키 1·2 예약 · RRPG만 가로채기 |
| `client_scripts/Codex_Client_v1.js` · `Menu_Client_v1.js` | 도감 직업 상세 5종 목록 · 능력치 탭 스킬 목록 5종 |
| `docs/skill-tab.md` · `docs/rpg-potion.md` | 5슬롯·단축키 분리 · 물약 퀵슬롯 문서 |
| `downloads/RRPG_상위스킬15종_미리보기.png` | 15종 카드형 개념 시각화(실제 스크린샷 아님) |

## 상위 스킬 15종

| 직업 | 슬롯 | Lv | 아이디 | 이름 | 쿨 / 마나 | 계수 (마나 몫) | 효과 |
|---|---|---|---|---|---|---|---|
| 전사 | 2 | 10 | `earth_shatter` | 대지 분쇄 | 10초 / 20 | 360% (0) | 전방 원형 지진 충격파 반경 3.5 · 짧은 에어본(+0.55) |
| 전사 | 3 | 20 | `iron_roar` | 철벽 포효 | 16초 / 25 | — | 7칸 파티에 저항(Resistance I) 10초 · 받는 피해 -20% |
| 전사 | 4 | 30 | `lava_cleave` | **용암 일섬** (궁극기) | 22초 / 35 | 650% (0) | 전방 14칸 거대 화염-황금 참격파 |
| 도적 | 2 | 10 | `venom_flurry` | 독날 난무 | 8초 / 18 | 70%×3 (0) | 전방 3연속 베기 · 중독 3초 |
| 도적 | 3 | 20 | `smoke_veil` | 연막 은신 | 15초 / 22 | — | 흑연 연막 폭발 · 6초 이동속도 II · 공격력 I |
| 도적 | 4 | 30 | `abyss_exec` | **심연의 처형** (궁극기) | 22초 / 30 | 900% (0) | 대상 앞 1.6칸 순간이동 + 진홍-보라 X자 참격 |
| 궁수 | 2 | 10 | `gale_rain` | 질풍 화살비 | 11초 / 14 | 120% (0) | 목표 지점 반경 4칸 화살비 + 청록 소용돌이 |
| 궁수 | 3 | 20 | `vine_snare` | 속박 덩굴 | 14초 / 14 | 90% (0) | 반경 4.5칸 덩굴 폭발 · 둔화 II 4초 |
| 궁수 | 4 | 30 | `star_meteor` | **성운 유성시** (궁극기) | 24초 / 22 | 200% (0) + 확산 120% | 22칸 별빛-청록 관통 에너지파 + 끝점 확산 충격파 3.5칸 |
| 법사 | 2 | 10 | `frost_lance` | 빙결 창 | 8초 / 12 | 600% (25%) | 18칸 냉기 창 관통 · 둔화 II 3초 · 빙결 100틱 |
| 법사 | 3 | 20 | `meteor_fall` | 유성 낙하 | 14초 / 20 | 1600% (25%) | 하늘 화염 메테오 낙하 반경 4.5칸 대폭발 |
| 법사 | 4 | 30 | `thunder_storm` | **천벌의 뇌우** (궁극기) | 20초 / 28 | 1800%×5 (25%) | 범위 7칸 5갈래 연속 낙뢰(같은 적 최대 3타) + 전격 원소 문양 |
| 도사 | 2 | 10 | `pure_talisman` | 정화의 부적 | 10초 / 25 | 220%×3 (15%) | 전방 비취 부적 3연사 · 적중한 적 2초 둔화 I · 8칸 파티 디버프 해제(이로운 효과 유지) |
| 도사 | 3 | 20 | `spirit_totem` | 신수 등불 | 18초 / 40 | 420% (15%) | 8초 옥색 등불 장판 반경 4.5 · 1초마다 적 피해(총량/8)·둔화 I 2초 + 아군 회복 +1.5 |
| 도사 | 4 | 30 | `immortal_palace` | **선인의 천궁** (궁극기) | 26초 / 70 | 500% (15%) | 9칸 금-비취 6각 마법진 · 파티 대량 회복 + 흡수 II(보호막) + 힘 II 10초 |

* **마나 몫**: 물리 직업(전사·도적·궁수) 0 · 법사 0.25 · 도사 0.15 — 기존 `skillPower` 곡선을 그대로 쓴다.
* **해금**: Lv.10 · 20 · 30. 잠기면 `locked`, 대상 필요 스킬(`abyss_exec`)은 사거리 12칸 안 바라보는 적이 없으면 `no_target`(쿨타임 미소모).

## 공통 규칙

* **RRPG 차원 전용** — 다른 차원에서는 `notrigger`(쿨타임·마나 변화 없음).
* **지형 파괴 절대 금지** — 피해 · 파티클 · 사운드 · 상태이상뿐. 폭발 엔티티 · 블록 변경 코드가 없다(`meteor_fall` · `lava_cleave` · `thunder_storm` 포함).
* **이펙트 규칙** — `RpgSkillFx_Server_v1.js` 와 같은 `DustParticleOptions`(+`Vector3f` 폴백) · 레벨 파티클은 24블록 안 RRPG 플레이어에게만 전송 · 파티클 예산 일반 ≤260 / 궁극기 ≤320 · 좌표는 유한값만.
* **Lv.30 궁극기 5종** — 원소색 비네트 플래시(알파 ≤0.16) + 미세 FOV 줌 킥(≤2.5°) + 묵직한 카메라 흔들림 + 4종 이상 사운드 조합.
* **상태이상** — 바닐라 `MobEffectInstance`(Resistance/Strength/Slowness/Speed/Poison/Absorption). 클래스 로딩에 실패하면 조용히 건너뛰고 피해·연출은 진행.
* **신수 등불 장판** — `ServerEvents.tick` 10틱마다 `totemTick` — 1초 간격 피해/회복 펄스, 만료 시 제거.
* **기존 10종 불변** — 상위 15종은 `RpgSkillTier_*` 로 분리하고 `S.srv.tier` · `S.fxSrv.emit` 래핑으로만 연결.

## QA

```
KJ_PACK=work/Create_tier15/pack/kubejs python3 tier_qa/run_qa.py      # 정적 + 서버 + Dust 폴백 + 스킬 탭 클라 + HUD 클라
KJS_REPO=work/Create_tier15 python3 rpgskill_qa/run_qa.py              # 25종 정의 + 기존 10종 회귀
KJS_REPO=work/Create_tier15 python3 rpghud_qa/run_qa.py
KJ_PACK=work/Create_tier15/pack/kubejs python3 skilltab_qa/run_qa.py
KJ_PACK=work/Create_tier15/pack/kubejs python3 codex_qa/run_qa.py
KJ_PACK=work/Create_tier15/pack/kubejs python3 audit_qa/run_all.py
```
