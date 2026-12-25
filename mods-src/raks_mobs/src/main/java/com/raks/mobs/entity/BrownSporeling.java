package com.raks.mobs.entity;

import net.minecraft.sounds.SoundEvent;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.ai.goal.FloatGoal;
import net.minecraft.world.entity.ai.goal.LookAtPlayerGoal;
import net.minecraft.world.entity.ai.goal.MeleeAttackGoal;
import net.minecraft.world.entity.ai.goal.RandomLookAroundGoal;
import net.minecraft.world.entity.ai.goal.WaterAvoidingRandomStrollGoal;
import net.minecraft.world.entity.ai.goal.target.HurtByTargetGoal;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import software.bernie.geckolib.animation.AnimatableManager;
import software.bernie.geckolib.animation.AnimationController;

/** 갈색 포자쟁이 — 소형 포자 근접 몹. 중립(먼저 공격하지 않고, 맞으면 때린 상대만 반격). */
public class BrownSporeling extends RakMob {
    public BrownSporeling(EntityType<? extends BrownSporeling> type, Level level) {
        super(type, level);
    }

    public static AttributeSupplier.Builder createAttributes() {
        return Mob.createMobAttributes()
                .add(Attributes.MAX_HEALTH, 24.0D)
                .add(Attributes.ATTACK_DAMAGE, 3.0D)
                .add(Attributes.ARMOR, 0.0D)
                .add(Attributes.MOVEMENT_SPEED, 0.28D)
                .add(Attributes.FOLLOW_RANGE, 24.0D);
    }

    @Override
    protected void registerGoals() {
        this.goalSelector.addGoal(1, new FloatGoal(this));
        // 2026-12-25 — 사거리 진입 → 팔 휘두르기 모션(attack 트리거) → 임팩트 프레임에 판정
        this.goalSelector.addGoal(2, new SporelingAttackGoal(this, 1.05D, 1.6D));
        this.goalSelector.addGoal(4, new WaterAvoidingRandomStrollGoal(this, 1.0D));
        this.goalSelector.addGoal(5, new LookAtPlayerGoal(this, Player.class, 8.0F));
        this.goalSelector.addGoal(6, new RandomLookAroundGoal(this));
        // 중립 — 먼저 공격하지 않는다. 나를 때린 상대에게만 반격.
        this.targetSelector.addGoal(1, new HurtByTargetGoal(this));
    }

    @Override
    public void registerControllers(AnimatableManager.ControllerRegistrar controllers) {
        controllers.add(new AnimationController<>(this, "main", 4, RakMob::animState)
                .triggerableAnim("attack", ATTACK)
                .receiveTriggeredAnimations());
    }

    @Override
    public boolean doHurtTarget(Entity target) {
        // 모션·사운드는 SporelingAttackGoal 이 휘두르기 시작 시점에 낸다. 여기서는 임팩트 데미지만.
        return super.doHurtTarget(target);
    }

    // ── 2026-12-25 형락님 — 이상한 커스텀 소리 전부 정리(깔끔한 바닐라 효과음) ──
    //   · 대기음: 조용하게(null)
    //   · 피격: 말랑한 스퀴시(SLIME_HURT_SMALL) · 사망: 작은 슬라임 사망음(SLIME_DEATH_SMALL)
    //   · 공격: 맨손 툭(PLAYER_ATTACK_WEAK) — 전조 무음, 타격 순간에만 재생(SporelingAttackGoal)
    @Override
    protected SoundEvent getAmbientSound() {
        return null;
    }

    @Override
    protected SoundEvent getHurtSound(DamageSource source) {
        return SoundEvents.SLIME_HURT_SMALL;
    }

    @Override
    protected SoundEvent getDeathSound() {
        return SoundEvents.SLIME_DEATH_SMALL;
    }

    @Override
    protected SoundEvent stepSound() {
        return SoundEvents.SHROOMLIGHT_STEP;
    }

    @Override
    protected SoundEvent attackSound() {
        return SoundEvents.PLAYER_ATTACK_WEAK;
    }

    /** 사망 포프(흰 연기) 파티클 제거 — 바닐라 id 3 이벤트를 무시한다. */
    @Override
    public void handleEntityEvent(byte id) {
        if (id == 3) return;
        super.handleEntityEvent(id);
    }
}
