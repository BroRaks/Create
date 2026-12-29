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
    public static final int VARIANT_COUNT = 7;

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

        public Spec(int variant, double r, double inner, double w, double aux, String key) {
            this.variant = variant;
            this.r = r;
            this.inner = inner;
            this.w = w;
            this.aux = aux;
            this.key = key;
        }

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
        return out;
    }
}
