package com.raks.mobs.motion;

import com.ilexiconn.llibrary.server.animation.Animation;

/**
 * ⚔️ 강철 기사(mowziesmobs:ferrous_wroughtnaut) 전용 모션 4종 — LLibrary Animation 상수 (2026-12-31).
 *
 *  · 원작 9종(duration 15·36·40·45·50·59·105·130)과 겹치지 않는 duration 72/84/96/58 을 쓴다.
 *    → LLibrary AnimationMessage 동기화는 getAnimations() 배열 인덱스로만 이뤄지므로,
 *      WroughtnautAnimationsMixin 이 getAnimations() 끝에 이 4개를 붙이면 패킷·클라 변경 0 으로 자동 동기화된다.
 *    → 원작 AI 골은 자기 Animation 상수와 일치할 때만 canUse → 새 모션 재생 중 원작 AI 는 자동 정지.
 *    → 클라 WroughtnautFxHook 은 duration 으로 패턴을 판별한다(WroughtnautPatterns.DUR_RUSH 등과 동일 값).
 *
 *  · KN-1 강철 돌진 베기  (RUSH)    72틱 · 보통/어려움 · 1×12 직선 12칸
 *  · KN-2 도약 내려찍기  (LEAP)    84틱 · 어려움     · 3×3 정사각 9칸
 *  · KN-3 2연속 360° 회전 (CYCLONE) 96틱 · 어려움     · r5.2 원 89칸 ×2
 *  · KN-4 전진 2연 횡베기 (TWIN)    58틱 · 보통/어려움 · 바닥 장판 0 (부채꼴 판정은 서버)
 *
 *  · 이 클래스는 common(서버·클라) — LLibrary Animation 만 참조한다(클라 전용 타입 0).
 *  · 키프레임 자체는 클라 전용 WroughtnautKeyframes 가 담당한다.
 */
public final class WroughtnautMotions {
    private WroughtnautMotions() {}

    public static final int ID_RUSH = 0;
    public static final int ID_LEAP = 1;
    public static final int ID_CYCLONE = 2;
    public static final int ID_TWIN = 3;
    public static final int COUNT = 4;

    public static final Animation RUSH = Animation.create(72);
    public static final Animation LEAP = Animation.create(84);
    public static final Animation CYCLONE = Animation.create(96);
    public static final Animation TWIN = Animation.create(58);

    public static final int[] DURATIONS = { 72, 84, 96, 58 };
    public static final String[] NAMES = { "KN-1", "KN-2", "KN-3", "KN-4" };

    private static volatile Animation[] extended;

    /** 원작 getAnimations() 배열 끝에 4종을 결정적 순서(RUSH·LEAP·CYCLONE·TWIN)로 붙인 확장 배열(캐시). */
    public static Animation[] all(Animation[] original) {
        Animation[] cached = extended;
        if (cached != null) return cached;
        synchronized (WroughtnautMotions.class) {
            if (extended != null) return extended;
            int n = original == null ? 0 : original.length;
            Animation[] out = new Animation[n + COUNT];
            for (int i = 0; i < n; i++) out[i] = original[i];
            out[n] = RUSH;
            out[n + 1] = LEAP;
            out[n + 2] = CYCLONE;
            out[n + 3] = TWIN;
            extended = out;
            return out;
        }
    }

    /** id(0..3) → Animation. 범위 밖이면 null. */
    public static Animation animation(int id) {
        switch (id) {
            case ID_RUSH: return RUSH;
            case ID_LEAP: return LEAP;
            case ID_CYCLONE: return CYCLONE;
            case ID_TWIN: return TWIN;
            default: return null;
        }
    }

    public static int duration(int id) {
        return (id >= 0 && id < COUNT) ? DURATIONS[id] : 0;
    }

    /** Animation → id(0..3). 이 전용 모션이 아니면 -1. */
    public static int idOf(Animation a) {
        if (a == null) return -1;
        if (a == RUSH) return ID_RUSH;
        if (a == LEAP) return ID_LEAP;
        if (a == CYCLONE) return ID_CYCLONE;
        if (a == TWIN) return ID_TWIN;
        return -1;
    }

    /** duration(틱) → id(0..3). 전용 모션 duration 이 아니면 -1. */
    public static int idOfDuration(int duration) {
        for (int i = 0; i < COUNT; i++) if (DURATIONS[i] == duration) return i;
        return -1;
    }

    public static boolean isMotion(Animation a) {
        return idOf(a) >= 0;
    }
}
