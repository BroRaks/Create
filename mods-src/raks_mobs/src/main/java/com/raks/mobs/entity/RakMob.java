package com.raks.mobs.entity;

import net.minecraft.core.BlockPos;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.monster.Monster;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.state.BlockState;
import software.bernie.geckolib.animatable.GeoEntity;
import software.bernie.geckolib.animatable.instance.AnimatableInstanceCache;
import software.bernie.geckolib.animation.AnimationState;
import software.bernie.geckolib.animation.PlayState;
import software.bernie.geckolib.animation.RawAnimation;
import software.bernie.geckolib.util.GeckoLibUtil;

/**
 * raks_mobs 5종 공통 상위 클래스 — 바닐라 껍데기 0%, 전부 Monster 상속 + GeckoLib.
 *  · 바닐라 흰색 이름표(CustomNameVisible)를 항상 끈다 (RPG HUD 이름표만 보이게).
 *  · 사운드는 좀비/피글린/철골렘 등 바닐라 소리를 전혀 물려받지 않고 전용 사운드만 사용한다.
 *  · GeckoLib 컨트롤러 "main": idle / walk / hurt / death (+ triggerable attack).
 *  · triggered 애니메이션 재생 중에는 animState 가 CONTINUE 를 돌려줘 끝까지 재생된다.
 */
public abstract class RakMob extends Monster implements GeoEntity {
    protected static final RawAnimation IDLE = RawAnimation.begin().thenLoop("idle");
    protected static final RawAnimation WALK = RawAnimation.begin().thenLoop("walk");
    protected static final RawAnimation HURT = RawAnimation.begin().thenPlay("hurt");
    protected static final RawAnimation DEATH = RawAnimation.begin().thenPlayAndHold("death");
    public static final RawAnimation ATTACK = RawAnimation.begin().thenPlay("attack");

    private final AnimatableInstanceCache geoCache = GeckoLibUtil.createInstanceCache(this);

    protected RakMob(EntityType<? extends Monster> type, Level level) {
        super(type, level);
    }

    @Override
    public float maxUpStep() {
        return 1.0F;
    }

    @Override
    public AnimatableInstanceCache getAnimatableInstanceCache() {
        return geoCache;
    }

    // ── 바닐라 이름표 완전 제거 ──────────────────────────────────────
    @Override
    public boolean isCustomNameVisible() {
        return false;
    }

    @Override
    public boolean shouldShowName() {
        return false;
    }

    @Override
    public void setCustomNameVisible(boolean visible) {
        super.setCustomNameVisible(false);
    }

    @Override
    public void tick() {
        super.tick();
        if (this.isCustomNameVisible()) {
            super.setCustomNameVisible(false);
        }
    }

    // ── 공통 애니메이션 상태 ────────────────────────────────────────
    protected static <T extends RakMob> PlayState animState(AnimationState<T> state) {
        T m = state.getAnimatable();
        // 2026-12-24 수정 — 서버 triggerAnim("main","attack" 등) 으로 재생 중인 애니메이션은
        //   이 상태 함수가 setAndContinue(WALK/IDLE) 로 덮어쓰지 않는다.
        //   (receiveTriggeredAnimations() 를 붙이면 GeckoLib 이 triggered 재생 중에도 상태 함수를 부르는데,
        //    여기서 setAndContinue 를 부르면 currentRawAnimation 이 매 틱 attack↔walk 로 뒤집혀
        //    attack 모션이 0% 로 보이던 실기 버그의 원인이었다.)
        if (state.getController().isPlayingTriggeredAnimation()) {
            return PlayState.CONTINUE;
        }
        if (m.isDeadOrDying()) {
            return state.setAndContinue(DEATH);
        }
        if (m.hurtTime > 0) {
            return state.setAndContinue(HURT);
        }
        if (state.isMoving()) {
            return state.setAndContinue(WALK);
        }
        return state.setAndContinue(IDLE);
    }

    // ── 전용 사운드 ────────────────────────────────────────────────
    protected abstract SoundEvent stepSound();

    @Override
    protected void playStepSound(BlockPos pos, BlockState state) {
        SoundEvent s = stepSound();
        if (s != null) {
            this.playSound(s, 0.6F, this.getVoicePitch());
        }
    }

    protected void playAttackSound() {
        SoundEvent s = attackSound();
        if (s != null) {
            this.playSound(s, 1.0F, 0.95F + this.random.nextFloat() * 0.15F);
        }
    }

    protected abstract SoundEvent attackSound();

    @Override
    protected float getSoundVolume() {
        return 1.0F;
    }

    @Override
    public boolean hurt(DamageSource source, float amount) {
        return super.hurt(source, amount);
    }

    /** 2026-12-25 — 도적 「연막」 은신(바닐라 Invisibility 효과) 중인 플레이어는 공격 대상에서 뺄다. */
    @Override
    public boolean canAttack(net.minecraft.world.entity.LivingEntity target) {
        if (target instanceof net.minecraft.world.entity.player.Player p && p.isInvisible()) return false;
        return super.canAttack(target);
    }
}
