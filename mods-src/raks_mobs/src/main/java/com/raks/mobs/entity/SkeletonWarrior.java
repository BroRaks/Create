package com.raks.mobs.entity;

import com.raks.mobs.ModSounds;
import net.minecraft.network.syncher.EntityDataAccessor;
import net.minecraft.network.syncher.EntityDataSerializers;
import net.minecraft.network.syncher.SynchedEntityData;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.tags.DamageTypeTags;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.ai.goal.FloatGoal;
import net.minecraft.world.entity.ai.goal.Goal;
import net.minecraft.world.entity.ai.goal.LookAtPlayerGoal;
import net.minecraft.world.entity.ai.goal.MeleeAttackGoal;
import net.minecraft.world.entity.ai.goal.RandomLookAroundGoal;
import net.minecraft.world.entity.ai.goal.WaterAvoidingRandomStrollGoal;
import net.minecraft.world.entity.ai.goal.target.NearestAttackableTargetGoal;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.Vec3;
import software.bernie.geckolib.animation.AnimatableManager;
import software.bernie.geckolib.animation.AnimationController;
import software.bernie.geckolib.animation.AnimationState;
import software.bernie.geckolib.animation.PlayState;
import software.bernie.geckolib.animation.RawAnimation;

import java.util.EnumSet;

/**
 * 해골 전사 — 검은숲(3구역) 신규 근접 전사 몹 (2026-12-24 · 형락님 .bbmodel 「Dead Traveler (Skeleton)」 변환).
 *
 *  · GeckoLib 모델: 14본 · 22큐브 · 128×128 아틀라스(본체 128×64 + 검 32×32 + 버클러 32×32, UV 겹침 0).
 *  · 애니메이션 8종: idle · walk · charge · begin_block · block · block_destroy · block_stop · slash.
 *      - slash  : triggered (thenPlay 1.25s) — 근접 베기. 상태 함수가 isPlayingTriggeredAnimation() 이면 CONTINUE 를 돌려
 *                 triggered 재생 중에 walk/idle 로 덮어쓰지 않는다(RakMob.animState 와 같은 보호).
 *      - charge : 상태 애니메이션(loop 0.667s) — 웅크림 12틱 + 돌진 22틱. 돌진 중 닿은 플레이어에게 피해 + slash.
 *      - guard  : begin_block(1.5s) → block(loop) — 버클러를 들어 정면 피해를 55% 경감.
 *                 누적 경감 전 피해가 최대 체력의 22% 를 넘으면 방패 파괴(block_destroy 1.75s) → 쿨다운.
 *                 막기 종료는 block_stop(1.75s). 사망 시 block_destroy 자세로 쓰러진 자세를 유지한다.
 *  · 바닐라 드롭 0 · XP 0 (RRPG 경험치는 RpgLevel_Server 가 지급). 바닐라 이름표 없음(RakMob).
 *  · 사운드는 sounds.json 34종 계약을 지키기 위해 기존 raks_mobs 사운드를 재사용한다.
 */
public class SkeletonWarrior extends RakMob {
    /** 상태 애니메이션 (서버 → 클라 동기화). */
    public static final int ANIM_NONE = 0;
    public static final int ANIM_CHARGE = 1;
    public static final int ANIM_GUARD = 2;
    public static final int ANIM_GUARD_STOP = 3;
    public static final int ANIM_GUARD_BREAK = 4;

    /** 방패 들기 유지 — begin_block(1.5s=30틱) + block loop 12틱. */
    public static final int GUARD_HOLD_TICKS = 42;
    /** block_stop 1.75s. */
    public static final int GUARD_STOP_TICKS = 35;
    /** block_destroy 1.75s. */
    public static final int GUARD_BREAK_TICKS = 35;
    /** 방패 재사용 쿨다운(틱). */
    public static final int GUARD_CD_TICKS = 120;
    /** 방패 막기 피해 배율(받는 피해 45%). */
    public static final float GUARD_DAMAGE_TAKE = 0.45F;
    /** 누적 경감 전 피해가 최대 체력의 이 비율을 넘으면 방패 파괴. */
    public static final float GUARD_BREAK_RATIO = 0.22F;
    /** 방패 정면 판정 — 시선과 공격 원점의 수평 내적 하한(±81°). */
    public static final double GUARD_FRONT_DOT = 0.15D;
    /** 돌진 웅크림 / 돌진 / 쿨다운(틱)·속도·사거리. */
    public static final int CHARGE_WINDUP_TICKS = 12;
    public static final int CHARGE_TICKS = 22;
    public static final int CHARGE_COOLDOWN_TICKS = 100;
    public static final double CHARGE_SPEED = 0.58D;
    public static final double CHARGE_MIN_RANGE = 5.5D;
    public static final double CHARGE_MAX_RANGE = 13.0D;

    private static final EntityDataAccessor<Integer> DATA_ANIM =
            SynchedEntityData.defineId(SkeletonWarrior.class, EntityDataSerializers.INT);

    private static final RawAnimation IDLE_A = RawAnimation.begin().thenLoop("idle");
    private static final RawAnimation WALK_A = RawAnimation.begin().thenLoop("walk");
    private static final RawAnimation CHARGE_A = RawAnimation.begin().thenLoop("charge");
    /** begin_block(1.5s once) → block(loop). */
    private static final RawAnimation GUARD_A = RawAnimation.begin().thenPlay("begin_block").thenLoop("block");
    private static final RawAnimation GUARD_STOP_A = RawAnimation.begin().thenPlay("block_stop").thenLoop("idle");
    private static final RawAnimation GUARD_BREAK_A = RawAnimation.begin().thenPlay("block_destroy").thenLoop("idle");
    private static final RawAnimation DYING_A = RawAnimation.begin().thenPlayAndHold("block_destroy");
    public static final RawAnimation SLASH = RawAnimation.begin().thenPlay("slash");

    /** 서버 전용 진행 카운터. */
    private int stateTicks;
    private int guardCd;
    private int chargeCd;
    private float guardDamage;

    public SkeletonWarrior(EntityType<? extends SkeletonWarrior> type, Level level) {
        super(type, level);
        this.setCanPickUpLoot(false);
        this.xpReward = 0;
    }

    public static AttributeSupplier.Builder createAttributes() {
        return Mob.createMobAttributes()
                .add(Attributes.MAX_HEALTH, 55.0D)
                .add(Attributes.ATTACK_DAMAGE, 9.0D)
                .add(Attributes.ARMOR, 1.0D)
                .add(Attributes.KNOCKBACK_RESISTANCE, 0.15D)
                .add(Attributes.MOVEMENT_SPEED, 0.30D)
                .add(Attributes.FOLLOW_RANGE, 32.0D)
                .add(Attributes.ATTACK_KNOCKBACK, 1.1D);
    }

    @Override
    protected void registerGoals() {
        this.goalSelector.addGoal(1, new FloatGoal(this));
        this.goalSelector.addGoal(2, new GuardGoal(this));
        this.goalSelector.addGoal(3, new ChargeGoal(this));
        this.goalSelector.addGoal(4, new WarriorMeleeGoal(this, 1.15D, true));
        this.goalSelector.addGoal(6, new WaterAvoidingRandomStrollGoal(this, 1.0D));
        this.goalSelector.addGoal(7, new LookAtPlayerGoal(this, Player.class, 12.0F));
        this.goalSelector.addGoal(8, new RandomLookAroundGoal(this));
        // 선공 — 보이는 플레이어를 먼저 공격한다.
        this.targetSelector.addGoal(1, new NearestAttackableTargetGoal<>(this, Player.class, true));
    }

    @Override
    protected void defineSynchedData(SynchedEntityData.Builder builder) {
        super.defineSynchedData(builder);
        builder.define(DATA_ANIM, ANIM_NONE);
    }

    public int getAnimState() {
        try {
            Integer v = this.entityData.get(DATA_ANIM);
            return v == null ? ANIM_NONE : v;
        } catch (Throwable ignored) {
            return ANIM_NONE;
        }
    }

    public void setAnimState(int state) {
        try { this.entityData.set(DATA_ANIM, state); } catch (Throwable ignored) {}
        this.stateTicks = 0;
    }

    // ── 애니메이션 상태 ───────────────────────────────────────────
    @Override
    public void registerControllers(AnimatableManager.ControllerRegistrar controllers) {
        controllers.add(new AnimationController<>(this, "main", 4, SkeletonWarrior::warriorAnimState)
                .triggerableAnim("slash", SLASH)
                .receiveTriggeredAnimations());
    }

    /**
     * triggered(slash) 재생 중에는 CONTINUE — 끝까지 재생된다.
     * 그 외에는 사망 → charge → guard(begin_block→block) → guard_stop/break → walk → idle.
     * (별도 hurt 애니메이션이 없는 원본 모델이라 피격 모션은 생략한다.)
     */
    private static <T extends SkeletonWarrior> PlayState warriorAnimState(AnimationState<T> state) {
        T m = state.getAnimatable();
        if (state.getController().isPlayingTriggeredAnimation()) {
            return PlayState.CONTINUE;
        }
        if (m.isDeadOrDying()) {
            return state.setAndContinue(DYING_A);
        }
        int st = m.getAnimState();
        if (st == ANIM_CHARGE) return state.setAndContinue(CHARGE_A);
        if (st == ANIM_GUARD) return state.setAndContinue(GUARD_A);
        if (st == ANIM_GUARD_STOP) return state.setAndContinue(GUARD_STOP_A);
        if (st == ANIM_GUARD_BREAK) return state.setAndContinue(GUARD_BREAK_A);
        if (state.isMoving()) return state.setAndContinue(WALK_A);
        return state.setAndContinue(IDLE_A);
    }

    // ── 서버 틱 — 상태 타이머·쿨다운 ──────────────────────────────
    @Override
    public void tick() {
        super.tick();
        if (this.level().isClientSide) return;
        if (this.guardCd > 0) this.guardCd--;
        if (this.chargeCd > 0) this.chargeCd--;
        int st = this.getAnimState();
        if (st == ANIM_NONE) return;
        this.stateTicks++;
        if (st == ANIM_GUARD && this.stateTicks >= GUARD_HOLD_TICKS) {
            this.setAnimState(ANIM_GUARD_STOP);
            this.guardCd = GUARD_CD_TICKS;
        } else if (st == ANIM_GUARD_STOP && this.stateTicks >= GUARD_STOP_TICKS) {
            this.setAnimState(ANIM_NONE);
        } else if (st == ANIM_GUARD_BREAK && this.stateTicks >= GUARD_BREAK_TICKS) {
            this.setAnimState(ANIM_NONE);
        }
    }

    // ── 근접 베기 ────────────────────────────────────────────────
    @Override
    public boolean doHurtTarget(Entity target) {
        boolean hit = super.doHurtTarget(target);
        if (hit) {
            this.playAttackSound();
            try { this.triggerAnim("main", "slash"); } catch (Throwable ignored) {}
        }
        return hit;
    }

    // ── 방패 막기 — 정면 피해 경감 + 방패 파괴 ─────────────────────
    @Override
    public boolean hurt(DamageSource source, float amount) {
        if (!this.level().isClientSide && this.getAnimState() == ANIM_GUARD && amount > 0.0F
                && !source.is(DamageTypeTags.BYPASSES_ARMOR) && this.isFromFront(source)) {
            this.guardDamage += amount;
            amount *= GUARD_DAMAGE_TAKE;
            if (this.guardDamage >= this.getMaxHealth() * GUARD_BREAK_RATIO) {
                this.guardDamage = 0.0F;
                this.breakGuard();
            } else {
                SoundEvent s = ModSounds.COMBAT_GUARD.get();
                if (s != null) this.playSound(s, 0.75F, 1.05F + this.random.nextFloat() * 0.1F);
            }
        }
        return super.hurt(source, amount);
    }

    private void breakGuard() {
        this.setAnimState(ANIM_GUARD_BREAK);
        this.guardCd = GUARD_CD_TICKS;
        SoundEvent s = ModSounds.COMBAT_HIT_CRIT.get();
        if (s != null) this.playSound(s, 1.0F, 1.15F);
    }

    /** 공격 원점이 시선 앞쪽(수평 ±81°)에 있는가. */
    private boolean isFromFront(DamageSource source) {
        Vec3 src = null;
        try { src = source.getSourcePosition(); } catch (Throwable ignored) {}
        if (src == null) {
            Entity e = source.getEntity();
            if (e != null) src = e.position();
        }
        if (src == null) return true;
        Vec3 to = src.subtract(this.position());
        to = new Vec3(to.x, 0.0D, to.z);
        if (to.lengthSqr() < 1.0E-4D) return true;
        to = to.normalize();
        Vec3 look = this.getLookAngle();
        Vec3 lk = new Vec3(look.x, 0.0D, look.z);
        if (lk.lengthSqr() < 1.0E-4D) return true;
        lk = lk.normalize();
        return lk.dot(to) >= GUARD_FRONT_DOT;
    }

    /** 대상 쪽으로 몸·머리를 즉시 돌린다. */
    private void faceTarget(LivingEntity t) {
        double dx = t.getX() - this.getX();
        double dz = t.getZ() - this.getZ();
        if (dx * dx + dz * dz < 1.0E-6D) return;
        float yaw = (float) (Math.toDegrees(Math.atan2(dz, dx)) - 90.0D);
        this.setYRot(yaw);
        this.yBodyRot = yaw;
        this.yHeadRot = yaw;
    }

    // ── 바닐라 드롭·XP 0 ─────────────────────────────────────────
    @Override
    protected void dropAllDeathLoot(ServerLevel level, DamageSource source) {
        // no-op — RRPG 는 RRPG_NoVanillaLoot_Server_v1.js 로도 차단하고, 모드 자체도 드롭하지 않는다.
    }

    // ── 전용 사운드 (기존 raks_mobs 사운드 재사용 · sounds.json 34종 계약 유지) ──
    @Override
    protected SoundEvent getAmbientSound() {
        return ModSounds.RED_AMBIENT.get();
    }

    @Override
    protected SoundEvent getHurtSound(DamageSource source) {
        return ModSounds.RED_HURT.get();
    }

    @Override
    protected SoundEvent getDeathSound() {
        return ModSounds.RED_DEATH.get();
    }

    @Override
    protected SoundEvent stepSound() {
        return ModSounds.LORD_STEP.get();
    }

    @Override
    protected SoundEvent attackSound() {
        return ModSounds.BOSS_SWING.get();
    }

    @Override
    protected float getSoundVolume() {
        return 0.95F;
    }

    @Override
    public float getVoicePitch() {
        return 1.12F;
    }

    // ══════════════════════════════════════════════════════════════
    //  근접 베기 골 — 방패를 내리거나 방패가 부서진 경직(GUARD_STOP · GUARD_BREAK) 중에는
    //  베지 못한다.
    // ══════════════════════════════════════════════════════════════
    public static final class WarriorMeleeGoal extends MeleeAttackGoal {
        private final SkeletonWarrior mob;

        public WarriorMeleeGoal(SkeletonWarrior mob, double speedModifier, boolean followingTargetEvenIfNotSeen) {
            super(mob, speedModifier, followingTargetEvenIfNotSeen);
            this.mob = mob;
        }

        @Override
        public boolean canUse() {
            int st = this.mob.getAnimState();
            if (st == ANIM_GUARD_STOP || st == ANIM_GUARD_BREAK || st == ANIM_GUARD) return false;
            return super.canUse();
        }

        @Override
        public boolean canContinueToUse() {
            int st = this.mob.getAnimState();
            if (st == ANIM_GUARD_STOP || st == ANIM_GUARD_BREAK || st == ANIM_GUARD) return false;
            return super.canContinueToUse();
        }
    }

    // ══════════════════════════════════════════════════════════════
    //  방패 막기 골 — 대상이 1.5~6.5블록 앞에 있고 쿨다운이 끝났으면 2.1초간 버클러를 든다.
    // ══════════════════════════════════════════════════════════════
    public static final class GuardGoal extends Goal {
        private final SkeletonWarrior mob;

        public GuardGoal(SkeletonWarrior mob) {
            this.mob = mob;
            this.setFlags(EnumSet.of(Goal.Flag.MOVE, Goal.Flag.LOOK));
        }

        @Override
        public boolean canUse() {
            if (this.mob.getAnimState() != ANIM_NONE || this.mob.guardCd > 0) return false;
            LivingEntity t = this.mob.getTarget();
            if (!(t instanceof Player) || !t.isAlive()) return false;
            double d2 = this.mob.distanceToSqr(t);
            return d2 >= 2.25D && d2 <= 6.5D * 6.5D && this.mob.hasLineOfSight(t);
        }

        @Override
        public boolean canContinueToUse() {
            return this.mob.getAnimState() == ANIM_GUARD;
        }

        @Override
        public void start() {
            this.mob.getNavigation().stop();
            this.mob.guardDamage = 0.0F;
            this.mob.setAnimState(ANIM_GUARD);
            LivingEntity t = this.mob.getTarget();
            if (t != null) this.mob.faceTarget(t);
            SoundEvent s = ModSounds.COMBAT_GUARD.get();
            if (s != null) this.mob.playSound(s, 0.9F, 0.95F);
        }

        @Override
        public void stop() {
            if (this.mob.getAnimState() == ANIM_GUARD) {
                this.mob.setAnimState(ANIM_GUARD_STOP);
                this.mob.guardCd = GUARD_CD_TICKS;
            }
            this.mob.setSpeed(0.0F);
        }

        @Override
        public boolean requiresUpdateEveryTick() {
            return true;
        }

        @Override
        public void tick() {
            LivingEntity t = this.mob.getTarget();
            if (t != null) {
                this.mob.getLookControl().setLookAt(t, 40.0F, 40.0F);
                this.mob.faceTarget(t);
            }
            this.mob.setSpeed(0.0F);
        }
    }

    // ══════════════════════════════════════════════════════════════
    //  돌진 골 — 5.5~13블록에서 웅크림(charge loop 12틱) → 검·버클러 돌진(22틱, 0.58/틱) → 닿으면 베기(slash).
    // ══════════════════════════════════════════════════════════════
    public static final class ChargeGoal extends Goal {
        private final SkeletonWarrior mob;
        private int windup;
        private int chargeTicks;
        private int hitCooldown;
        private Vec3 dir = Vec3.ZERO;

        public ChargeGoal(SkeletonWarrior mob) {
            this.mob = mob;
            this.setFlags(EnumSet.of(Goal.Flag.MOVE, Goal.Flag.LOOK));
        }

        @Override
        public boolean canUse() {
            if (this.mob.getAnimState() != ANIM_NONE || this.mob.chargeCd > 0) return false;
            LivingEntity t = this.mob.getTarget();
            if (!(t instanceof Player) || !t.isAlive()) return false;
            double d = this.mob.distanceToSqr(t);
            return d >= CHARGE_MIN_RANGE * CHARGE_MIN_RANGE && d <= CHARGE_MAX_RANGE * CHARGE_MAX_RANGE
                    && this.mob.onGround() && this.mob.hasLineOfSight(t);
        }

        @Override
        public boolean canContinueToUse() {
            return this.windup > 0 || this.chargeTicks > 0;
        }

        @Override
        public void start() {
            this.windup = CHARGE_WINDUP_TICKS;
            this.chargeTicks = 0;
            this.mob.getNavigation().stop();
            LivingEntity t = this.mob.getTarget();
            if (t != null) this.faceAndAim(t);
            this.mob.setAnimState(ANIM_CHARGE);
            SoundEvent s = ModSounds.COMBAT_UNSHEATHE.get();
            if (s != null) this.mob.playSound(s, 0.9F, 1.1F);
        }

        @Override
        public void stop() {
            this.windup = 0;
            this.chargeTicks = 0;
            this.mob.chargeCd = CHARGE_COOLDOWN_TICKS;
            if (this.mob.getAnimState() == ANIM_CHARGE) this.mob.setAnimState(ANIM_NONE);
        }

        @Override
        public boolean requiresUpdateEveryTick() {
            return true;
        }

        @Override
        public void tick() {
            if (this.hitCooldown > 0) this.hitCooldown--;
            LivingEntity t = this.mob.getTarget();
            if (t == null || !t.isAlive()) {
                this.windup = 0;
                this.chargeTicks = 0;
                return;
            }
            if (this.windup > 0) {
                this.windup--;
                this.faceAndAim(t);
                this.mob.setDeltaMovement(0.0D, this.mob.getDeltaMovement().y, 0.0D);
                if (this.windup == 0) {
                    this.chargeTicks = CHARGE_TICKS;
                    SoundEvent s = ModSounds.BOSS_SWING.get();
                    if (s != null) this.mob.playSound(s, 0.7F, 1.3F);
                }
                return;
            }
            if (this.chargeTicks > 0) {
                this.chargeTicks--;
                this.mob.getNavigation().stop();
                this.mob.setDeltaMovement(this.dir.x * CHARGE_SPEED, this.mob.getDeltaMovement().y, this.dir.z * CHARGE_SPEED);
                this.mob.getLookControl().setLookAt(t, 40.0F, 40.0F);
                if (this.hitCooldown <= 0) {
                    for (Player p : this.mob.level().getEntitiesOfClass(Player.class,
                            this.mob.getBoundingBox().inflate(0.55D, 0.3D, 0.55D), Player::isAlive)) {
                        if (p.isCreative() || p.isSpectator()) continue;
                        this.mob.doHurtTarget(p);
                        this.hitCooldown = 20;
                        this.chargeTicks = 0;
                        break;
                    }
                }
                if (this.mob.horizontalCollision && this.chargeTicks > 4) {
                    this.chargeTicks = 4;
                }
            }
        }

        private void faceAndAim(LivingEntity t) {
            double dx = t.getX() - this.mob.getX();
            double dz = t.getZ() - this.mob.getZ();
            double len = Math.sqrt(dx * dx + dz * dz);
            if (len > 1.0E-4D) {
                this.dir = new Vec3(dx / len, 0.0D, dz / len);
                float yaw = (float) (Math.atan2(dz, dx) * (180.0D / Math.PI)) - 90.0F;
                this.mob.setYRot(yaw);
                this.mob.yBodyRot = yaw;
                this.mob.yHeadRot = yaw;
                this.mob.getLookControl().setLookAt(t, 40.0F, 40.0F);
            }
        }
    }
}
