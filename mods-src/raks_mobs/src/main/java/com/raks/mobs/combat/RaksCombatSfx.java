package com.raks.mobs.combat;

import com.raks.mobs.ModSounds;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.sounds.SoundSource;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.entity.LivingEntity;

/**
 * RRPG 독자 전투 — 서버 KubeJS(`RpgCombatMotion_Server_v1.js`)가 부르는 사운드·경직 헬퍼.
 *
 *  · Java.loadClass('com.raks.mobs.combat.RaksCombatSfx') 로 정적 메서드 호출 (인자 double/Object).
 *  · 사운드: raks_mobs 자체 합성 OGG 3종
 *      - combat.parry     : 강렬한 금속 패링음 (저스트 패링)
 *      - combat.guard     : 둔탁한 강철 가드 타격음 (일반 가드)
 *      - combat.unsheathe : 짧은 칼날 발도음
 *      - combat.step      : 가벼운 스텝 바람 (스텝 회피)
 *      - combat.dodge     : 천 스침 + 바람 + 착지 (구르기 회피)
 *      - combat.hit       : 묵직한 적중 (서브 펀치 + 크런치 + 금속 울림)
 *      - combat.hit_crit  : 크리티컬 적중 (더 깊은 서브 + 쇳소리 클랭)
 *      - boss.slam        : 보스 대검 내려찍기 충격파 (대형 서브 + 럼블)
 *      - boss.swing       : 보스 대검 전조 휘두르기
 *  · stagger: 패링에 실패한 공격자를 뒤로 밀고(넉백) 짧게 경직(이동 둔화)시킨다.
 */
public final class RaksCombatSfx {
    private RaksCombatSfx() {}

    public static void parry(Object levelObj, double x, double y, double z) {
        play(levelObj, ModSounds.COMBAT_PARRY.get(), x, y, z, 1.0F, 1.0F);
    }

    public static void guardBlock(Object levelObj, double x, double y, double z) {
        play(levelObj, ModSounds.COMBAT_GUARD.get(), x, y, z, 1.0F, 0.95F);
    }

    /** 묵직한 적중 — 서브 펀치 + 중역 임팩트 + 흩어지는 쇳소리. */
    public static void hit(Object levelObj, double x, double y, double z) {
        play(levelObj, ModSounds.COMBAT_HIT.get(), x, y, z, 1.0F, 0.94F + (float) Math.random() * 0.1F);
    }

    /** 크리티컬 적중 — 더 깊고 강한 펀치 + 크리티컬 쇳소리. */
    public static void hitCrit(Object levelObj, double x, double y, double z) {
        play(levelObj, ModSounds.COMBAT_HIT_CRIT.get(), x, y, z, 1.0F, 0.98F + (float) Math.random() * 0.06F);
    }

    /** 보스 대검 내려찍기 충격파 — 대형 서브베이스 + 저역 럼블. */
    public static void bossSlam(Object levelObj, double x, double y, double z) {
        play(levelObj, ModSounds.BOSS_SLAM.get(), x, y, z, 1.25F, 0.9F + (float) Math.random() * 0.08F);
    }

    /** 보스 대검 전조 휘두르기. */
    public static void bossSwing(Object levelObj, double x, double y, double z) {
        play(levelObj, ModSounds.BOSS_SWING.get(), x, y, z, 1.2F, 0.92F + (float) Math.random() * 0.08F);
    }

    public static void unsheathe(Object levelObj, double x, double y, double z) {
        play(levelObj, ModSounds.COMBAT_UNSHEATHE.get(), x, y, z, 0.7F, 1.0F);
    }

    /** 회피 · 스텝 — 가벼운 바람 휙 (combat.step). */
    public static void dodgeStep(Object levelObj, double x, double y, double z) {
        play(levelObj, ModSounds.COMBAT_STEP.get(), x, y, z, 0.85F, 1.0F);
    }

    /** 회피 · 구르기 — 천 스침 + 바람 슝 (combat.dodge). */
    public static void dodge(Object levelObj, double x, double y, double z) {
        play(levelObj, ModSounds.COMBAT_DODGE.get(), x, y, z, 0.95F, 1.0F);
    }

    private static void play(Object levelObj, SoundEvent ev, double x, double y, double z, float vol, float pitch) {
        try {
            if (!(levelObj instanceof ServerLevel lv) || ev == null) return;
            lv.playSound(null, x, y, z, ev, SoundSource.PLAYERS, vol, pitch);
        } catch (Throwable ignored) {}
    }

    /** 패링당한 공격자 경직 + 밀려남. awayX/awayZ = 피격자→공격자 방향(정규화 전). */
    public static void stagger(Object attackerObj, double awayX, double awayZ, double strength, double slowTicks) {
        try {
            if (!(attackerObj instanceof LivingEntity att)) return;
            double ax = awayX, az = awayZ;
            double len = Math.sqrt(ax * ax + az * az);
            if (len < 1e-4) { ax = 0.0; az = 1.0; len = 1.0; }
            att.knockback(strength, ax / len, az / len);
            att.hasImpulse = true;
            int ticks = (int) Math.max(0.0, Math.min(60.0, slowTicks));
            if (ticks > 0) {
                att.addEffect(new MobEffectInstance(MobEffects.MOVEMENT_SLOWDOWN, ticks, 2, false, false, false));
            }
        } catch (Throwable ignored) {}
    }
}
