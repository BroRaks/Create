package com.raks.mobs.entity;

import net.minecraft.sounds.SoundEvent;
import net.minecraft.sounds.SoundEvents;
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
import net.minecraft.world.entity.ai.goal.WaterAvoidingRandomStrollGoal;
import net.minecraft.world.entity.ai.goal.target.NearestAttackableTargetGoal;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import software.bernie.geckolib.animation.AnimatableManager;
import software.bernie.geckolib.animation.AnimationController;

/** 붉은 포자쟁이 — 중형 버섯 몹. 플레이어 선공 (2026-12-25 형락님: 버섯 2종 독 부여 제거). */
public class RedSporeling extends RakMob {
    public RedSporeling(EntityType<? extends RedSporeling> type, Level level) {
        super(type, level);
    }

    public static AttributeSupplier.Builder createAttributes() {
        return Mob.createMobAttributes()
                .add(Attributes.MAX_HEALTH, 28.0D)
                .add(Attributes.ATTACK_DAMAGE, 4.0D)
                .add(Attributes.ARMOR, 0.0D)
                .add(Attributes.MOVEMENT_SPEED, 0.26D)
                .add(Attributes.FOLLOW_RANGE, 32.0D);
    }

    @Override
    protected void registerGoals() {
        this.goalSelector.addGoal(1, new FloatGoal(this));
        // 2026-12-25 — 사거리 진입 → 검 휘두르기 모션(attack 트리거) → 임팩트 프레임에 판정
        this.goalSelector.addGoal(2, new SporelingAttackGoal(this, 1.05D, 1.9D));
        this.goalSelector.addGoal(4, new WaterAvoidingRandomStrollGoal(this, 1.0D));
        this.goalSelector.addGoal(5, new LookAtPlayerGoal(this, Player.class, 8.0F));
        this.goalSelector.addGoal(6, new RandomLookAroundGoal(this));
        this.targetSelector.addGoal(1, new NearestAttackableTargetGoal<>(this, Player.class, true));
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
        // 2026-12-25 형락님: "그리고 버섯들 독 거는거 지워" — 붉은/갈색 포자쟁이의 독(POISON) 부여 제거 (보스 독은 유지).
        return super.doHurtTarget(target);
    }

    // ── 2026-12-25 형락님 — 이상한 커스텀 소리 전부 정리(깔끔한 바닐라 효과음) ──
    //   · 대기음: 조용하게(null)
    //   · 피격: 말랑한 스퀴시(SLIME_HURT_SMALL) · 사망: 버섯 발광 파괴음(SHROOMLIGHT_BREAK)
    //   · 공격: 칼 베는 소리(PLAYER_ATTACK_SWEEP) — 전조(휘두르기 시작) 무음, 타격 순간에만 재생(SporelingAttackGoal)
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
        return SoundEvents.SHROOMLIGHT_BREAK;
    }

    @Override
    protected SoundEvent stepSound() {
        return SoundEvents.SHROOMLIGHT_STEP;
    }

    @Override
    protected SoundEvent attackSound() {
        return SoundEvents.PLAYER_ATTACK_SWEEP;
    }

    /** 사망 포프(흰 연기) 파티클 제거 — 바닐라 id 3 이벤트를 무시한다. */
    @Override
    public void handleEntityEvent(byte id) {
        if (id == 3) return;
        super.handleEntityEvent(id);
    }
}
