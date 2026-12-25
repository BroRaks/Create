package com.raks.mobs.entity;

import com.raks.mobs.ModSounds;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.network.syncher.EntityDataAccessor;
import net.minecraft.network.syncher.EntityDataSerializers;
import net.minecraft.network.syncher.SynchedEntityData;
import net.minecraft.sounds.SoundEvent;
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
import net.minecraft.world.entity.ai.goal.RandomLookAroundGoal;
import net.minecraft.world.entity.ai.goal.target.NearestAttackableTargetGoal;
import net.minecraft.world.entity.ai.targeting.TargetingConditions;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import software.bernie.geckolib.animation.AnimatableManager;
import software.bernie.geckolib.animation.AnimationController;
import software.bernie.geckolib.animation.AnimationState;
import software.bernie.geckolib.animation.PlayState;
import software.bernie.geckolib.animation.RawAnimation;

import java.util.EnumSet;

/**
 * 균사체 포자 군주 — 거대 독버섯 보스.
 *
 *  · 타겟은 오직 Player.class — 소환수·다른 몬스터·중립 동물은 절대 공격하지 않는다.
 *  · MAX_HEALTH 16000.0 (RaksMobs 에서 RangedAttribute 상한 확장) · 전용 히트박스 3.5 × 5.8.
 *  · 넉백 완전 면역(KNOCKBACK_RESISTANCE 1.0 + knockback() no-op) — 어떤 공격으로도 밀려나지 않는다.
 *
 * ── 2026-12-24 AI 개편 (가만히 서 있음 버그) ─────────────────────────
 *   ① 바닐라 {@code MeleeAttackGoal} 은 1.21.1 에서 "공격 범위 = 히트박스 AABB 교차"다.
 *      보스 히트박스(3.5×5.8)는 반폭 1.75 → 플레이어가 보스 중심 약 2.05블록 안에 들어와야만
 *      '범위 안'으로 인정돼, 3~6블록 거리에서 싸우는 상대에게 평타가 영원히 발동하지 않았다.
 *      게다가 canUse() 가 createPath(경로) != null 을 요구해 경로가 막히면 제자리에서 시작조차 못 했다.
 *   ② 바닐라 TargetGoal 은 mustSee(LOS) · TargetingConditions(평화 난이도 · 무적 ability · 동맹)에
 *      막히면 타겟을 비운다 → ensureAggro() 가 보이는 서바이벌 플레이어를 조건과 무관하게 직접 확정한다.
 *   ③ 추격은 경로 탐색 대신 MoveControl 직진(슬라임 방식: 회전 + setSpeed→zza) — 막히지 않는다.
 *   ④ 평타 = 0.6초 대검 치켜들기 전조(전용 swing 사운드 + attack 모션) → 타격 판정 → 후딜.
 *      전조 중에 거리를 벌리면(스텝·구르기) 빗나간다 — 플레이어 회피 리듬.
 */
public class SporeLord extends RakMob {
    /** 보스 중심 → 플레이어 중심 평타 사거리 (블록). 히트박스가 아니라 실제 거리로 판정. */
    public static final double MELEE_REACH = 5.0D;
    /** 이 거리 안으로 들어가면 추격을 멈추고 자리 잡고 회전. */
    public static final double CHASE_STOP = 3.4D;
    /** 대검 치켜들기 전조(틱) — 0.6초. */
    public static final int WINDUP_TICKS = 12;
    /** 전조 후 후딜(틱). */
    public static final int ATTACK_COOLDOWN_TICKS = 24;
    /** 대검 휘두르기 모션(attack 애니메이션 1.7초) 길이(틱). */
    public static final int ATTACK_ANIM_TICKS = 34;
    private static final double FOLLOW = 64.0D;

    /** 서버 → 클라 동기화: attack 애니메이션을 재생할 남은 틱 (0 이면 미재생). */
    private static final EntityDataAccessor<Integer> DATA_ATTACK_TICKS =
            SynchedEntityData.defineId(SporeLord.class, EntityDataSerializers.INT);

    public SporeLord(EntityType<? extends SporeLord> type, Level level) {
        super(type, level);
        this.setPersistenceRequired();
        this.setCanPickUpLoot(false);
        this.xpReward = 120;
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
                .add(Attributes.MOVEMENT_SPEED, 0.26D)
                .add(Attributes.FOLLOW_RANGE, FOLLOW)
                .add(Attributes.ATTACK_KNOCKBACK, 2.0D)
                .add(Attributes.STEP_HEIGHT, 1.5D);
    }

    @Override
    protected void registerGoals() {
        this.goalSelector.addGoal(1, new FloatGoal(this));
        this.goalSelector.addGoal(2, new MeleeGoal(this));
        this.goalSelector.addGoal(5, new LookAtPlayerGoal(this, Player.class, 32.0F));
        this.goalSelector.addGoal(6, new RandomLookAroundGoal(this));
        // ★ 보스 타겟은 Player 하나뿐 — 소환수·다른 몬스터를 절대 타겟하지 않는다.
        //   ① mustSee=false (LOS 로 막히지 않게) · ② mustSee=true (평소 시야 기반) 이중 등록 + ensureAggro() 직접 확정.
        this.targetSelector.addGoal(1, new NearestAttackableTargetGoal<>(this, Player.class, false));
        this.targetSelector.addGoal(2, new NearestAttackableTargetGoal<>(this, Player.class, true));
    }

    @Override
    protected void defineSynchedData(SynchedEntityData.Builder builder) {
        super.defineSynchedData(builder);
        builder.define(DATA_ATTACK_TICKS, 0);
    }

    public int getAttackTicks() {
        try {
            Integer v = this.entityData.get(DATA_ATTACK_TICKS);
            return v == null ? 0 : v;
        } catch (Throwable ignored) {
            return 0;
        }
    }

    /**
     * 대검 휘두르기(attack) 모션을 확실히 재생한다.
     *  · 두 겹으로 보장: ① 동기화 데이터(DATA_ATTACK_TICKS) — 클라 상태 함수가 attack 를 붙든다.
     *                    ② GeckoLib triggerable("attack") — 서버가 클라로 트리거 패킷을 보낸다.
     *  · KubeJS 보스 스크립트가 패턴 전조 시작마다 boss.playAttackAnim() 으로 부른다.
     */
    public void playAttackAnim() {
        this.playAttackAnim(ATTACK_ANIM_TICKS);
    }

    public void playAttackAnim(int ticks) {
        int t = Math.max(1, Math.min(200, ticks));
        if (!this.level().isClientSide) {
            try { this.entityData.set(DATA_ATTACK_TICKS, t); } catch (Throwable ignored) {}
        }
        try { this.triggerAnim("main", "attack"); } catch (Throwable ignored) {}
    }

    @Override
    public void registerControllers(AnimatableManager.ControllerRegistrar controllers) {
        controllers.add(new AnimationController<>(this, "main", 4, SporeLord::lordAnimState)
                .triggerableAnim("attack", ATTACK)
                .receiveTriggeredAnimations());
    }

    /**
     * 보스 상태 함수 — triggered(공격 모션) 재생 중에는 CONTINUE 만 돌려줘 끝까지 재생한다.
     * 그 외에는 attack 타이머(동기화 데이터) → hurt → walk → idle 순으로 고른다.
     */
    private static <T extends SporeLord> PlayState lordAnimState(AnimationState<T> state) {
        T m = state.getAnimatable();
        if (m.isDeadOrDying()) return state.setAndContinue(DEATH);
        if (state.getController().isPlayingTriggeredAnimation()) return PlayState.CONTINUE;
        if (m.getAttackTicks() > 0) return state.setAndContinue(ATTACK);
        if (m.hurtTime > 0) return state.setAndContinue(HURT);
        if (state.isMoving()) return state.setAndContinue(WALK);
        return state.setAndContinue(IDLE);
    }

    @Override
    public void tick() {
        super.tick();
        if (!this.level().isClientSide) {
            if (this.tickCount < 20 || this.tickCount % 5 == 0) {
                this.ensureAggro();
            }
            int at = this.getAttackTicks();
            if (at > 0) {
                try { this.entityData.set(DATA_ATTACK_TICKS, at - 1); } catch (Throwable ignored) {}
            }
        }
    }

    // ── ② 조건과 무관한 타겟 확정 — 보이는 서바이벌 플레이어를 반드시 추격한다 ──
    private void ensureAggro() {
        try {
            if (!(this.level() instanceof ServerLevel sl)) return;
            LivingEntity cur = this.getTarget();
            if (cur instanceof Player cp && isValidPrey(cp) && this.distanceToSqr(cp) <= FOLLOW * FOLLOW) {
                return;
            }
            Player best = null;
            double bestD = Double.MAX_VALUE;
            for (ServerPlayer sp : sl.players()) {
                if (!isValidPrey(sp)) continue;
                double d = this.distanceToSqr(sp);
                if (d < bestD) { bestD = d; best = sp; }
            }
            if (best != null) {
                if (this.getTarget() != best) this.setTarget(best);
            } else if (cur != null) {
                this.setTarget(null);
            }
        } catch (Throwable ignored) {}
    }

    private static boolean isValidPrey(LivingEntity e) {
        if (!(e instanceof Player p)) return false;
        // 도적 「연막」 은신(Invisibility) 중에는 보스가 대상을 잃는다 — 타격해 은신이 깨지면 다시 추격.
        return p.isAlive() && !p.isSpectator() && !p.isCreative() && !p.isInvulnerable() && !p.isInvisible();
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

    /** 타겟 판정 — Player 이하(생존·비관전)면 된다. 바닐라 canBeSeenAsEnemy(무적 ability·평화 난이도) 의존 제거. */
    @Override
    public boolean canAttack(LivingEntity target) {
        return isValidPrey(target);
    }

    @Override
    public boolean canAttack(LivingEntity target, TargetingConditions conditions) {
        return target instanceof Player && isValidPrey(target) && super.canAttack(target, conditions);
    }

    /** 1.21.1 히트박스 AABB 교차 대신 실제 거리(사거리) 판정 — 거대 보스가 상대를 때릴 수 있게. */
    @Override
    public boolean isWithinMeleeAttackRange(LivingEntity target) {
        return target != null && isValidPrey(target) && this.distanceToSqr(target) <= (MELEE_REACH + 1.0D) * (MELEE_REACH + 1.0D);
    }

    /** 전조 시작 — 대검을 치켜드는 소리 + 공격 모션. */
    protected void playMeleeWindup() {
        SoundEvent s = ModSounds.BOSS_SWING.get();
        if (s != null) this.playSound(s, 1.35F, 0.82F + this.random.nextFloat() * 0.08F);
        this.playAttackAnim(ATTACK_ANIM_TICKS);
    }

    /** 타격 순간 — 묵직한 충격음. */
    protected void playMeleeImpact() {
        SoundEvent s = ModSounds.COMBAT_HIT_CRIT.get();
        if (s == null) s = ModSounds.LORD_ATTACK.get();
        if (s != null) this.playSound(s, 1.1F, 0.72F + this.random.nextFloat() * 0.08F);
    }

    @Override
    public boolean doHurtTarget(Entity target) {
        if (!(target instanceof Player)) return false;
        boolean hit = super.doHurtTarget(target);
        if (hit) {
            // 타격 순간에는 애니메이션을 다시 시작하지 않는다(전조부터 이어지는 베기 궤적 유지).
            playMeleeImpact();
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

    /**
     * 보스 근접 전투 — 추격(MoveControl 직진) → 사거리 진입 → 0.6초 전조 → 타격 → 후딜.
     * 경로 탐색·히트박스 교차에 전혀 의존하지 않는다.
     */
    public static final class MeleeGoal extends Goal {
        private final SporeLord boss;
        private int cooldown;
        private int windup;

        public MeleeGoal(SporeLord boss) {
            this.boss = boss;
            this.setFlags(EnumSet.of(Goal.Flag.MOVE, Goal.Flag.LOOK));
        }

        @Override
        public boolean canUse() {
            LivingEntity t = this.boss.getTarget();
            return t != null && isValidPrey(t) && this.boss.distanceToSqr(t) <= FOLLOW * FOLLOW + 64.0D;
        }

        @Override
        public boolean canContinueToUse() {
            return canUse();
        }

        @Override
        public void start() {
            this.cooldown = 8;
            this.windup = 0;
            this.boss.setAggressive(true);
        }

        @Override
        public void stop() {
            this.windup = 0;
            this.boss.setAggressive(false);
            this.boss.setSpeed(0.0F);
        }

        @Override
        public boolean requiresUpdateEveryTick() {
            return true;
        }

        @Override
        public void tick() {
            LivingEntity t = this.boss.getTarget();
            if (t == null || !t.isAlive()) return;
            this.boss.getLookControl().setLookAt(t, 40.0F, 40.0F);
            double dx = t.getX() - this.boss.getX();
            double dz = t.getZ() - this.boss.getZ();
            double dist = Math.sqrt(dx * dx + dz * dz);

            if (this.windup > 0) {
                // 전조 — 제자리에서 방향만 고정(대검 치켜들기). 여기서 거리를 벌리면 빗나간다.
                this.windup--;
                this.boss.setSpeed(0.0F);
                this.faceTarget(t, dx, dz);
                if (this.windup == 0) this.strike(t);
                return;
            }
            if (this.cooldown > 0) this.cooldown--;

            if (dist > CHASE_STOP) {
                // 직접 추격 — MoveControl(회전 + setSpeed→zza). 경로 탐색 실패로 멈추는 일이 없다.
                this.boss.getMoveControl().setWantedPosition(t.getX(), t.getY(), t.getZ(), 1.0D);
                return;
            }

            // 사거리 안 — 정지 후 회전
            this.boss.setSpeed(0.0F);
            this.faceTarget(t, dx, dz);
            if (this.cooldown <= 0 && dist <= MELEE_REACH && this.boss.hasLineOfSight(t)) {
                this.windup = WINDUP_TICKS;
                this.cooldown = WINDUP_TICKS + ATTACK_COOLDOWN_TICKS;
                this.boss.playMeleeWindup();
            }
        }

        private void faceTarget(LivingEntity t, double dx, double dz) {
            float yaw = (float) (Math.toDegrees(Math.atan2(dz, dx)) - 90.0D);
            this.boss.setYRot(yaw);
            this.boss.yBodyRot = yaw;
            this.boss.yHeadRot = yaw;
        }

        private void strike(LivingEntity t) {
            if (t == null || !t.isAlive() || !isValidPrey(t)) return;
            double d2 = this.boss.distanceToSqr(t);
            double lim = MELEE_REACH + 1.8D;   // 전조 중 살짝 물러나도 맞는 여유 — 그보다 멀면 빗나감
            if (d2 <= lim * lim) {
                this.boss.swing(net.minecraft.world.InteractionHand.MAIN_HAND);
                this.boss.doHurtTarget(t);
            } else {
                // 헛스윙 — 후딜만 남는다
                this.boss.playSound(ModSounds.LORD_STEP.get(), 0.8F, 1.2F);
            }
        }
    }
}
