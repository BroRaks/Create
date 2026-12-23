package com.raks.mobs.entity;

import com.raks.mobs.ModSounds;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.ai.goal.FloatGoal;
import net.minecraft.world.entity.ai.goal.LookAtPlayerGoal;
import net.minecraft.world.entity.ai.goal.MeleeAttackGoal;
import net.minecraft.world.entity.ai.goal.RandomLookAroundGoal;
import net.minecraft.world.entity.ai.goal.target.NearestAttackableTargetGoal;
import net.minecraft.world.entity.ai.targeting.TargetingConditions;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import software.bernie.geckolib.animation.AnimatableManager;
import software.bernie.geckolib.animation.AnimationController;

/**
 * 균사체 포자 군주 — 거대 독버섯 보스.
 *  · 타겟은 오직 Player.class (NearestAttackableTargetGoal&lt;Player&gt; 하나만).
 *    소환수(red/brown sporeling)·다른 몬스터·중립 동물은 절대 공격하지 않는다.
 *  · MAX_HEALTH 16000.0 (RaksMobs 에서 RangedAttribute 상한 확장) · 전용 히트박스 3.5 × 5.8.
 *  · 넉백 완전 면역(KNOCKBACK_RESISTANCE 1.0 + knockback() no-op) — 어떤 공격으로도 밀려나지 않는다.
 */
public class SporeLord extends RakMob {
    public SporeLord(EntityType<? extends SporeLord> type, Level level) {
        super(type, level);
        this.setPersistenceRequired();
    }

    @Override
    public float maxUpStep() {
        return 2.0F;
    }

    public static AttributeSupplier.Builder createAttributes() {
        return Mob.createMobAttributes()
                .add(Attributes.MAX_HEALTH, 16000.0D)
                .add(Attributes.ATTACK_DAMAGE, 30.0D)
                .add(Attributes.ARMOR, 4.0D)
                .add(Attributes.KNOCKBACK_RESISTANCE, 1.0D)
                .add(Attributes.MOVEMENT_SPEED, 0.20D)
                .add(Attributes.FOLLOW_RANGE, 48.0D)
                .add(Attributes.ATTACK_KNOCKBACK, 2.0D)
                .add(Attributes.STEP_HEIGHT, 1.5D);
    }

    @Override
    protected void registerGoals() {
        this.goalSelector.addGoal(1, new FloatGoal(this));
        this.goalSelector.addGoal(2, new MeleeAttackGoal(this, 0.9D, true));
        this.goalSelector.addGoal(4, new LookAtPlayerGoal(this, Player.class, 32.0F));
        this.goalSelector.addGoal(5, new RandomLookAroundGoal(this));
        // ★ 보스 타겟은 Player 하나뿐 — 소환수·다른 몬스터를 절대 타겟하지 않는다.
        this.targetSelector.addGoal(1, new NearestAttackableTargetGoal<>(this, Player.class, true));
    }

    @Override
    public void registerControllers(AnimatableManager.ControllerRegistrar controllers) {
        controllers.add(new AnimationController<>(this, "main", 6, RakMob::animState)
                .triggerableAnim("attack", ATTACK)
                .receiveTriggeredAnimations());
    }

    // ── 넉백 완전 면역: 평타·화살·넉백 인챈트·스킬 등 어떤 경로로도 밀려나지 않는다 ──
    @Override
    public void knockback(double strength, double x, double z) {
        // no-op — 보스는 넉백을 받지 않는다.
    }

    // ── 방어적 보강: 어떤 경로로도 Player 외 타겟을 잡지 못하게 ──
    @Override
    public void setTarget(LivingEntity target) {
        if (target != null && !(target instanceof Player)) {
            super.setTarget(null);
            return;
        }
        super.setTarget(target);
    }

    @Override
    public boolean canAttack(LivingEntity target) {
        return target instanceof Player && super.canAttack(target);
    }

    @Override
    public boolean canAttack(LivingEntity target, TargetingConditions conditions) {
        return target instanceof Player && super.canAttack(target, conditions);
    }

    @Override
    public boolean doHurtTarget(Entity target) {
        if (!(target instanceof Player)) return false;
        boolean hit = super.doHurtTarget(target);
        if (hit) {
            playAttackSound();
            this.triggerAnim("main", "attack");
        }
        return hit;
    }

    @Override
    public boolean removeWhenFarAway(double distanceToClosestPlayer) {
        return false;
    }

    @Override
    public boolean fireImmune() {
        return true;
    }

    @Override
    protected SoundEvent getAmbientSound() {
        return ModSounds.LORD_AMBIENT.get();
    }

    @Override
    protected SoundEvent getHurtSound(DamageSource source) {
        return ModSounds.LORD_HURT.get();
    }

    @Override
    protected SoundEvent getDeathSound() {
        return ModSounds.LORD_DEATH.get();
    }

    @Override
    protected SoundEvent stepSound() {
        return ModSounds.LORD_STEP.get();
    }

    @Override
    protected SoundEvent attackSound() {
        return ModSounds.LORD_ATTACK.get();
    }

    @Override
    protected float getSoundVolume() {
        return 2.0F;
    }
}
