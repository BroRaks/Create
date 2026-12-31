package com.raks.mobs.client.fx;

import java.util.ArrayList;
import java.util.List;

/**
 * ⚔️ 강철 기사 (mowziesmobs:ferrous_wroughtnaut · Mowzie's Mobs 1.8.2) — 1:1 정확한 피격 칸 장판 패턴표.
 *
 *  원작 실측 (CFR 디컴파일 · AnimationFWNAttackAI / AnimationFWNVerticalAttackAI / AnimationFWNStompAttackAI / EntityWroughtnaut):
 *   · ATTACK_ANIMATION (50틱) · ATTACK_TWICE_ANIMATION (36틱) — 도끼 횡베기 근접 모션.
 *       → **바닥 장판 없음** (형락님: "횡베기 같은건 장판이 아니지않아? 그런 모션은 장판빼고").
 *   · VERTICAL_ATTACK_ANIMATION (105틱) — tick 27 판정 r 5.0 · arc 40°(±20°) · dmg×1.5.
 *       tick 27~84 (tick > 26 && tick < 85) vulnerable — 원작 hurt(): 정면 220°(±110°) 안은 데미지 무효,
 *       **등 뒤 140°(|rel| ≥ 110°) 에서만 피해** → 약점 칸(에메랄드/시안)은 그 등 뒤 140° · r 5.0.
 *   · STOMP_ATTACK_ANIMATION (40틱) — tick 10/12/14/16 마다 d = tick/2 − 2 = 3,4,5,6 고리 확산.
 *       판정은 원 위 표본점의 ±1.5 상자(AABB) → 셀 ±1.5 상자와 원의 교차 = ExactTileGrid.ringHitsBox.
 *       tick 0~9(외침 예고) 동안에는 고리 3·4·5·6 전체 위험대(합집합)를 예고한다.
 *   · ATTACK_THRICE_ANIMATION (59틱) — tick 24 판정 r 5.2 (range+0.2) · 각도 검사 없음 = 360°.
 *       원작 콤보 3타 + RpgBossKnight_Server_v1.js 커스텀 차징 회전 패턴(같은 모션 재사용) 공용.
 *       tick 0~23 예비(차징 1.2초) → tick 24 발동 → tick 24~33 착탄 잔광.
 *
 *  순수 Java — 단위 테스트에서 그대로 컴파일·실행한다.
 */
public final class WroughtnautPatterns {
    private WroughtnautPatterns() {}

    // ── 원작 애니메이션 지속 틱 (Animation.getDuration()) ──
    public static final int DUR_HURT = 15;
    public static final int DUR_DIE = 130;
    public static final int DUR_ATTACK = 50;
    public static final int DUR_ATTACK_TWICE = 36;
    public static final int DUR_ATTACK_THRICE = 59;
    public static final int DUR_VERTICAL = 105;
    public static final int DUR_STOMP = 40;
    public static final int DUR_ACTIVATE = 45;
    public static final int DUR_DEACTIVATE = 15;

    // ── SHAPE_KNIGHT_FX kind (변형) ──
    public static final int V_SLAM_TELE = 0;    // 수직 내려찍기 예고 — 전방 부채꼴 40° · r 5.0
    public static final int V_SLAM_IMPACT = 1;  // 수직 내려찍기 착탄 — 같은 부채꼴 섬광
    public static final int V_WEAK = 2;         // 등 뒤 140° 약점 — |rel| ≥ 110° · r 5.0 (에메랄드/시안)
    public static final int V_STOMP_RING = 3;   // 발구르기 확산 고리 d (inner=d · 상자 반폭 w=1.5)
    public static final int V_SPIN_TELE = 4;    // 360° 회전 베기 차징 — r 5.2 원
    public static final int V_SPIN_IMPACT = 5;  // 360° 회전 베기 착탄 — 같은 r 5.2 원 섬광
    public static final int V_STOMP_TELE = 6;   // 발구르기 예고 — 고리 3·4·5·6 전체 위험대 합집합
    // ── 2026-12-31 전용 모션 4종 (보통·어려움 전용 · duration 72/84/96/58) ──
    public static final int V_RUSH_TELE = 7;     // KN-1 강철 돌진 예고 — 1×12 직선 회랑(기점 제외 12칸 · REGION_CORRIDOR)
    public static final int V_RUSH_IMPACT = 8;   // KN-1 돌진 베기 — 보스가 지나는 1칸 착탄 섬광(REGION_SQUARE r=0.5)
    public static final int V_LEAP_TELE = 9;     // KN-2 도약 내려찍기 예고 — 3×3 정사각 9칸(REGION_SQUARE r=1.5)
    public static final int V_LEAP_IMPACT = 10;  // KN-2 착탄 — 같은 3×3 9칸 섬광
    public static final int V_CYCLONE_TELE = 11; // KN-3 2연속 360° 회전 예고 — r5.2 원 89칸
    public static final int V_CYCLONE_IMPACT = 12; // KN-3 회전 착탄 — 같은 r5.2 원 89칸
    public static final int VARIANT_COUNT = 13;

    // ── 전용 모션 지속틱 (WroughtnautMotions.DURATIONS 와 동일 값 — 이 클래스는 MC 타입 0 순수 Java) ──
    public static final int DUR_RUSH = 72;
    public static final int DUR_LEAP = 84;
    public static final int DUR_CYCLONE = 96;
    public static final int DUR_TWIN = 58;

    // KN-1 강철 돌진 베기 (72틱): 0~19 예고 → 20~31 돌진 판정(매 틱 1칸) → 36~59 약점 → 71 종료
    public static final int RUSH_TELE_TO = 19;
    public static final int RUSH_HIT_FROM = 20;
    public static final int RUSH_HIT_TO = 31;
    public static final int RUSH_WEAK_FROM = 36;
    public static final int RUSH_WEAK_TO = 59;
    public static final double RUSH_LINE_W = 0.5;
    public static final double RUSH_LINE_LEN = 12.5;   // 1 <= t <= 12.5 · w 0.5 → 기점 칸 제외 정확히 12칸
    public static final double RUSH_CELL_HALF = 0.5;   // 착탄 1칸 = REGION_SQUARE r 0.5
    // KN-2 도약 내려찍기 (84틱): 0~41 예고 → 42~47 착탄 → 45~70 약점 → 83 종료
    public static final int LEAP_HIT_TICK = 42;
    public static final int LEAP_IMPACT_TICKS = 6;
    public static final int LEAP_WEAK_FROM = 45;
    public static final int LEAP_WEAK_TO = 70;
    public static final double LEAP_HALF = 1.5;        // REGION_SQUARE half 1.5 → 3×3 = 9칸
    // KN-3 2연속 360° 회전 베기 (96틱): 0~23 예고1 → 24~33 착탄1 → 34~51 예고2 → 52~61 착탄2 → 66~89 약점 → 95 종료
    public static final int CYCLONE_HIT1_TICK = 24;
    public static final int CYCLONE_HIT2_TICK = 52;
    public static final int CYCLONE_IMPACT_TICKS = 10;
    public static final int CYCLONE_TELE2_FROM = 34;
    public static final int CYCLONE_WEAK_FROM = 66;
    public static final int CYCLONE_WEAK_TO = 89;
    // KN-4 전진 2연 횡베기 (58틱): 바닥 장판 0 — 판정은 서버 부채꼴(±70° · r5.0/5.2)
    //   약점 46~57 만 V_WEAK 로 표시된다.
    public static final int TWIN_WEAK_FROM = 46;
    public static final int TWIN_WEAK_TO = 57;
    public static final double TWIN_ARC_HALF_DEG = 70.0;
    public static final double TWIN_RANGE1 = 5.0;
    public static final double TWIN_RANGE2 = 5.2;
    public static final int TWIN_HIT1_TICK = 20;
    public static final int TWIN_HIT2_TICK = 32;

    /** duration 이 전용 모션 4종(72/84/96/58) 중 하나인가. */
    public static boolean isMotionDuration(int duration) {
        return duration == DUR_RUSH || duration == DUR_LEAP || duration == DUR_CYCLONE || duration == DUR_TWIN;
    }

    // ── 실측 판정 상수 ──
    public static final double VERT_RANGE = 5.0;
    public static final double VERT_HALF_DEG = 20.0;      // arc 40° 의 반각
    public static final int VERT_HIT_TICK = 27;
    public static final int VERT_VULN_FROM = 27;          // tick > 26
    public static final int VERT_VULN_TO = 84;            // tick < 85
    public static final double WEAK_BLOCK_HALF_DEG = 110.0; // 정면 220° 차단 → 등 뒤 140° 만 약점
    public static final int SLAM_IMPACT_TICKS = 6;

    public static final double THRICE_RANGE = 5.2;
    public static final int THRICE_HIT_TICK = 24;
    public static final int SPIN_IMPACT_TICKS = 10;

    public static final int STOMP_FIRST_TICK = 10;        // 10,12,14,16
    public static final int STOMP_STEP = 2;
    /** 한 고리가 보이는 창(틱) — t0 .. t0+2 (마지막 틱은 페이드아웃 0) → 다음 고리와 겹침 없이 이어짐. */
    public static final int STOMP_RING_TICKS = 3;
    public static final double STOMP_HALF = ExactTileGrid.STOMP_HALF;

    /** 패턴 1개 = 장판 영역 1개 (variant · 반지름/고리 · 상자 반폭 · 진행도 0..1 · 키). */
    public static final class Spec {
        public final int variant;
        public final double r, inner, w, aux;
        public final String key;
        /** 절대 기준점 오버라이드 — NaN 이면 훅이 넘긴 개체 위치를 쓴다. */
        public final double ox, oz;

        public Spec(int variant, double r, double inner, double w, double aux, String key) {
            this(variant, r, inner, w, aux, key, Double.NaN, Double.NaN);
        }

        public Spec(int variant, double r, double inner, double w, double aux, String key, double ox, double oz) {
            this.variant = variant;
            this.r = r;
            this.inner = inner;
            this.w = w;
            this.aux = aux;
            this.key = key;
            this.ox = ox;
            this.oz = oz;
        }

        public boolean hasAnchor() { return !Double.isNaN(ox) && !Double.isNaN(oz); }

        @Override public String toString() {
            return "Spec{v=" + variant + ", r=" + r + ", inner=" + inner + ", w=" + w + ", aux=" + aux + ", key=" + key + "}";
        }
    }

    private static double clamp01(double v) {
        if (Double.isNaN(v)) return 0.0;
        return Math.max(0.0, Math.min(1.0, v));
    }

    /** variant → ExactTileGrid 영역 코드. */
    public static int regionOf(int variant) {
        switch (variant) {
            case V_SLAM_TELE:
            case V_SLAM_IMPACT:
                return ExactTileGrid.REGION_CONE;
            case V_WEAK:
                return ExactTileGrid.REGION_REAR;
            case V_STOMP_RING:
                return ExactTileGrid.REGION_STOMP_RING;
            case V_SPIN_TELE:
            case V_SPIN_IMPACT:
                return ExactTileGrid.REGION_CIRCLE;
            case V_STOMP_TELE:
                return ExactTileGrid.REGION_STOMP_BAND;
            case V_RUSH_TELE:
                return ExactTileGrid.REGION_CORRIDOR;
            case V_RUSH_IMPACT:
            case V_LEAP_TELE:
            case V_LEAP_IMPACT:
                return ExactTileGrid.REGION_SQUARE;
            case V_CYCLONE_TELE:
            case V_CYCLONE_IMPACT:
                return ExactTileGrid.REGION_CIRCLE;
            default:
                return -1;
        }
    }

    /** variant → halfRad (라디안). 부채꼴 20° · 등 뒤 약점은 정면 차단 반각 110°. */
    public static double halfRadOf(int variant) {
        switch (variant) {
            case V_SLAM_TELE:
            case V_SLAM_IMPACT:
                return Math.toRadians(VERT_HALF_DEG);
            case V_WEAK:
                return Math.toRadians(WEAK_BLOCK_HALF_DEG);
            default:
                return 0.0;
        }
    }

    /**
     * (애니메이션 지속틱, 애니메이션 틱) → 지금 깔아야 할 정확한 피격 칸 장판 목록.
     *  · 횡베기(50·36틱)는 항상 빈 목록 — 바닥 장판 0.
     *  · tick 은 0부터 시작 (AnimationTick 0 = 애니메이션 시작 직후 첫 클라 틱).
     */
    public static List<Spec> evaluate(int animDuration, int animTick) {
        List<Spec> out = new ArrayList<>(2);
        if (animTick < 0) return out;

        if (animDuration == DUR_VERTICAL) {
            // ① 수직 내려찍기 — 전방 40° · r 5.0
            if (animTick < VERT_HIT_TICK) {
                out.add(new Spec(V_SLAM_TELE, VERT_RANGE, 0.0, 0.0,
                        clamp01(animTick / (double) VERT_HIT_TICK), "slam"));
            } else if (animTick < VERT_HIT_TICK + SLAM_IMPACT_TICKS) {
                out.add(new Spec(V_SLAM_IMPACT, VERT_RANGE, 0.0, 0.0,
                        clamp01((animTick - VERT_HIT_TICK) / (double) (SLAM_IMPACT_TICKS - 1)), "slam"));
            }
            // ② 약점 — vulnerable 27~84틱 · 등 뒤 140° (|rel| ≥ 110°) · r 5.0
            if (animTick >= VERT_VULN_FROM && animTick <= VERT_VULN_TO) {
                double ph = (animTick - VERT_VULN_FROM) / (double) (VERT_VULN_TO - VERT_VULN_FROM);
                out.add(new Spec(V_WEAK, VERT_RANGE, 0.0, 0.0, clamp01(ph), "weak"));
            }
            return out;
        }

        if (animDuration == DUR_STOMP) {
            // ① 예고(0~9틱) — 고리 3·4·5·6 전체 위험대
            if (animTick < STOMP_FIRST_TICK) {
                out.add(new Spec(V_STOMP_TELE, 0.0, 0.0, STOMP_HALF,
                        clamp01(animTick / (double) STOMP_FIRST_TICK), "stomp_pre"));
            }
            // ② 틱별 실제 확산 고리 d=3 → 4 → 5 → 6 (10·12·14·16틱)
            for (int i = 0; i < ExactTileGrid.STOMP_DISTANCES.length; i++) {
                int t0 = STOMP_FIRST_TICK + i * STOMP_STEP;
                if (animTick >= t0 && animTick < t0 + STOMP_RING_TICKS) {
                    double d = STOMP_FIRST_TICK / 2.0 - 2.0 + i;   // 3,4,5,6
                    out.add(new Spec(V_STOMP_RING, 0.0, d, STOMP_HALF,
                            clamp01((animTick - t0) / (double) (STOMP_RING_TICKS - 1)), "ring" + i));
                }
            }
            return out;
        }

        if (animDuration == DUR_ATTACK_THRICE) {
            // 360° 회전 베기 — r 5.2 원 (차징 0~23틱 → 발동 24틱)
            if (animTick < THRICE_HIT_TICK) {
                out.add(new Spec(V_SPIN_TELE, THRICE_RANGE, 0.0, 0.0,
                        clamp01(animTick / (double) THRICE_HIT_TICK), "spin"));
            } else if (animTick < THRICE_HIT_TICK + SPIN_IMPACT_TICKS) {
                out.add(new Spec(V_SPIN_IMPACT, THRICE_RANGE, 0.0, 0.0,
                        clamp01((animTick - THRICE_HIT_TICK) / (double) (SPIN_IMPACT_TICKS - 1)), "spin"));
            }
            return out;
        }

        // ATTACK(50) · ATTACK_TWICE(36) · HURT · DIE · ACTIVATE · DEACTIVATE → 장판 없음
        // 전용 모션 4종(72/84/96/58)은 기준점이 필요해 evaluateMotion 을 쓴다(여기서는 빈 목록).
        return out;
    }

    /**
     * 전용 모션(72/84/96/58틱) 현재 틱의 정확한 피격 칸 장판 목록.
     *  anchorX/anchorZ  = KN-1 보스 출발 칸 중심(격자 스냅) · KN-2 대상 예측 칸 중심(3×3 중심).
     *  cellX/cellZ      = KN-1 돌진 중 보스가 현재 지나는 칸 중심(1칸 착탄 섬광).
     *  · KN-4(58) 는 횡베기 원칙상 바닥 장판 0 — 약점(V_WEAK)만 표시.
     *  · KN-3(96) 원은 보스 중심 기준이므로 anchor 에 보스 현재 위치를 넣는다(보스 정지).
     */
    public static List<Spec> evaluateMotion(int animDuration, int animTick,
                                            double anchorX, double anchorZ, double cellX, double cellZ) {
        List<Spec> out = new ArrayList<>(2);
        if (animTick < 0) return out;

        if (animDuration == DUR_RUSH) {
            if (animTick <= RUSH_TELE_TO) {
                out.add(new Spec(V_RUSH_TELE, RUSH_LINE_LEN, 0.0, RUSH_LINE_W,
                        clamp01(animTick / (double) (RUSH_TELE_TO + 1)), "rush", anchorX, anchorZ));
            } else if (animTick >= RUSH_HIT_FROM && animTick <= RUSH_HIT_TO) {
                out.add(new Spec(V_RUSH_IMPACT, RUSH_CELL_HALF, 0.0, 0.0,
                        clamp01((animTick - RUSH_HIT_FROM) / (double) (RUSH_HIT_TO - RUSH_HIT_FROM)), "rushHit", cellX, cellZ));
            }
            if (animTick >= RUSH_WEAK_FROM && animTick <= RUSH_WEAK_TO) {
                out.add(new Spec(V_WEAK, VERT_RANGE, 0.0, 0.0,
                        clamp01((animTick - RUSH_WEAK_FROM) / (double) (RUSH_WEAK_TO - RUSH_WEAK_FROM)), "weak"));
            }
            return out;
        }

        if (animDuration == DUR_LEAP) {
            if (animTick < LEAP_HIT_TICK) {
                out.add(new Spec(V_LEAP_TELE, LEAP_HALF, 0.0, 0.0,
                        clamp01(animTick / (double) LEAP_HIT_TICK), "leap", anchorX, anchorZ));
            } else if (animTick < LEAP_HIT_TICK + LEAP_IMPACT_TICKS) {
                out.add(new Spec(V_LEAP_IMPACT, LEAP_HALF, 0.0, 0.0,
                        clamp01((animTick - LEAP_HIT_TICK) / (double) (LEAP_IMPACT_TICKS - 1)), "leap", anchorX, anchorZ));
            }
            if (animTick >= LEAP_WEAK_FROM && animTick <= LEAP_WEAK_TO) {
                out.add(new Spec(V_WEAK, VERT_RANGE, 0.0, 0.0,
                        clamp01((animTick - LEAP_WEAK_FROM) / (double) (LEAP_WEAK_TO - LEAP_WEAK_FROM)), "weak"));
            }
            return out;
        }

        if (animDuration == DUR_CYCLONE) {
            if (animTick < CYCLONE_HIT1_TICK) {
                out.add(new Spec(V_CYCLONE_TELE, THRICE_RANGE, 0.0, 0.0,
                        clamp01(animTick / (double) CYCLONE_HIT1_TICK), "cyclone", anchorX, anchorZ));
            } else if (animTick < CYCLONE_HIT1_TICK + CYCLONE_IMPACT_TICKS) {
                out.add(new Spec(V_CYCLONE_IMPACT, THRICE_RANGE, 0.0, 0.0,
                        clamp01((animTick - CYCLONE_HIT1_TICK) / (double) (CYCLONE_IMPACT_TICKS - 1)), "cyclone", anchorX, anchorZ));
            } else if (animTick >= CYCLONE_TELE2_FROM && animTick < CYCLONE_HIT2_TICK) {
                out.add(new Spec(V_CYCLONE_TELE, THRICE_RANGE, 0.0, 0.0,
                        clamp01((animTick - CYCLONE_TELE2_FROM) / (double) (CYCLONE_HIT2_TICK - CYCLONE_TELE2_FROM)), "cyclone", anchorX, anchorZ));
            } else if (animTick >= CYCLONE_HIT2_TICK && animTick < CYCLONE_HIT2_TICK + CYCLONE_IMPACT_TICKS) {
                out.add(new Spec(V_CYCLONE_IMPACT, THRICE_RANGE, 0.0, 0.0,
                        clamp01((animTick - CYCLONE_HIT2_TICK) / (double) (CYCLONE_IMPACT_TICKS - 1)), "cyclone", anchorX, anchorZ));
            }
            if (animTick >= CYCLONE_WEAK_FROM && animTick <= CYCLONE_WEAK_TO) {
                out.add(new Spec(V_WEAK, VERT_RANGE, 0.0, 0.0,
                        clamp01((animTick - CYCLONE_WEAK_FROM) / (double) (CYCLONE_WEAK_TO - CYCLONE_WEAK_FROM)), "weak"));
            }
            return out;
        }

        if (animDuration == DUR_TWIN) {
            // 횡베기 — 바닥 장판 0 (약점 창만 표시).
            if (animTick >= TWIN_WEAK_FROM && animTick <= TWIN_WEAK_TO) {
                out.add(new Spec(V_WEAK, VERT_RANGE, 0.0, 0.0,
                        clamp01((animTick - TWIN_WEAK_FROM) / (double) (TWIN_WEAK_TO - TWIN_WEAK_FROM)), "weak"));
            }
            return out;
        }
        return out;
    }
}
