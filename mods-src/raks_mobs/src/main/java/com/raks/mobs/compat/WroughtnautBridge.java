package com.raks.mobs.compat;

import com.bobmowzie.mowziesmobs.server.entity.wroughtnaut.EntityWroughtnaut;
import com.ilexiconn.llibrary.server.animation.Animation;
import com.ilexiconn.llibrary.server.animation.AnimationHandler;
import com.ilexiconn.llibrary.server.animation.IAnimatedEntity;
import com.raks.mobs.motion.WroughtnautMotions;
import net.minecraft.world.entity.Entity;

/**
 * ⚔️ 강철 기사(mowziesmobs:ferrous_wroughtnaut) 전용 모션 서버 브리지 — KubeJS 서버 스크립트용 (2026-12-31).
 *
 *  · play(boss, id)    — id 0..3(KN-1..KN-4) Animation 을 LLibrary AnimationHandler 로 브로드캐스트.
 *      getAnimations() 확장(WroughtnautAnimationsMixin) 덕에 원작 동기화 경로를 그대로 탄다.
 *  · stop(boss)        — IAnimatedEntity.NO_ANIMATION 전송(원작 AI 복귀). 새 모션은 원작 AI 가 종료시켜 주지
 *      않으므로 서버 스케줄러가 반드시 지속틱 경과 후 이걸 호출해야 한다.
 *  · setVulnerable(boss, bool) — 원작 public 필드 vulnerable. true 인 동안 원작 hurt() 규칙
 *      (정면 220° 무효 · 등 뒤 140° 만 피해 · 피격 시 모션 취소)을 그대로 재사용한다.
 *  · 그 외 전부 no-op/false — Mowzie's Mobs 미설치·다른 엔티티에 절대 예외를 던지지 않는다.
 *  · 생활 월드 격리: 이 브리지는 호출자가 넘긴 개체에만 동작한다 — 스크립트가 rrpg_boss_knight 태그 개체만 호출.
 */
public final class WroughtnautBridge {
    private WroughtnautBridge() {}

    private static volatile boolean failed = false;

    /** 브리지 사용 가능 여부(원작 클래스 로드 성공 여부). */
    public static boolean available() {
        if (failed) return false;
        try {
            Class.forName("com.bobmowzie.mowziesmobs.server.entity.wroughtnaut.EntityWroughtnaut");
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    private static EntityWroughtnaut asBoss(Entity e) {
        if (e == null) return null;
        try {
            if (e instanceof EntityWroughtnaut) return (EntityWroughtnaut) e;
            return null;
        } catch (Throwable t) {
            return null;
        }
    }

    private static boolean send(EntityWroughtnaut boss, Animation anim) {
        if (boss == null || anim == null) return false;
        try {
            AnimationHandler.INSTANCE.sendAnimationMessage(boss, anim);
            return true;
        } catch (Throwable t) {
            failed = true;
            return false;
        }
    }

    /** id 0..3 → 전용 모션 재생. 실패 시 false. */
    public static boolean play(Entity boss, int id) {
        EntityWroughtnaut w = asBoss(boss);
        if (w == null) return false;
        Animation a = WroughtnautMotions.animation(id);
        if (a == null) return false;
        return send(w, a);
    }

    /** 전용 모션 종료 — NO_ANIMATION 전송(원작 AI 복귀). */
    public static boolean stop(Entity boss) {
        EntityWroughtnaut w = asBoss(boss);
        if (w == null) return false;
        return send(w, IAnimatedEntity.NO_ANIMATION);
    }

    /** 원작 vulnerable 필드 설정 — 후딜 약점 창(등 뒤 140° 만 피해). */
    public static boolean setVulnerable(Entity boss, boolean vulnerable) {
        EntityWroughtnaut w = asBoss(boss);
        if (w == null) return false;
        try {
            w.vulnerable = vulnerable;
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    public static boolean isVulnerable(Entity boss) {
        EntityWroughtnaut w = asBoss(boss);
        if (w == null) return false;
        try {
            return w.vulnerable;
        } catch (Throwable t) {
            return false;
        }
    }

    /** 현재 재생 중인 전용 모션 id(0..3) — 원작 모션·유휴면 -1. */
    public static int motionId(Entity boss) {
        EntityWroughtnaut w = asBoss(boss);
        if (w == null) return -1;
        try {
            return WroughtnautMotions.idOf(w.getAnimation());
        } catch (Throwable t) {
            return -1;
        }
    }

    /** 현재 원작 애니메이션 지속틱(유휴면 0) · 애니메이션 틱(진단·QA용). */
    public static int animDuration(Entity boss) {
        EntityWroughtnaut w = asBoss(boss);
        if (w == null) return 0;
        try {
            Animation a = w.getAnimation();
            return a == null ? 0 : a.getDuration();
        } catch (Throwable t) {
            return 0;
        }
    }

    public static int animTick(Entity boss) {
        EntityWroughtnaut w = asBoss(boss);
        if (w == null) return -1;
        try {
            return w.getAnimationTick();
        } catch (Throwable t) {
            return -1;
        }
    }
}
