package com.raks.mobs.entity;

import com.raks.mobs.ModSounds;
import net.minecraft.network.syncher.EntityDataAccessor;
import net.minecraft.network.syncher.EntityDataSerializers;
import net.minecraft.network.syncher.SynchedEntityData;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.ai.goal.FloatGoal;
import net.minecraft.world.entity.ai.goal.Goal;
import net.minecraft.world.entity.ai.goal.LookAtPlayerGoal;
import net.minecraft.world.entity.ai.goal.RandomLookAroundGoal;
import net.minecraft.world.entity.ai.goal.WaterAvoidingRandomStrollGoal;
import net.minecraft.world.entity.ai.goal.target.NearestAttackableTargetGoal;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.projectile.AbstractArrow;
import net.minecraft.world.entity.projectile.Arrow;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.Vec3;
import software.bernie.geckolib.animation.AnimatableManager;
import software.bernie.geckolib.animation.AnimationController;
import software.bernie.geckolib.animation.AnimationState;
import software.bernie.geckolib.animation.PlayState;
import software.bernie.geckolib.animation.RawAnimation;

import java.util.EnumSet;

/**
 * 숲의 수호자 — 검은숲(3구역) 신규 원거리 궁수 몹 (2026-12-24 · 형락님 .bbmodel 「hydra_guardian」 변환).
 *
 *  · GeckoLib 모델: 5두 히드라 궁수 · 43본 · 49큐브 · 128×128 텍스처 · 키 약 3.1블록.
 *  · 애니메이션 8종: rest(→idle) · running(→walk) · hostile · fire · strafe · strafe_shoot · aim_up · rain_shot.
 *      - idle(rest)     : 대상이 없을 때
 *      - walk(running)  : 거리가 멀어 접근할 때 (running 모션)
 *      - hostile        : 대상을 향해 서 있을 때 (전투 자세)
 *      - strafe         : 7~15블록 적정 거리 유지 — 대상 쪽을 보며 옆으로 스트레이핑
 *      - fire           : 제자리에서 활을 당겨 화살 1발 (0.6초 후 발사)
 *      - strafe_shoot   : 스트레이핑하며 화살 1발
 *      - aim_up → rain_shot : 하늘로 조준(aim_up 1.3초) 뒤 화살 폭우(rain_shot 1.02초) — 대상 머리 위에서 화살 3발 낙하
 *  · 선공 — 보이는 플레이어를 먼저 공격한다. 너무 가까우면 옆+뒤로 물러나며 거리를 벌린다.
 *  · 바닐라 드롭 0 · XP 0. 바닐라 이름표 없음(RakMob). 사운드는 기존 raks_mobs 사운드 재사용(sounds.json 34종 계약 유지).
 */
public class ForestGuardian extends RakMob {
    /** 상태 애니메이션 (서버 → 클라 동기화). */
    public static final int ANIM_NONE = 0;
    public static final int ANIM_STRAFE = 1;
    public static final int ANIM_FIRE = 2;
    public static final int ANIM_STRAFE_SHOOT = 3;
    public static final int ANIM_AIM = 4;
    public static final int ANIM_RAIN = 5;

    /** 유지 거리 — 이보다 가까우면 후퇴, 멀면 접근, 사이면 스트레이핑. */
    public static final double MIN_RANGE = 7.0D;
    public static final double MAX_RANGE = 15.0D;
    /** 단발 사격 가능 거리. */
    public static final double SHOOT_MIN = 3.0D;
    public static final double SHOOT_MAX = 24.0D;
    /** 화살 폭우 가능 거리. */
    public static final double RAIN_MIN = 6.0D;
    public static final double RAIN_MAX = 20.0D;

    /** fire / strafe_shoot — 애니 1.2초(24틱) 중 12틱(0.6초)에 화살 발사. */
    public static final int FIRE_HIT_TICK = 12;
    public static final int FIRE_TICKS = 24;
    /** aim_up 1.38초 → 26틱, rain_shot 1.02초 → 21틱 중 8틱에 3발 낙하. */
    public static final int AIM_TICKS = 26;
    public static final int RAIN_HIT_TICK = 8;
    public static final int RAIN_TICKS = 21;
    /** 쿨다운(틱). */
    public static final int SHOT_CD = 44;
    public static final int RAIN_SHOT_CD = 55;
    public static final int RAIN_CD = 190;
    /** 화살 피해 = 공격력 × 이 배율 (화살 속도 1.8 → 실피해 ≈ 공격력). */
    public static final double ARROW_DMG_MUL = 0.55D;
    public static final double RAIN_DMG_MUL = 0.42D;
    public static final float ARROW_SPEED = 1.8F;
    public static final float RAIN_SPEED = 1.35F;

    private static final EntityDataAccessor<Integer> DATA_ANIM =
            SynchedEntityData.defineId(ForestGuardian.class, EntityDataSerializers.INT);

    private static final RawAnimation REST_A = RawAnimation.begin().thenLoop("idle");
    private static final RawAnimation RUN_A = RawAnimation.begin().thenLoop("walk");
    private static final RawAnimation HOSTILE_A = RawAnimation.begin().thenLoop("hostile");
    private static final RawAnimation STRAFE_A = RawAnimation.begin().thenLoop("strafe");
    private static final RawAnimation FIRE_A = RawAnimation.begin().thenLoop("fire");
    private static final RawAnimation STRAFE_SHOOT_A = RawAnimation.begin().thenLoop("strafe_shoot");
    private static final RawAnimation AIM_A = RawAnimation.begin().thenLoop("aim_up");
    private static final RawAnimation RAIN_A = RawAnimation.begin().thenPlay("rain_shot");
    private static final RawAnimation DYING_A = RawAnimation.begin().thenPlayAndHold("hostile");

    /** 서버 전용 진행 카운터. */
    private int stateTicks;
    private int shotCd = 24;
    private int rainCd = 90;

    public ForestGuardian(EntityType<? extends ForestGuardian> type, Level level) {
        super(type, level);
        this.setCanPickUpLoot(false);
        this.xpReward = 0;
    }

    public static AttributeSupplier.Builder createAttributes() {
        return Mob.createMobAttributes()
                .add(Attributes.MAX_HEALTH, 48.0D)
                .add(Attributes.ATTACK_DAMAGE, 8.0D)
                .add(Attributes.ARMOR, 1.0D)
                .add(Attributes.KNOCKBACK_RESISTANCE, 0.25D)
                .add(Attributes.MOVEMENT_SPEED, 0.28D)
                .add(Attributes.FOLLOW_RANGE, 36.0D);
    }

    @Override
    protected void registerGoals() {
        this.goalSelector.addGoal(1, new FloatGoal(this));
        this.goalSelector.addGoal(2, new StrafeArcherGoal(this));
        this.goalSelector.addGoal(6, new WaterAvoidingRandomStrollGoal(this, 1.0D));
        this.goalSelector.addGoal(7, new LookAtPlayerGoal(this, Player.class, 16.0F));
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

    /** 상태 진행 중(사격·조준·폭우)인가 — 이 동안은 이동을 멈춘다. */
    public boolean isShootingState() {
        int st = this.getAnimState();
        return st == ANIM_FIRE || st == ANIM_STRAFE_SHOOT || st == ANIM_AIM || st == ANIM_RAIN;
    }

    // ── 애니메이션 상태 ───────────────────────────────────────────
    @Override
    public void registerControllers(AnimatableManager.ControllerRegistrar controllers) {
        controllers.add(new AnimationController<>(this, "main", 4, ForestGuardian::guardianAnimState)
                .receiveTriggeredAnimations());
    }

    private static <T extends ForestGuardian> PlayState guardianAnimState(AnimationState<T> state) {
        T m = state.getAnimatable();
        if (state.getController().isPlayingTriggeredAnimation()) {
            return PlayState.CONTINUE;
        }
        if (m.isDeadOrDying()) {
            return state.setAndContinue(DYING_A);
        }
        int st = m.getAnimState();
        if (st == ANIM_AIM) return state.setAndContinue(AIM_A);
        if (st == ANIM_RAIN) return state.setAndContinue(RAIN_A);
        if (st == ANIM_FIRE) return state.setAndContinue(FIRE_A);
        if (st == ANIM_STRAFE_SHOOT) return state.setAndContinue(STRAFE_SHOOT_A);
        if (st == ANIM_STRAFE) return state.setAndContinue(STRAFE_A);
        if (state.isMoving()) return state.setAndContinue(RUN_A);
        LivingEntity t = m.getTarget();
        if (t != null && t.isAlive()) return state.setAndContinue(HOSTILE_A);
        return state.setAndContinue(REST_A);
    }

    // ── 서버 틱 — 사격 상태 진행 + 사격 판단 ───────────────────────
    @Override
    public void tick() {
        super.tick();
        if (this.level().isClientSide) return;
        if (this.shotCd > 0) this.shotCd--;
        if (this.rainCd > 0) this.rainCd--;
        int st = this.getAnimState();
        if (this.isShootingState()) {
            this.stateTicks++;
            if (st == ANIM_FIRE || st == ANIM_STRAFE_SHOOT) {
                if (this.stateTicks == FIRE_HIT_TICK) this.fireSingleArrow();
                if (this.stateTicks >= FIRE_TICKS) {
                    this.setAnimState(ANIM_NONE);
                    this.shotCd = SHOT_CD;
                }
            } else if (st == ANIM_AIM) {
                if (this.stateTicks >= AIM_TICKS) this.setAnimState(ANIM_RAIN);
            } else if (st == ANIM_RAIN) {
                if (this.stateTicks == RAIN_HIT_TICK) this.fireRainArrows();
                if (this.stateTicks >= RAIN_TICKS) {
                    this.setAnimState(ANIM_NONE);
                    this.shotCd = RAIN_SHOT_CD;
                    this.rainCd = RAIN_CD;
                }
            }
            return;
        }
        // ANIM_NONE · ANIM_STRAFE — 사격 시작 판단
        LivingEntity t = this.getTarget();
        if (!(t instanceof Player) || !t.isAlive()) return;
        if (this.shotCd > 0) return;
        double d2 = this.distanceToSqr(t);
        if (d2 < SHOOT_MIN * SHOOT_MIN || d2 > SHOOT_MAX * SHOOT_MAX) return;
        if (!this.hasLineOfSight(t)) return;
        if (this.rainCd <= 0 && d2 >= RAIN_MIN * RAIN_MIN && d2 <= RAIN_MAX * RAIN_MAX) {
            this.setAnimState(ANIM_AIM);
            SoundEvent s = ModSounds.COMBAT_UNSHEATHE.get();
            if (s != null) this.playSound(s, 0.85F, 1.3F);
        } else {
            this.setAnimState(st == ANIM_STRAFE ? ANIM_STRAFE_SHOOT : ANIM_FIRE);
        }
    }

    // ── 화살 발사 ────────────────────────────────────────────────
    private double attackDamageValue() {
        try {
            return Math.max(1.0D, this.getAttributeValue(Attributes.ATTACK_DAMAGE));
        } catch (Throwable ignored) {
            return 8.0D;
        }
    }

    /** 대상 쪽으로 화살 1발. */
    private void fireSingleArrow() {
        if (!(this.level() instanceof ServerLevel sl)) return;
        LivingEntity t = this.getTarget();
        if (t == null || !t.isAlive()) return;
        Vec3 look = this.getLookAngle();
        Vec3 flat = new Vec3(look.x, 0.0D, look.z);
        if (flat.lengthSqr() < 1.0E-6D) flat = new Vec3(0.0D, 0.0D, 1.0D);
        flat = flat.normalize();
        Vec3 side = new Vec3(-flat.z, 0.0D, flat.x);
        Vec3 from = this.position()
                .add(0.0D, this.getBbHeight() * 0.64D, 0.0D)
                .add(flat.scale(0.9D))
                .add(side.scale(0.45D));
        Vec3 aim = new Vec3(t.getX(), t.getY() + t.getBbHeight() * 0.58D, t.getZ());
        Vec3 dir = aim.subtract(from);
        if (dir.lengthSqr() < 1.0E-4D) return;
        double horiz = Math.sqrt(dir.x * dir.x + dir.z * dir.z);
        Arrow arrow = new Arrow(sl, this, new ItemStack(Items.ARROW), null);
        arrow.setPos(from.x, from.y, from.z);
        // 약한 낙차 보정 — 수평 거리에 비례해 살짝 위로
        arrow.shoot(dir.x, dir.y + horiz * 0.045D, dir.z, ARROW_SPEED, 1.5F);
        arrow.setBaseDamage(this.attackDamageValue() * ARROW_DMG_MUL);
        arrow.setCritArrow(false);
        arrow.pickup = AbstractArrow.Pickup.DISALLOWED;
        sl.addFreshEntity(arrow);
        SoundEvent s = ModSounds.BOSS_SWING.get();
        if (s != null) this.playSound(s, 0.7F, 1.5F + this.random.nextFloat() * 0.1F);
    }

    /** 대상 머리 위에서 화살 3발이 낙하한다 (rain_shot). */
    private void fireRainArrows() {
        if (!(this.level() instanceof ServerLevel sl)) return;
        LivingEntity t = this.getTarget();
        if (t == null || !t.isAlive()) return;
        double atk = this.attackDamageValue();
        double bx = t.getX(), by = t.getY(), bz = t.getZ();
        double[][] offs = {{-1.3D, 11.0D, -0.9D}, {0.0D, 12.5D, 0.0D}, {1.4D, 11.0D, 0.8D}};
        for (double[] o : offs) {
            Vec3 from = new Vec3(bx + o[0], by + o[1], bz + o[2]);
            Vec3 aim = new Vec3(bx + o[0] * 0.12D, by + 0.2D, bz + o[2] * 0.12D);
            Vec3 dir = aim.subtract(from);
            Arrow arrow = new Arrow(sl, this, new ItemStack(Items.ARROW), null);
            arrow.setPos(from.x, from.y, from.z);
            arrow.shoot(dir.x, dir.y, dir.z, RAIN_SPEED, 2.0F);
            arrow.setBaseDamage(atk * RAIN_DMG_MUL);
            arrow.setCritArrow(false);
            arrow.pickup = AbstractArrow.Pickup.DISALLOWED;
            sl.addFreshEntity(arrow);
        }
        SoundEvent s = ModSounds.BOSS_SWING.get();
        if (s != null) this.playSound(s, 0.85F, 1.25F);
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
        // no-op
    }

    // ── 전용 사운드 (기존 raks_mobs 사운드 재사용) ────────────────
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
        return ModSounds.BOSS_SWING.get();
    }

    @Override
    protected float getSoundVolume() {
        return 1.25F;
    }

    @Override
    public float getVoicePitch() {
        return 1.3F;
    }

    // ══════════════════════════════════════════════════════════════
    //  궁수 골 — 적정 거리(7~15블록) 유지 · 스트레이핑 · 접근(달리기).
    //  사격·조준 상태에서는 제자리에서 대상만 바라본다(strafe_shoot 는 스트레이핑 유지).
    // ══════════════════════════════════════════════════════════════
    public static final class StrafeArcherGoal extends Goal {
        private final ForestGuardian mob;
        private int strafeDir = 1;
        private int strafeFlipTimer = 50;

        public StrafeArcherGoal(ForestGuardian mob) {
            this.mob = mob;
            this.setFlags(EnumSet.of(Goal.Flag.MOVE, Goal.Flag.LOOK));
        }

        @Override
        public boolean canUse() {
            LivingEntity t = this.mob.getTarget();
            return t instanceof Player && t.isAlive() && this.mob.distanceToSqr(t) <= 40.0D * 40.0D;
        }

        @Override
        public boolean canContinueToUse() {
            return this.canUse();
        }

        @Override
        public void start() {
            this.mob.getNavigation().stop();
            this.strafeFlipTimer = 40 + this.mob.random.nextInt(40);
        }

        @Override
        public void stop() {
            this.mob.getNavigation().stop();
            if (this.mob.getAnimState() == ANIM_STRAFE) this.mob.setAnimState(ANIM_NONE);
            this.mob.setSpeed(0.0F);
        }

        @Override
        public boolean requiresUpdateEveryTick() {
            return true;
        }

        @Override
        public void tick() {
            LivingEntity t = this.mob.getTarget();
            if (!(t instanceof Player) || !t.isAlive()) return;
            this.mob.getLookControl().setLookAt(t, 40.0F, 40.0F);
            this.mob.faceTarget(t);
            this.mob.getNavigation().stop();

            int st = this.mob.getAnimState();
            Vec3 v = this.mob.getDeltaMovement();
            if (st == ANIM_AIM || st == ANIM_RAIN || st == ANIM_FIRE) {
                // 조준·폭우·제자리 사격 — 자리 고정
                this.mob.setDeltaMovement(0.0D, v.y, 0.0D);
                return;
            }

            Vec3 toT = new Vec3(t.getX() - this.mob.getX(), 0.0D, t.getZ() - this.mob.getZ());
            double len = toT.length();
            if (len < 1.0E-4D) return;
            Vec3 dirTo = toT.scale(1.0D / len);
            Vec3 side = new Vec3(-dirTo.z, 0.0D, dirTo.x);

            if (--this.strafeFlipTimer <= 0 || this.mob.horizontalCollision) {
                this.strafeDir = this.mob.random.nextBoolean() ? 1 : -1;
                this.strafeFlipTimer = 45 + this.mob.random.nextInt(50);
            }

            double speed = this.mob.getAttributeValue(Attributes.MOVEMENT_SPEED);
            if (st == ANIM_STRAFE_SHOOT) {
                // 이동하며 사격 — 스트레이프만 천천히 유지
                this.mob.setDeltaMovement(side.x * this.strafeDir * speed * 0.5D, v.y, side.z * this.strafeDir * speed * 0.5D);
                return;
            }

            double dist = len;
            if (dist < MIN_RANGE) {
                // 너무 가깝다 — 옆으로 휘으며 물러난다
                double k = 0.75D * speed;
                double vx = (dirTo.x * -0.85D + side.x * this.strafeDir * 0.55D) * k;
                double vz = (dirTo.z * -0.85D + side.z * this.strafeDir * 0.55D) * k;
                this.mob.setDeltaMovement(vx, v.y, vz);
                if (st == ANIM_NONE) this.mob.setAnimState(ANIM_STRAFE);
            } else if (dist > MAX_RANGE) {
                // 멀다 — 달려서 접근 (running 모션)
                if (st == ANIM_STRAFE) this.mob.setAnimState(ANIM_NONE);
                this.mob.getMoveControl().setWantedPosition(t.getX(), t.getY(), t.getZ(), 1.0D);
            } else {
                // 적정 거리 — 옆으로 스트레이핑 (strafe 모션)
                double k = 0.75D * speed;
                this.mob.setDeltaMovement(side.x * this.strafeDir * k, v.y, side.z * this.strafeDir * k);
                if (st == ANIM_NONE) this.mob.setAnimState(ANIM_STRAFE);
            }
        }
    }
}
