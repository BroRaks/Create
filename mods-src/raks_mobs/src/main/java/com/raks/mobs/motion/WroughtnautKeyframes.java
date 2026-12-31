package com.raks.mobs.motion;

import com.bobmowzie.mowziesmobs.client.model.entity.ModelWroughtnaut;
import com.bobmowzie.mowziesmobs.client.model.tools.MMModelAnimator;
import com.bobmowzie.mowziesmobs.server.entity.wroughtnaut.EntityWroughtnaut;
import com.ilexiconn.llibrary.server.animation.Animation;

/**
 * ⚔️ 강철 기사 전용 모션 4종 키프레임 (클라 전용 · 2026-12-31).
 *
 *  · WroughtnautModelMixin 이 ModelWroughtnaut.animate(EntityWroughtnaut;FFFFF)V TAIL 에서 호출한다.
 *    원작 animate 첫 줄의 setDefaultAngles(기본 자세 + 걷기 스윙)는 이미 적용된 상태.
 *  · 원작과 같은 MMModelAnimator 문법(startKeyframe/rotate/move/setStaticKeyframe/endKeyframe/resetKeyframe)을 쓴다.
 *    키프레임 구간 [prevTick, tempTick) 에서 sin(t·π/2) 이징으로 직전 키프레임 → 현재 키프레임 보간.
 *  · 구간 합이 각 모션 duration 과 정확히 일치한다:
 *      KN-1 RUSH(72)    : 6 +13 +1 +12 +4 +24 +12 = 72
 *      KN-2 LEAP(84)    : 6 +16 +3 +13 +4 +3 +26 +13 = 84
 *      KN-3 CYCLONE(96) : 3 +15 +12 +3 +13 +12 +8 +24 +6 = 96
 *      KN-4 TWIN(58)    : 4 +10 +6 +4 +8 +5 +9 +12 = 58
 *  · 회전 단위 라디안 · move 는 모델 픽셀 오프셋. 360° 회전은 원작 ATTACK_THRICE 처럼 rootBox Y 회전.
 *  · 키프레임 수치는 전부 제안값(인게임 미실측) — 서버 스케줄러 판정 틱과 같은 구간 경계를 쓴다:
 *      WroughtnautMotions(Animation duration) ↔ RpgBossKnight_Server_v1.js MOTIONS ↔ WroughtnautPatterns.evaluateMotion.
 */
public final class WroughtnautKeyframes {
    private WroughtnautKeyframes() {}

    public static final int RUSH_WINDUP_END = 19;
    public static final int RUSH_HIT_FROM = 20;
    public static final int RUSH_HIT_TO = 31;
    public static final int RUSH_WEAK_FROM = 36;
    public static final int RUSH_WEAK_TO = 59;

    public static final int LEAP_CROUCH_END = 21;
    public static final int LEAP_AIR_FROM = 22;
    public static final int LEAP_AIR_TO = 37;
    public static final int LEAP_HIT_TICK = 42;
    public static final int LEAP_WEAK_FROM = 45;
    public static final int LEAP_WEAK_TO = 70;

    public static final int CYCLONE_COIL1_END = 17;
    public static final int CYCLONE_SPIN1_FROM = 18;
    public static final int CYCLONE_SPIN1_TO = 29;
    public static final int CYCLONE_HIT1_TICK = 24;
    public static final int CYCLONE_SPIN2_FROM = 46;
    public static final int CYCLONE_SPIN2_TO = 57;
    public static final int CYCLONE_HIT2_TICK = 52;
    public static final int CYCLONE_WEAK_FROM = 66;
    public static final int CYCLONE_WEAK_TO = 89;

    public static final int TWIN_WINDUP_END = 13;
    public static final int TWIN_HIT1_TICK = 20;
    public static final int TWIN_HIT2_TICK = 32;
    public static final int TWIN_WEAK_FROM = 46;
    public static final int TWIN_WEAK_TO = 57;

    private static volatile java.lang.reflect.Field animatorField;
    private static volatile boolean animatorTried;

    /** 원작 MowzieEntityModel.animator(protected final MMModelAnimator) 를 리플렉션으로 읽는다(캐시). */
    private static MMModelAnimator animatorOf(Object modelObj) {
        if (!animatorTried) {
            animatorTried = true;
            try {
                Class<?> c = Class.forName("com.bobmowzie.mowziesmobs.client.model.entity.MowzieEntityModel");
                java.lang.reflect.Field f = c.getDeclaredField("animator");
                f.setAccessible(true);
                animatorField = f;
            } catch (Throwable ignored) {
                animatorField = null;
            }
        }
        if (animatorField == null) return null;
        try {
            Object v = animatorField.get(modelObj);
            return (v instanceof MMModelAnimator) ? (MMModelAnimator) v : null;
        } catch (Throwable ignored) {
            return null;
        }
    }

    /** 믹신 진입점 — entity.getAnimation() 이 전용 모션일 때만 원작 animator 에 키프레임을 채운다. */
    public static void apply(Object modelObj, EntityWroughtnaut e, Animation a, float delta) {
        if (!(modelObj instanceof ModelWroughtnaut)) return;
        ModelWroughtnaut<?> m = (ModelWroughtnaut<?>) modelObj;
        if (e == null || a == null) return;
        int id = WroughtnautMotions.idOf(a);
        if (id < 0) return;
        MMModelAnimator anim = animatorOf(modelObj);
        if (anim == null) return;
        if (!anim.setAnimation(a)) return;
        switch (id) {
            case WroughtnautMotions.ID_RUSH: rush(m, anim); break;
            case WroughtnautMotions.ID_LEAP: leap(m, anim); break;
            case WroughtnautMotions.ID_CYCLONE: cyclone(m, anim); break;
            case WroughtnautMotions.ID_TWIN: twin(m, anim); break;
            default: break;
        }
    }

    // ── KN-1 강철 돌진 베기 (72틱) ──────────────────────────────────────
    //   [0,6) 준비 · [6,19) 웅크림+도끼 오른어깨 뒤 · [19,20) 정지 · [20,32) 1블록/틱×12 전진 베기
    //   [32,36) 스키드 정지 · [36,60) 약점(도끼 낮게 걸림·상체 숙임) · [60,72) 복귀
    private static void rush(ModelWroughtnaut<?> m, MMModelAnimator an) {
        an.setStaticKeyframe(6);
        // 웅크림 — 뒤로 당기고 도끼를 오른어깨 뒤로
        an.startKeyframe(13);
        an.rotate(m.stomachJoint, 0.25f, -0.9f, 0.0f);
        an.rotate(m.waist, 0.10f, -0.45f, 0.12f);
        an.move(m.waist, 0.0f, 2.0f, 3.0f);
        an.rotate(m.head, 0.0f, 0.7f, 0.0f);
        an.rotate(m.neck, 0.15f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.5f, 0.0f);
        an.rotate(m.upperArmRightJoint, -0.9f, -0.7f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.45f, 0.8f, 0.0f);
        an.rotate(m.handRight, -0.6f, 0.2f, 0.1f);
        an.rotate(m.axeHandle, 0.0f, 0.5f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, -0.5f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.2f, -0.4f, 0.0f);
        an.move(m.upperArmLeft, 4.0f, 2.0f, 4.0f);
        an.rotate(m.lowerArmLeftJoint, -0.4f, -0.3f, -0.6f);
        an.rotate(m.handLeft, 1.6f, -0.3f, 0.4f);
        an.rotate(m.handLeftJoint, 0.0f, -0.4f, -0.4f);
        an.rotate(m.thighRightJoint, -0.7f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.3f);
        an.rotate(m.calfRightJoint, 0.3f, 0.0f, 0.0f);
        an.rotate(m.footRightJoint, -0.15f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, -0.45f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.35f, -0.3f);
        an.rotate(m.calfLeftJoint, 0.25f, 0.0f, 0.0f);
        an.endKeyframe();
        an.setStaticKeyframe(1);
        // 돌진 베기 — 몸을 앞으로(waist −7) 도끼를 옆-뒤에서 전방으로 끌어 그으며
        an.startKeyframe(12);
        an.rotate(m.rootBox, 0.0f, 0.0f, 0.0f);
        an.rotate(m.stomachJoint, 0.35f, 1.45f, 0.0f);
        an.rotate(m.waist, 0.12f, 0.5f, -0.08f);
        an.move(m.waist, 2.0f, 2.0f, -7.0f);
        an.rotate(m.head, 0.0f, -0.8f, 0.0f);
        an.move(m.waistBendController, 7.0f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.6f, 0.0f);
        an.rotate(m.upperArmRightJoint, -1.0f, -0.5f, 0.0f);
        an.rotate(m.lowerArmRightJoint, -0.1f, -0.7f, 0.0f);
        an.rotate(m.handRight, -0.6f, 0.6f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 1.2f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, 0.9f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.5f, 0.6f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, -0.4f, -0.6f, 0.0f);
        an.rotate(m.handLeft, -0.7f, -0.4f, -0.8f);
        an.rotate(m.handLeftJoint, -0.4f, -0.1f, 0.2f);
        an.rotate(m.thighRightJoint, -0.55f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.0f);
        an.rotate(m.calfRightJoint, 0.25f, 0.0f, 0.0f);
        an.rotate(m.footRightJoint, 0.35f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, 0.35f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.2f, 0.35f);
        an.rotate(m.calfLeftJoint, -0.15f, 0.0f, 0.0f);
        an.endKeyframe();
        an.setStaticKeyframe(4);
        // 약점 — 도끼가 낮게 걸림 · 상체 숙임
        an.startKeyframe(0);
        an.rotate(m.stomachJoint, 0.40f, 0.55f, 0.0f);
        an.rotate(m.waist, 0.15f, 0.15f, 0.0f);
        an.move(m.waist, 1.0f, 4.0f, -4.0f);
        an.rotate(m.neck, 0.50f, 0.0f, 0.0f);
        an.rotate(m.head, 0.25f, -0.35f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.2f, 0.0f);
        an.rotate(m.upperArmRightJoint, 0.35f, 0.15f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.55f, 0.25f, 0.0f);
        an.rotate(m.handRight, 0.45f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 0.2f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, 0.15f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.25f, 0.0f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, 0.2f, -0.25f, 0.0f);
        an.rotate(m.handLeft, 0.2f, 0.3f, -0.2f);
        an.rotate(m.thighRightJoint, -0.30f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.15f);
        an.rotate(m.calfRightJoint, 0.15f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.25f, -0.15f);
        an.rotate(m.calfLeftJoint, 0.12f, 0.0f, 0.0f);
        an.setStaticKeyframe(24);
        an.resetKeyframe(12);
    }

    // ── KN-2 도약 내려찍기 (84틱) ──────────────────────────────────────
    //   [0,6) 준비 · [6,22) 깊은 웅크림+도끼 머리 위(16) · [22,25) 도약 자세(3) · [25,38) 체공(13)
    //   [38,42) 수직 낙하 내려찍기(4) · [42,45) 착탄 자세(3) · [45,71) 약점(26) · [71,84) 복귀(13)
    private static void leap(ModelWroughtnaut<?> m, MMModelAnimator an) {
        an.setStaticKeyframe(6);
        // 깊은 웅크림 — 기존 STOMP 예비 키프레임 응용 + 도끼를 양손 머리 위로
        an.startKeyframe(16);
        an.rotate(m.waist, 0.0f, 0.0f, 0.0f);
        an.move(m.waist, 0.0f, -4.5f, 0.0f);
        an.rotate(m.stomachJoint, 0.35f, 0.0f, 0.0f);
        an.rotate(m.neck, -0.25f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, 0.35f, 0.0f);
        an.rotate(m.upperArmRightJoint, -1.35f, 0.15f, 0.0f);
        an.rotate(m.lowerArmRightJoint, -0.55f, 0.35f, 0.0f);
        an.rotate(m.handRight, -0.55f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 0.85f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, -0.35f, 0.0f);
        an.rotate(m.upperArmLeftJoint, -1.25f, -0.15f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, -0.5f, -0.35f, 0.0f);
        an.rotate(m.handLeft, -0.45f, 0.0f, 0.0f);
        an.rotate(m.handLeftJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint, -0.40f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.25f);
        an.rotate(m.calfRightJoint, -0.55f, 0.0f, 0.0f);
        an.rotate(m.footRightJoint, 0.35f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, -0.40f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.2f, -0.25f);
        an.rotate(m.calfLeftJoint, -0.55f, 0.0f, 0.0f);
        an.rotate(m.footLeftJoint, 0.35f, 0.0f, 0.0f);
        an.endKeyframe();
        // 도약 — 무릎 접고 도끼 머리 위
        an.startKeyframe(3);
        an.move(m.waist, 0.0f, -1.0f, 0.0f);
        an.rotate(m.stomachJoint, -0.15f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, 0.45f, 0.0f);
        an.rotate(m.upperArmRightJoint, -1.75f, 0.10f, 0.0f);
        an.rotate(m.lowerArmRightJoint, -0.75f, 0.30f, 0.0f);
        an.rotate(m.handRight, -0.65f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 1.0f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, -0.45f, 0.0f);
        an.rotate(m.upperArmLeftJoint, -1.65f, -0.10f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, -0.70f, -0.30f, 0.0f);
        an.rotate(m.handLeft, -0.55f, 0.0f, 0.0f);
        an.rotate(m.handLeftJoint, -0.30f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint, -0.95f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.35f);
        an.rotate(m.calfRightJoint, -0.85f, 0.0f, 0.0f);
        an.rotate(m.footRightJoint, 0.45f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, -0.95f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.2f, -0.35f);
        an.rotate(m.calfLeftJoint, -0.85f, 0.0f, 0.0f);
        an.rotate(m.footLeftJoint, 0.45f, 0.0f, 0.0f);
        an.endKeyframe();
        an.setStaticKeyframe(13);
        // 수직 낙하 내려찍기 — 도끼를 앞아래로 내리찍는 자세
        an.startKeyframe(4);
        an.move(m.waist, 0.0f, -1.5f, -5.0f);
        an.rotate(m.stomachJoint, 0.55f, 0.0f, 0.0f);
        an.rotate(m.neck, 0.35f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.45f, 0.0f);
        an.rotate(m.upperArmRightJoint, 0.35f, 0.25f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.55f, 0.30f, 0.0f);
        an.rotate(m.handRight, 0.35f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 0.35f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, 0.45f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.35f, -0.25f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, 0.55f, -0.30f, 0.0f);
        an.rotate(m.handLeft, 0.35f, 0.0f, 0.0f);
        an.rotate(m.handLeftJoint, 0.20f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.15f);
        an.rotate(m.calfRightJoint, 0.10f, 0.0f, 0.0f);
        an.rotate(m.footRightJoint, 0.10f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.2f, -0.15f);
        an.rotate(m.calfLeftJoint, 0.10f, 0.0f, 0.0f);
        an.rotate(m.footLeftJoint, 0.10f, 0.0f, 0.0f);
        an.endKeyframe();
        // 착탄 — 도끼 박힘 (rootBox 지면)
        an.startKeyframe(0);
        an.rotate(m.rootBox, 0.0f, 0.0f, 0.0f);
        an.move(m.waist, 0.0f, 1.0f, -5.0f);
        an.rotate(m.stomachJoint, 0.60f, 0.0f, 0.0f);
        an.rotate(m.neck, 0.60f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.55f, 0.0f);
        an.rotate(m.upperArmRightJoint, 0.55f, 0.25f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.65f, 0.30f, 0.0f);
        an.rotate(m.handRight, 0.45f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 0.20f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, 0.55f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.55f, -0.25f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, 0.65f, -0.30f, 0.0f);
        an.rotate(m.handLeft, 0.45f, 0.0f, 0.0f);
        an.rotate(m.handLeftJoint, 0.25f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint, -0.30f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.15f);
        an.rotate(m.calfRightJoint, 0.20f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, -0.30f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.2f, -0.15f);
        an.rotate(m.calfLeftJoint, 0.20f, 0.0f, 0.0f);
        an.setStaticKeyframe(3);
        // 약점 — 도끼 박힌 채 상체 숙임
        an.startKeyframe(0);
        an.move(m.waist, 0.0f, 1.5f, -5.0f);
        an.rotate(m.stomachJoint, 0.50f, 0.0f, 0.0f);
        an.rotate(m.neck, 0.60f, 0.0f, 0.0f);
        an.rotate(m.head, 0.25f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.35f, 0.0f);
        an.rotate(m.upperArmRightJoint, 0.45f, 0.20f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.60f, 0.25f, 0.0f);
        an.rotate(m.handRight, 0.40f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 0.20f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, 0.35f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.45f, -0.20f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, 0.60f, -0.25f, 0.0f);
        an.rotate(m.handLeft, 0.40f, 0.0f, 0.0f);
        an.rotate(m.handLeftJoint, 0.25f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.15f);
        an.rotate(m.calfRightJoint, 0.18f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.2f, -0.15f);
        an.rotate(m.calfLeftJoint, 0.18f, 0.0f, 0.0f);
        an.setStaticKeyframe(26);
        an.resetKeyframe(13);
    }

    // ── KN-3 2연속 360° 회전 베기 (96틱) ────────────────────────────────
    //   [0,3) 준비 · [3,18) 왼쪽 코일1(15) · [18,30) 회전1 rootBox +2π (12) · [30,33) 정지(3)
    //   [33,46) 반대 코일2(13) · [46,58) 회전2 rootBox → 0 (역회전 −2π · 12) · [58,66) 경직(8)
    //   [66,90) 약점(24) · [90,96) 복귀(6)
    private static void cyclone(ModelWroughtnaut<?> m, MMModelAnimator an) {
        an.setStaticKeyframe(3);
        // 코일 1 — 왼쪽으로 감고 도끼를 왼쪽 뒤로
        an.startKeyframe(15);
        an.rotate(m.rootBox, 0.0f, 0.0f, 0.0f);
        an.rotate(m.stomachJoint, 0.2f, 0.5f, 0.0f);
        an.rotate(m.waist, 0.0f, 0.5f, 0.15f);
        an.move(m.waist, -2.0f, 2.0f, 1.5f);
        an.rotate(m.head, 0.0f, -0.8f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, 0.1f, 0.0f);
        an.rotate(m.upperArmRightJoint, -0.5f, 0.2f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.2f, 0.3f, 0.0f);
        an.rotate(m.handRight, -0.5f, 0.3f, 0.1f);
        an.rotate(m.axeHandle, 0.0f, 0.5f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, 0.0f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.2f, 0.0f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, 0.1f, -0.3f, 0.0f);
        an.rotate(m.handLeft, 0.0f, 0.5f, -0.3f);
        an.rotate(m.thighRightJoint, -0.5f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.3f);
        an.rotate(m.calfRightJoint, 0.2f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, -0.3f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.4f, -0.2f);
        an.rotate(m.calfLeftJoint, 0.15f, 0.0f, 0.0f);
        an.endKeyframe();
        // 회전 1 — rootBox +2π (시계 방향 1바퀴)
        an.startKeyframe(12);
        an.rotate(m.rootBox, 0.0f, (float) Math.PI * 2.0f, 0.0f);
        an.rotate(m.stomachJoint, 0.3f, -1.3f, 0.0f);
        an.rotate(m.waist, 0.0f, 0.5f, 0.0f);
        an.move(m.waist, 2.0f, 2.0f, -7.0f);
        an.rotate(m.head, 0.0f, 0.8f, 0.0f);
        an.move(m.waistBendController, 7.0f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.6f, 0.0f);
        an.rotate(m.upperArmRightJoint, -1.0f, -0.5f, 0.0f);
        an.rotate(m.lowerArmRightJoint, -0.1f, -0.7f, 0.0f);
        an.rotate(m.handRight, -0.6f, 0.6f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 1.2f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, 0.9f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.5f, 0.6f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, -0.4f, -0.6f, 0.0f);
        an.rotate(m.handLeft, -0.7f, -0.4f, -0.8f);
        an.rotate(m.handLeftJoint, -0.4f, -0.1f, 0.2f);
        an.rotate(m.thighRightJoint, -0.4f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.0f);
        an.rotate(m.calfRightJoint, -0.1f, 0.0f, 0.0f);
        an.rotate(m.footRightJoint, 0.5f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, 0.0f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.3f, 0.5f);
        an.rotate(m.calfLeftJoint, -0.1f, 0.0f, 0.0f);
        an.endKeyframe();
        an.setStaticKeyframe(3);
        // 코일 2 — 반대쪽으로 재조준하며 감기
        an.startKeyframe(13);
        an.rotate(m.rootBox, 0.0f, (float) Math.PI * 2.0f, 0.0f);
        an.rotate(m.stomachJoint, 0.3f, -0.5f, 0.0f);
        an.rotate(m.waist, 0.0f, -0.5f, -0.12f);
        an.move(m.waist, 2.0f, 2.0f, -1.0f);
        an.rotate(m.head, 0.0f, 0.8f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.6f, 0.0f);
        an.rotate(m.upperArmRightJoint, -0.8f, -0.9f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.4f, 0.9f, 0.0f);
        an.rotate(m.handRight, -0.8f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 1.2f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, -0.7f, 0.0f);
        an.move(m.shoulderLeft, 1.0f, 0.0f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.2f, -0.5f, 0.0f);
        an.move(m.upperArmLeft, 5.0f, 2.0f, 5.0f);
        an.rotate(m.lowerArmLeftJoint, -0.5f, -0.3f, -0.7f);
        an.move(m.lowerArmLeft, 0.0f, 2.0f, 0.0f);
        an.rotate(m.handLeft, 2.0f, -0.3f, 0.5f);
        an.rotate(m.handLeftJoint, 0.0f, -0.5f, -0.5f);
        an.rotate(m.thighLeftJoint, -0.5f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.2f, 0.0f);
        an.rotate(m.calfLeftJoint, 0.2f, 0.0f, 0.0f);
        an.rotate(m.footLeftJoint, 0.3f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.3f, -0.3f);
        an.rotate(m.calfRightJoint, 0.15f, 0.0f, 0.0f);
        an.endKeyframe();
        // 회전 2 — rootBox 를 +2π → 0 으로 되돌리며 반대 방향 1바퀴
        an.startKeyframe(12);
        an.rotate(m.rootBox, 0.0f, 0.0f, 0.0f);
        an.rotate(m.stomachJoint, 0.3f, 1.35f, 0.0f);
        an.rotate(m.waist, 0.0f, -0.5f, 0.0f);
        an.move(m.waist, -2.0f, 2.0f, -7.0f);
        an.rotate(m.head, 0.0f, -0.8f, 0.0f);
        an.move(m.waistBendController, 7.0f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, 0.5f, 0.0f);
        an.rotate(m.upperArmRightJoint, -0.5f, 0.4f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.3f, 0.5f, 0.0f);
        an.rotate(m.handRight, -0.5f, 0.3f, 0.1f);
        an.rotate(m.axeHandle, 0.0f, 0.7f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, 0.3f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.2f, 0.2f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, 0.1f, -0.3f, 0.0f);
        an.rotate(m.handLeft, 0.0f, 0.5f, -0.3f);
        an.rotate(m.thighRightJoint, -0.4f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.0f);
        an.rotate(m.calfRightJoint, -0.1f, 0.0f, 0.0f);
        an.rotate(m.footRightJoint, 0.4f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, 0.0f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, 0.2f, -0.4f);
        an.rotate(m.calfLeftJoint, -0.1f, 0.0f, 0.0f);
        an.endKeyframe();
        // 경직 — 중심 휘청
        an.startKeyframe(8);
        an.rotate(m.rootBox, 0.0f, 0.0f, 0.0f);
        an.rotate(m.stomachJoint, 0.15f, 0.0f, 0.0f);
        an.rotate(m.waist, 0.10f, 0.0f, 0.15f);
        an.move(m.waist, 0.0f, 2.0f, -1.5f);
        an.rotate(m.head, 0.0f, 0.0f, 0.15f);
        an.rotate(m.neck, 0.2f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, 0.0f, 0.0f);
        an.rotate(m.upperArmRightJoint, 0.2f, 0.0f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.3f, 0.0f, 0.0f);
        an.rotate(m.handRight, 0.2f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 0.3f, 0.0f);
        an.rotate(m.thighRightJoint, -0.2f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.1f);
        an.rotate(m.calfRightJoint, 0.1f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, -0.2f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.2f, -0.1f);
        an.rotate(m.calfLeftJoint, 0.1f, 0.0f, 0.0f);
        an.endKeyframe();
        // 약점 — 상체 숙임 · 오른팔 축 처짐
        an.startKeyframe(0);
        an.rotate(m.stomachJoint, 0.45f, 0.0f, 0.0f);
        an.rotate(m.waist, 0.12f, 0.0f, 0.0f);
        an.move(m.waist, 0.0f, 4.0f, -2.0f);
        an.rotate(m.neck, 0.50f, 0.0f, 0.0f);
        an.rotate(m.head, 0.25f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.15f, 0.0f);
        an.rotate(m.upperArmRightJoint, 0.40f, 0.10f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.55f, 0.15f, 0.0f);
        an.rotate(m.handRight, 0.45f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 0.15f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, 0.10f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.25f, 0.0f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, -0.2f, -0.2f, 0.0f);
        an.rotate(m.handLeft, 0.2f, 0.3f, -0.2f);
        an.rotate(m.thighRightJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.12f);
        an.rotate(m.calfRightJoint, 0.12f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.2f, -0.12f);
        an.rotate(m.calfLeftJoint, 0.12f, 0.0f, 0.0f);
        an.setStaticKeyframe(24);
        an.resetKeyframe(6);
    }

    // ── KN-4 전진 2연 횡베기 (58틱 · 바닥 장판 0) ───────────────────────
    //   [0,4) 준비 · [4,14) 한 발 뒤로+도끼 오른어깨 뒤(10) · [14,20) 1타 오른→왼(6 · 판정 20)
    //   [20,24) 팔로우스루(4) · [24,32) 2타 왼→오 역베기(8 · 판정 32) · [32,37) 정지(5)
    //   [37,46) 경직·도끼 끌림(9) · [46,58) 약점(12)
    private static void twin(ModelWroughtnaut<?> m, MMModelAnimator an) {
        an.setStaticKeyframe(4);
        // 예비 — 한 발 뒤로 · 도끼 오른어깨 뒤로
        an.startKeyframe(10);
        an.rotate(m.stomachJoint, 0.2f, -0.5f, 0.0f);
        an.rotate(m.waist, 0.0f, -0.5f, 0.2f);
        an.move(m.waist, 3.0f, 1.0f, 1.0f);
        an.rotate(m.head, 0.0f, 0.8f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.6f, 0.0f);
        an.rotate(m.upperArmRightJoint, -0.8f, -0.9f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.4f, 0.9f, 0.0f);
        an.rotate(m.handRight, -0.8f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 1.2f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, -0.7f, 0.0f);
        an.move(m.shoulderLeft, 1.0f, 0.0f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.2f, -0.5f, 0.0f);
        an.move(m.upperArmLeft, 5.0f, 2.0f, 5.0f);
        an.rotate(m.lowerArmLeftJoint, -0.5f, -0.3f, -0.7f);
        an.move(m.lowerArmLeft, 0.0f, 3.0f, 0.0f);
        an.rotate(m.handLeft, 2.0f, -0.3f, 0.5f);
        an.rotate(m.handLeftJoint, 0.0f, -0.5f, -0.5f);
        an.rotate(m.thighLeftJoint, -0.7f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.2f, -0.5f);
        an.rotate(m.calfLeftJoint, 0.3f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint, -0.2f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.5f, 0.05f);
        an.rotate(m.calfRightJoint, 0.1f, 0.0f, 0.0f);
        an.rotate(m.footRightJoint, -0.1f, 0.0f, 0.0f);
        an.endKeyframe();
        // 1타 — 오른→왼 수평 베기 (stomach y +1.3)
        an.startKeyframe(6);
        an.rotate(m.stomachJoint, 0.3f, 1.3f, 0.0f);
        an.rotate(m.waist, 0.0f, -0.5f, 0.0f);
        an.move(m.waist, -2.0f, 2.0f, -7.0f);
        an.rotate(m.head, 0.0f, -0.8f, 0.0f);
        an.move(m.waistBendController, 7.0f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, 0.1f, 0.0f);
        an.rotate(m.upperArmRightJoint, -0.5f, 0.2f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.2f, 0.3f, 0.0f);
        an.rotate(m.handRight, -0.5f, 0.3f, 0.1f);
        an.rotate(m.axeHandle, 0.0f, 0.5f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, 0.0f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.2f, 0.0f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, 0.1f, -0.3f, 0.0f);
        an.rotate(m.handLeft, 0.0f, 0.5f, -0.3f);
        an.rotate(m.thighLeftJoint, -0.4f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.2f, 0.0f);
        an.rotate(m.calfLeftJoint, -0.1f, 0.0f, 0.0f);
        an.rotate(m.footLeftJoint, 0.5f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint, 0.0f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.3f, -0.5f);
        an.rotate(m.calfRightJoint, -0.1f, 0.0f, 0.0f);
        an.endKeyframe();
        an.setStaticKeyframe(4);
        // 2타 — 왼→오 역베기 (stomach y −1.4)
        an.startKeyframe(8);
        an.rotate(m.stomachJoint, 0.3f, -1.4f, 0.0f);
        an.rotate(m.waist, 0.0f, 0.45f, -0.15f);
        an.move(m.waist, 2.0f, 2.0f, -7.5f);
        an.rotate(m.head, 0.0f, 0.8f, 0.0f);
        an.move(m.waistBendController, 7.0f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.6f, 0.0f);
        an.rotate(m.upperArmRightJoint, -0.8f, -0.9f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.4f, 0.9f, 0.0f);
        an.rotate(m.handRight, -0.8f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 1.2f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, -0.7f, 0.0f);
        an.move(m.shoulderLeft, 1.0f, 0.0f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.2f, -0.5f, 0.0f);
        an.move(m.upperArmLeft, 5.0f, 2.0f, 5.0f);
        an.rotate(m.lowerArmLeftJoint, -0.5f, -0.3f, -0.7f);
        an.move(m.lowerArmLeft, 0.0f, 2.0f, 0.0f);
        an.rotate(m.handLeft, 2.0f, -0.3f, 0.5f);
        an.rotate(m.handLeftJoint, 0.0f, -0.5f, -0.5f);
        an.rotate(m.thighLeftJoint, -0.45f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, 0.2f, -0.3f);
        an.rotate(m.calfLeftJoint, 0.2f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint, -0.15f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.25f);
        an.rotate(m.calfRightJoint, 0.15f, 0.0f, 0.0f);
        an.rotate(m.footRightJoint, 0.2f, 0.0f, 0.0f);
        an.endKeyframe();
        an.setStaticKeyframe(5);
        // 경직 — 상체 숙임 · 도끼 끌림
        an.startKeyframe(9);
        an.rotate(m.stomachJoint, 0.40f, -0.35f, 0.0f);
        an.rotate(m.waist, 0.12f, 0.15f, 0.0f);
        an.move(m.waist, 1.0f, 3.5f, -3.5f);
        an.rotate(m.neck, 0.40f, 0.0f, 0.0f);
        an.rotate(m.head, 0.2f, 0.25f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.2f, 0.0f);
        an.rotate(m.upperArmRightJoint, 0.30f, 0.15f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.50f, 0.25f, 0.0f);
        an.rotate(m.handRight, 0.40f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 0.3f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, 0.15f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.25f, 0.0f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, 0.2f, -0.25f, 0.0f);
        an.rotate(m.handLeft, 0.2f, 0.3f, -0.2f);
        an.rotate(m.thighRightJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.15f);
        an.rotate(m.calfRightJoint, 0.15f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.25f, -0.15f);
        an.rotate(m.calfLeftJoint, 0.12f, 0.0f, 0.0f);
        an.endKeyframe();
        // 약점 — 12틱 (46..57)
        an.startKeyframe(0);
        an.rotate(m.stomachJoint, 0.45f, 0.0f, 0.0f);
        an.rotate(m.waist, 0.15f, 0.0f, 0.0f);
        an.move(m.waist, 1.0f, 4.0f, -4.0f);
        an.rotate(m.neck, 0.50f, 0.0f, 0.0f);
        an.rotate(m.head, 0.25f, 0.0f, 0.0f);
        an.rotate(m.shoulderRight, 0.0f, -0.15f, 0.0f);
        an.rotate(m.upperArmRightJoint, 0.40f, 0.10f, 0.0f);
        an.rotate(m.lowerArmRightJoint, 0.55f, 0.15f, 0.0f);
        an.rotate(m.handRight, 0.45f, 0.0f, 0.0f);
        an.rotate(m.axeHandle, 0.0f, 0.15f, 0.0f);
        an.rotate(m.shoulderLeft, 0.0f, 0.10f, 0.0f);
        an.rotate(m.upperArmLeftJoint, 0.25f, 0.0f, 0.0f);
        an.rotate(m.lowerArmLeftJoint, 0.2f, -0.2f, 0.0f);
        an.rotate(m.handLeft, 0.2f, 0.3f, -0.2f);
        an.rotate(m.thighRightJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighRightJoint2, 0.0f, 0.2f, 0.12f);
        an.rotate(m.calfRightJoint, 0.12f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint, -0.25f, 0.0f, 0.0f);
        an.rotate(m.thighLeftJoint2, 0.0f, -0.2f, -0.12f);
        an.rotate(m.calfLeftJoint, 0.12f, 0.0f, 0.0f);
        an.setStaticKeyframe(12);
    }
}
