package com.raks.mobs.entity;

import net.minecraft.core.BlockPos;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.PathfinderMob;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.level.Level;
import software.bernie.geckolib.animatable.GeoEntity;
import software.bernie.geckolib.animatable.instance.AnimatableInstanceCache;
import software.bernie.geckolib.animation.AnimatableManager;
import software.bernie.geckolib.animation.AnimationController;
import software.bernie.geckolib.animation.AnimationState;
import software.bernie.geckolib.animation.PlayState;
import software.bernie.geckolib.animation.RawAnimation;
import software.bernie.geckolib.util.GeckoLibUtil;

/**
 * 훈련용 나무 허수아비 (raks_mobs:training_dummy · 2026-12-24).
 *
 *  · BlockverseStudio 「Wooden Dummy」 무료 배포 모델을 GeckoLib 4.9.6 으로 변환한 3D 모델
 *    (Credit: BlockverseStudio — Free release, non-commercial modification allowed).
 *  · 모험가 마을 북쪽 훈련장의 DPS 측정 표적 — 제자리에 고정, 밀치기·넉백 불가, 원거리 소멸 없음.
 *  · 무적이 아니다: 피해를 정상으로 받아 KubeJS(RRPG_Dummy_Server_v1.js)가 afterHurt 에서
 *    DPS·누적 피해를 집계한다. 대신 체력은 매 틱 최대치로 회복(사실상 영구 무적) — 절대 죽지 않는다.
 *  · 피격 시 GeckoLib triggerable 애니메이션 "damaged"(1.0초) 를 재생한다.
 *    (컨트롤러에 receiveTriggeredAnimations() 를 붙였고, 상태 함수가 triggered 재생 중에는
 *     CONTINUE 만 돌려줘야 재생이 중간에 덮이지 않는다 — RakMob.animState 와 같은 규칙.)
 *  · 스폰 직후 20틱(1.0초)은 "spawn" 애니메이션(땅에서 튀어나오는 등장 모션) → 이후 "idle" 루프.
 *  · Monster 가 아니다(PathfinderMob) → RRPG 적대 몹 정리·레벨 대상에서 빠진다.
 */
public class TrainingDummy extends PathfinderMob implements GeoEntity {
    /** 최대 체력 — 한 방에 죽지 않을 만큼 크게. 피해는 그대로 들어와 집계된다. */
    public static final double MAX_HP = 1_000_000.0D;
    /** spawn 등장 모션이 끝나는 시점(틱) — spawn 애니메이션 길이 1.0초. */
    public static final int SPAWN_TICKS = 20;

    private static final RawAnimation IDLE = RawAnimation.begin().thenLoop("idle");
    private static final RawAnimation SPAWN = RawAnimation.begin().thenPlay("spawn");
    private static final RawAnimation DAMAGED = RawAnimation.begin().thenPlay("damaged");

    private final AnimatableInstanceCache geoCache = GeckoLibUtil.createInstanceCache(this);

    public TrainingDummy(EntityType<? extends TrainingDummy> type, Level level) {
        super(type, level);
        this.setPersistenceRequired();
        this.setCanPickUpLoot(false);
        this.setSilent(true);
        this.setCustomNameVisible(false);
        this.xpReward = 0;
    }

    public static AttributeSupplier.Builder createAttributes() {
        return Mob.createMobAttributes()
                .add(Attributes.MAX_HEALTH, MAX_HP)
                .add(Attributes.MOVEMENT_SPEED, 0.0D)
                .add(Attributes.KNOCKBACK_RESISTANCE, 1.0D)
                .add(Attributes.FOLLOW_RANGE, 16.0D);
    }

    // ── 바닐라 흰 이름표 없음 (마을 라벨은 text_display 4줄 · NameTagHider 도 raks_mobs:* 차단) ──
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

    // ── GeckoLib ─────────────────────────────────────────────────
    @Override
    public void registerControllers(AnimatableManager.ControllerRegistrar controllers) {
        controllers.add(new AnimationController<>(this, "main", 4, TrainingDummy::animState)
                .triggerableAnim("damaged", DAMAGED)
                .receiveTriggeredAnimations());
    }

    private static <T extends TrainingDummy> PlayState animState(AnimationState<T> state) {
        T m = state.getAnimatable();
        // 서버 triggerAnim("main","damaged") 로 들어온 재생 중에는 상태 함수가 애니메이션을 덮지 않는다.
        if (state.getController().isPlayingTriggeredAnimation()) return PlayState.CONTINUE;
        if (m.tickCount < SPAWN_TICKS) return state.setAndContinue(SPAWN);
        return state.setAndContinue(IDLE);
    }

    @Override
    public AnimatableInstanceCache getAnimatableInstanceCache() {
        return geoCache;
    }

    // ── 고정 · 무적(체력 무한 회복) ────────────────────────────────
    @Override
    public boolean isPushable() {
        return false;
    }

    @Override
    public void push(Entity entity) {
        // 밀치기 불가
    }

    @Override
    public void push(double x, double y, double z) {
        // 밀치기 불가
    }

    @Override
    public void knockback(double strength, double x, double z) {
        // 넉백 면역
    }

    @Override
    public boolean removeWhenFarAway(double distanceToClosestPlayer) {
        return false;
    }

    @Override
    public boolean requiresCustomPersistence() {
        return true;
    }

    @Override
    public void checkDespawn() {
        // 원거리 소멸 없음
    }

    @Override
    public boolean fireImmune() {
        return false;
    }

    @Override
    protected void playStepSound(BlockPos pos, net.minecraft.world.level.block.state.BlockState state) {
        // 소리 없음
    }

    @Override
    protected SoundEvent getAmbientSound() {
        return null;
    }

    @Override
    protected SoundEvent getHurtSound(DamageSource source) {
        return null;
    }

    @Override
    protected SoundEvent getDeathSound() {
        return null;
    }

    /**
     * 피해를 정상으로 받아 afterHurt 가 집계하게 하되, 절대 죽지 않는다.
     *  · 피해량은 최대 체력 - 1 로 제한(한 방에 죽는 일 방지)
     *  · 타격 직후 체력 전량 회복 + 무적 시간 초기화 → 연타도 그대로 집계
     *  · 피격 순간 "damaged" 애니메이션 재생
     */
    @Override
    public boolean hurt(DamageSource source, float amount) {
        if (this.level().isClientSide) return false;
        if (source == null) return false;
        float cap = (float) Math.max(1.0D, this.getMaxHealth() - 1.0D);
        float amt = Math.min(Math.max(0.0F, amount), cap);
        if (amt <= 0.0F) return super.hurt(source, amount);
        boolean ok = super.hurt(source, amt);
        if (ok || this.isAlive()) {
            // super.hurt 가 피해 면역(쿨다운) 등으로 막은 경우는 제외 — ok 일 때만 모션 재생
            if (ok) {
                this.setHealth(this.getMaxHealth());
                this.invulnerableTime = 0;
                this.hurtTime = 0;
                this.deathTime = 0;
                this.triggerAnim("main", "damaged");
            }
            return ok;
        }
        return ok;
    }

    @Override
    public void tick() {
        super.tick();
        if (!this.level().isClientSide) {
            // 피해 집계 직후 회복 + 무적 시간 초기화(연타 집계) 보강
            if (this.getHealth() < this.getMaxHealth()) this.setHealth(this.getMaxHealth());
            if (this.invulnerableTime > 0) this.invulnerableTime = 0;
            if (this.isDeadOrDying()) {
                this.deathTime = 0;
                this.setHealth(this.getMaxHealth());
            }
        }
    }

    @Override
    public void addAdditionalSaveData(CompoundTag tag) {
        super.addAdditionalSaveData(tag);
    }

    @Override
    public void readAdditionalSaveData(CompoundTag tag) {
        super.readAdditionalSaveData(tag);
        this.setHealth(this.getMaxHealth());
    }
}
