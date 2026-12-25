package com.raks.mobs.entity;

import com.raks.mobs.ModSounds;
import net.minecraft.network.syncher.EntityDataAccessor;
import net.minecraft.network.syncher.EntityDataSerializers;
import net.minecraft.network.syncher.SynchedEntityData;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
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
import net.minecraft.world.entity.projectile.DragonFireball;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.Vec3;
import software.bernie.geckolib.animation.AnimatableManager;
import software.bernie.geckolib.animation.AnimationController;
import software.bernie.geckolib.animation.AnimationState;
import software.bernie.geckolib.animation.PlayState;

import java.util.EnumSet;

/**
 * 삼두 흑요석 드래곤 — GeckoLib 3두 흑요석 드래곤 v3 (55본 · 225큐브 · 1024px 텍스처 + 발광 glowmask).
 *
 *  · 2026-12-24: 보스방 포탈·월드 구조물 없이 OP 테스트 명령어(/드래곤 소환·제거·정보·포격)로만 소환한다.
 *    (kubejs/server_scripts/RpgDragonBoss_Server_v1.js)
 *  · MAX_HEALTH 30,000 (RaksMobs 에서 RangedAttribute 상한 확장) · ARMOR 10 · ATTACK_DAMAGE 45.
 *  · 넉백 완전 면역 (KNOCKBACK_RESISTANCE 1.0 + knockback() no-op) · 원거리 소멸 없음 (removeWhenFarAway=false).
 *  · 바닐라 드롭 0 (dropAllDeathLoot no-op · xpReward 0).
 *  · 타겟은 오직 Player.class — 소환수·다른 몬스터·중립 동물은 절대 공격하지 않는다.
 *  · 1페이즈: 근접(머리 3개가 앞으로 뻗는 14블록 사거리 물기 — 0.8초 전조 후 타격)
 *            + 포격(3두가 각각 흑요석 화염구 3발을 대상에게 발사 · 5초 쿨 · 6~48블록).
 *    두 패턴 모두 attack 모션을 triggerAnim("main","attack") 으로 재생하고,
 *    hurt / death 도 triggered 로 등록해 상태 함수가 triggered 재생 중에는 CONTINUE 만 돌려준다.
 *  · 모델 원점(가슴)이 몸통 중앙과 어긋나므로 클라 렌더러(TriObsidianDragonRenderer)가
 *    로컬 Z -5.5블록 이동시켜 머리 10.8블록 앞 ~ 꼬리 끝 10.8블록 뒤를 대칭으로 맞춘다.
 *  · 사운드는 sounds.json 34종 계약(기존 QA)을 유지하기 위해 기존 raks_mobs 사운드(보스 swing/slam · spore_lord · combat.hit_crit)를 재사용한다.
 */
public class TriObsidianDragon extends RakMob {
    /** 보통급 테스트 기본 체력 — KubeJS 보스 스크립트 없이 엔티티 자체 최대 체력. */
    public static final double MAX_HP = 30000.0D;
    /** 보스 중심 → 플레이어 중심 근접 사거리 (블록). 머리 3개가 몸통 중심에서 21.6블록 앞까지 뻗는다(×2 스케일). */
    public static final double MELEE_REACH = 26.0D;
    /** 이 거리 안으로 들어오면 추격을 멈추고 자리 잡고 회전 (머리가 대상 앞에 오는 거리). */
    public static final double CHASE_STOP = 22.0D;
    /** 물기 전조(틱) — 0.8초. */
    public static final int WINDUP_TICKS = 16;
    /** 전조 후 후딜(틱). */
    public static final int ATTACK_COOLDOWN_TICKS = 26;
    /** attack 모션 길이(2.8초 = 56틱). */
    public static final int ATTACK_ANIM_TICKS = 56;
    /** 포격 전조(틱) — 0.7초. */
    public static final int BARRAGE_WINDUP_TICKS = 14;
    /** 포격 쿨다운(틱) — 5초. */
    public static final int BARRAGE_COOLDOWN_TICKS = 100;
    /** 포격 중 attack 모션 길이(틱). */
    public static final int BARRAGE_ANIM_TICKS = 44;
    /** 포격 탄 수 = 머리 3개. */
    public static final int BARRAGE_BOLTS = 3;
    /** 포격 최소 사거리 (이보다 가까우면 근접 우선). */
    public static final double BARRAGE_MIN_RANGE = 12.0D;
    /** 포격 최대 사거리. */
    public static final double BARRAGE_MAX_RANGE = 64.0D;
    /** OP 테스트 소환 시 붙이는 태그. */
    public static final String TAG_DRAGON = "rrpg_dragon_boss";
    private static final double FOLLOW = 96.0D;

    /** 서버 → 클라 동기화: attack 애니메이션을 재생할 남은 틱 (0 이면 미재생). */
    private static final EntityDataAccessor<Integer> DATA_ATTACK_TICKS =
            SynchedEntityData.defineId(TriObsidianDragon.class, EntityDataSerializers.INT);

    /** 포격 쿨다운(틱) — 서버 전용. */
    private int barrageCd;

    public TriObsidianDragon(EntityType<? extends TriObsidianDragon> type, Level level) {
        super(type, level);
        this.setPersistenceRequired();
        this.setCanPickUpLoot(false);
        this.xpReward = 0;
    }

    @Override
    public float maxUpStep() {
        return 2.0F;
    }

    public static AttributeSupplier.Builder createAttributes() {
        return Mob.createMobAttributes()
                .add(Attributes.MAX_HEALTH, MAX_HP)
                .add(Attributes.ATTACK_DAMAGE, 45.0D)
                .add(Attributes.ARMOR, 10.0D)
                .add(Attributes.KNOCKBACK_RESISTANCE, 1.0D)
                .add(Attributes.MOVEMENT_SPEED, 0.28D)
                .add(Attributes.FOLLOW_RANGE, FOLLOW)
                .add(Attributes.ATTACK_KNOCKBACK, 3.0D)
                .add(Attributes.STEP_HEIGHT, 2.0D);
    }

    @Override
    protected void registerGoals() {
        this.goalSelector.addGoal(1, new FloatGoal(this));
        // 포격(2) → 근접(3): 포격 쿨다운 중에는 근접이 추격·물기를 맡는다.
        this.goalSelector.addGoal(2, new BarrageGoal(this));
        this.goalSelector.addGoal(3, new MeleeGoal(this));
        this.goalSelector.addGoal(6, new LookAtPlayerGoal(this, Player.class, 32.0F));
        this.goalSelector.addGoal(7, new RandomLookAroundGoal(this));
        // ★ 타겟은 Player 하나뿐 — 소환수·다른 몬스터를 절대 타겟하지 않는다.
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

    /** 포격 쿨다운(틱) — /드래곤 정보 표시용. */
    public int getBarrageCooldown() {
        return this.barrageCd;
    }

    // ── 트리거 애니메이션 (attack · hurt · death) ──────────────────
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
        controllers.add(new AnimationController<>(this, "main", 4, TriObsidianDragon::dragonAnimState)
                .triggerableAnim("attack", ATTACK)
                .triggerableAnim("hurt", HURT)
                .triggerableAnim("death", DEATH)
                .receiveTriggeredAnimations());
    }

    /**
     * 상태 함수 — triggered(attack · hurt · death) 재생 중에는 CONTINUE 만 돌려줘 끝까지 재생한다.
     * 그 외에는 attack 타이머(동기화 데이터) → hurt → walk → idle 순.
     */
    private static <T extends TriObsidianDragon> PlayState dragonAnimState(AnimationState<T> state) {
        T m = state.getAnimatable();
        if (state.getController().isPlayingTriggeredAnimation()) return PlayState.CONTINUE;
        if (m.isDeadOrDying()) return state.setAndContinue(DEATH);
        if (m.getAttackTicks() > 0) return state.setAndContinue(ATTACK);
        if (m.hurtTime > 0) return state.setAndContinue(HURT);
        if (state.isMoving()) return state.setAndContinue(WALK);
        return state.setAndContinue(IDLE);
    }

    @Override
    public void die(DamageSource source) {
        super.die(source);
        try { this.triggerAnim("main", "death"); } catch (Throwable ignored) {}
    }

    @Override
    public boolean hurt(DamageSource source, float amount) {
        boolean hit = super.hurt(source, amount);
        if (hit && !this.level().isClientSide && !this.isDeadOrDying() && this.getAttackTicks() <= 0) {
            // 공격 모션 중에는 피격 모션으로 끊지 않는다. 그 외에는 짧은 hurt(0.6초) 모션을 끝까지 재생.
            try { this.triggerAnim("main", "hurt"); } catch (Throwable ignored) {}
        }
        return hit;
    }

    @Override
    public void tick() {
        super.tick();
        if (!this.level().isClientSide) {
            if (this.barrageCd > 0) this.barrageCd--;
            if (this.tickCount < 20 || this.tickCount % 5 == 0) {
                this.ensureAggro();
            }
            int at = this.getAttackTicks();
            if (at > 0) {
                try { this.entityData.set(DATA_ATTACK_TICKS, at - 1); } catch (Throwable ignored) {}
            }
        }
    }

    // ── 조건과 무관한 타겟 확정 — 보이는 서바이벌 플레이어를 반드시 추격한다 ──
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

    // ── 넉백 완전 면역 ────────────────────────────────────────────
    @Override
    public void knockback(double strength, double x, double z) {
        // no-op — 삼두 흑요석 드래곤은 어떤 공격으로도 밀려나지 않는다.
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
        return isValidPrey(target);
    }

    @Override
    public boolean canAttack(LivingEntity target, TargetingConditions conditions) {
        return target instanceof Player && isValidPrey(target) && super.canAttack(target, conditions);
    }

    /** 모델 앞방향(-Z) 수평 단위 벡터. */
    private Vec3 forwardVec() {
        double yaw = Math.toRadians(this.getYRot());
        return new Vec3(-Math.sin(yaw), 0.0D, Math.cos(yaw));
    }

    /** 전방 150° 콘 + 몸통 바로 옆(5블록) 판정 — 거대 몸통 뒤쪽까지 맞지 않게. */
    private boolean inStrikeCone(LivingEntity target, double reach) {
        double dx = target.getX() - this.getX();
        double dz = target.getZ() - this.getZ();
        double dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > reach) return false;
        if (Math.abs(target.getY() - this.getY()) > 14.0D) return false;
        if (dist <= 10.0D) return true;
        Vec3 f = forwardVec();
        double dot = (dx * f.x + dz * f.z) / dist;
        return dot >= 0.25D;
    }

    /** 1.21.1 히트박스 AABB 교차 대신 실제 거리 + 전방 콘 판정. */
    @Override
    public boolean isWithinMeleeAttackRange(LivingEntity target) {
        return target != null && isValidPrey(target) && inStrikeCone(target, MELEE_REACH + 1.0D);
    }

    /** 근접 전조 — 3두가 목을 젖히는 소리 + 공격 모션. */
    protected void playMeleeWindup() {
        SoundEvent s = ModSounds.BOSS_SWING.get();
        if (s != null) this.playSound(s, 1.6F, 0.72F + this.random.nextFloat() * 0.08F);
        this.playAttackAnim(ATTACK_ANIM_TICKS);
    }

    /** 근접 타격 순간 — 묵직한 충격음. */
    protected void playMeleeImpact() {
        SoundEvent s = ModSounds.COMBAT_HIT_CRIT.get();
        if (s == null) s = ModSounds.LORD_ATTACK.get();
        if (s != null) this.playSound(s, 1.4F, 0.62F + this.random.nextFloat() * 0.08F);
    }

    @Override
    public boolean doHurtTarget(Entity target) {
        if (!(target instanceof Player)) return false;
        boolean hit = super.doHurtTarget(target);
        if (hit) {
            playMeleeImpact();
        }
        return hit;
    }

    // ── 포격 (1페이즈 원거리 패턴) ─────────────────────────────────
    /** 포격 전조 — 포효(낮은 slam) + 공격 모션. */
    public void playBarrageWindup() {
        SoundEvent s = ModSounds.BOSS_SLAM.get();
        if (s != null) this.playSound(s, 1.8F, 0.58F + this.random.nextFloat() * 0.06F);
        this.playAttackAnim(BARRAGE_ANIM_TICKS);
    }

    /**
     * 3두가 각각 흑요석 화염구(바닐라 DragonFireball — 지형 파괴 없음 · 보라 드래곤 숨결 + Instant Damage II)를 발사한다.
     * 서버 전용. 성공 시 true.
     */
    public boolean fireBarrage(LivingEntity target) {
        if (!(this.level() instanceof ServerLevel sl)) return false;
        if (target == null || !target.isAlive()) return false;
        Vec3 forward = this.forwardVec();
        Vec3 side = new Vec3(-forward.z, 0.0D, forward.x);
        // 머리 3개 위치(대략, ×2 스케일): 몸통 중심 + 앞 13 · 위 8.8블록, 좌우 ±4.4
        double baseX = this.getX() + forward.x * 13.0D;
        double baseY = this.getY() + 8.8D;
        double baseZ = this.getZ() + forward.z * 13.0D;
        Vec3 aim = new Vec3(target.getX(), target.getY() + target.getBbHeight() * 0.55D, target.getZ());
        int fired = 0;
        for (int i = 0; i < BARRAGE_BOLTS; i++) {
            double lateral = (i - 1) * 4.4D;
            double lift = (i == 1) ? 1.0D : 0.0D;
            Vec3 from = new Vec3(baseX + side.x * lateral, baseY + lift, baseZ + side.z * lateral);
            Vec3 dir = aim.subtract(from);
            if (dir.lengthSqr() < 1.0E-4D) continue;
            dir = dir.normalize();
            dir = dir.add(
                    (this.random.nextDouble() - 0.5D) * 0.06D,
                    (this.random.nextDouble() - 0.5D) * 0.04D,
                    (this.random.nextDouble() - 0.5D) * 0.06D).normalize();
            DragonFireball ball = new DragonFireball(sl, this, dir);
            ball.moveTo(from.x, from.y, from.z, this.getYRot(), this.getXRot());
            ball.accelerationPower = 0.11D;
            sl.addFreshEntity(ball);
            fired++;
        }
        if (fired > 0) {
            SoundEvent s = ModSounds.LORD_ATTACK.get();
            if (s != null) this.playSound(s, 1.6F, 0.55F);
            return true;
        }
        return false;
    }

    /** OP /드래곤 포격 — 즉시 전조 생략 없이 attack 모션 + 3발 포격. */
    public boolean forceBarrageAt(LivingEntity target) {
        if (!(this.level() instanceof ServerLevel)) return false;
        if (target == null || !target.isAlive()) return false;
        this.barrageCd = Math.max(this.barrageCd, BARRAGE_COOLDOWN_TICKS);
        this.playAttackAnim(BARRAGE_ANIM_TICKS);
        SoundEvent s = ModSounds.BOSS_SLAM.get();
        if (s != null) this.playSound(s, 1.8F, 0.58F);
        return this.fireBarrage(target);
    }

    @Override
    public boolean removeWhenFarAway(double distanceToClosestPlayer) {
        return false;
    }

    @Override
    public boolean fireImmune() {
        return true;
    }

    /** 바닐라 드롭 0 — 전리품 테이블·장비 드롭·경험치 구체 없음. */
    @Override
    protected void dropAllDeathLoot(ServerLevel level, DamageSource source) {
        // no-op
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
        return 2.4F;
    }

    @Override
    public float getVoicePitch() {
        return 0.72F;
    }

    // ══════════════════════════════════════════════════════════════
    //  포격 골 — 대상이 6~48블록 거리이고 쿨다운이 끝났을 때 0.7초 전조 후 3발 발사.
    // ══════════════════════════════════════════════════════════════
    public static final class BarrageGoal extends Goal {
        private final TriObsidianDragon dragon;
        private int windup;
        private LivingEntity aimTarget;

        public BarrageGoal(TriObsidianDragon dragon) {
            this.dragon = dragon;
            this.setFlags(EnumSet.of(Goal.Flag.MOVE, Goal.Flag.LOOK));
        }

        @Override
        public boolean canUse() {
            LivingEntity t = this.dragon.getTarget();
            if (t == null || !isValidPrey(t)) return false;
            if (this.dragon.barrageCd > 0) return false;
            double d2 = this.dragon.distanceToSqr(t);
            if (d2 < BARRAGE_MIN_RANGE * BARRAGE_MIN_RANGE || d2 > BARRAGE_MAX_RANGE * BARRAGE_MAX_RANGE) return false;
            return this.dragon.hasLineOfSight(t);
        }

        @Override
        public boolean canContinueToUse() {
            return this.windup > 0 && this.aimTarget != null && this.aimTarget.isAlive();
        }

        @Override
        public void start() {
            this.aimTarget = this.dragon.getTarget();
            this.windup = BARRAGE_WINDUP_TICKS;
            this.dragon.setSpeed(0.0F);
            this.dragon.playBarrageWindup();
        }

        @Override
        public void stop() {
            this.windup = 0;
            this.aimTarget = null;
            this.dragon.setSpeed(0.0F);
        }

        @Override
        public boolean requiresUpdateEveryTick() {
            return true;
        }

        @Override
        public void tick() {
            LivingEntity t = this.aimTarget;
            if (t == null || !t.isAlive()) return;
            this.dragon.getLookControl().setLookAt(t, 40.0F, 40.0F);
            double dx = t.getX() - this.dragon.getX();
            double dz = t.getZ() - this.dragon.getZ();
            float yaw = (float) (Math.toDegrees(Math.atan2(dz, dx)) - 90.0D);
            this.dragon.setYRot(yaw);
            this.dragon.yBodyRot = yaw;
            this.dragon.yHeadRot = yaw;
            this.dragon.setSpeed(0.0F);
            this.windup--;
            if (this.windup == 0) {
                if (this.dragon.fireBarrage(t)) {
                    this.dragon.barrageCd = BARRAGE_COOLDOWN_TICKS;
                }
            }
        }
    }

    // ══════════════════════════════════════════════════════════════
    //  근접 골 — 추격(MoveControl 직진) → 11블록 정지 → 0.8초 전조 → 타격 → 후딜.
    // ══════════════════════════════════════════════════════════════
    public static final class MeleeGoal extends Goal {
        private final TriObsidianDragon dragon;
        private int cooldown;
        private int windup;

        public MeleeGoal(TriObsidianDragon dragon) {
            this.dragon = dragon;
            this.setFlags(EnumSet.of(Goal.Flag.MOVE, Goal.Flag.LOOK));
        }

        @Override
        public boolean canUse() {
            LivingEntity t = this.dragon.getTarget();
            return t != null && isValidPrey(t) && this.dragon.distanceToSqr(t) <= FOLLOW * FOLLOW + 64.0D;
        }

        @Override
        public boolean canContinueToUse() {
            return canUse();
        }

        @Override
        public void start() {
            this.cooldown = 8;
            this.windup = 0;
            this.dragon.setAggressive(true);
        }

        @Override
        public void stop() {
            this.windup = 0;
            this.dragon.setAggressive(false);
            this.dragon.setSpeed(0.0F);
        }

        @Override
        public boolean requiresUpdateEveryTick() {
            return true;
        }

        @Override
        public void tick() {
            LivingEntity t = this.dragon.getTarget();
            if (t == null || !t.isAlive()) return;
            this.dragon.getLookControl().setLookAt(t, 40.0F, 40.0F);
            double dx = t.getX() - this.dragon.getX();
            double dz = t.getZ() - this.dragon.getZ();
            double dist = Math.sqrt(dx * dx + dz * dz);

            if (this.windup > 0) {
                // 전조 — 제자리에서 방향만 고정. 여기서 거리를 벌리면 빗나간다.
                this.windup--;
                this.dragon.setSpeed(0.0F);
                this.faceTarget(dx, dz);
                if (this.windup == 0) this.strike(t);
                return;
            }
            if (this.cooldown > 0) this.cooldown--;

            if (dist > CHASE_STOP) {
                this.dragon.getMoveControl().setWantedPosition(t.getX(), t.getY(), t.getZ(), 1.0D);
                return;
            }

            this.dragon.setSpeed(0.0F);
            this.faceTarget(dx, dz);
            if (this.cooldown <= 0 && dist <= MELEE_REACH && this.dragon.inStrikeCone(t, MELEE_REACH) && this.dragon.hasLineOfSight(t)) {
                this.windup = WINDUP_TICKS;
                this.cooldown = WINDUP_TICKS + ATTACK_COOLDOWN_TICKS;
                this.dragon.playMeleeWindup();
            }
        }

        private void faceTarget(double dx, double dz) {
            float yaw = (float) (Math.toDegrees(Math.atan2(dz, dx)) - 90.0D);
            this.dragon.setYRot(yaw);
            this.dragon.yBodyRot = yaw;
            this.dragon.yHeadRot = yaw;
        }

        private void strike(LivingEntity t) {
            if (t == null || !t.isAlive() || !isValidPrey(t)) return;
            if (this.dragon.inStrikeCone(t, MELEE_REACH + 2.0D)) {
                this.dragon.swing(net.minecraft.world.InteractionHand.MAIN_HAND);
                this.dragon.doHurtTarget(t);
            } else {
                // 헛스윙 — 후딜만 남는다
                SoundEvent s = ModSounds.LORD_STEP.get();
                if (s != null) this.dragon.playSound(s, 0.9F, 0.8F);
            }
        }
    }
}
