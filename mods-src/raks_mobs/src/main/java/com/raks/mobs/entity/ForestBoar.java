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

/** 숲 멧돼지 — 돌진형 야수. 거리를 벌리면 몸을 웅크렸다가 곧장 들이받는다. */
public class ForestBoar extends RakMob {
    public ForestBoar(EntityType<? extends ForestBoar> type, Level level) {
        super(type, level);
    }

    public static AttributeSupplier.Builder createAttributes() {
        return Mob.createMobAttributes()
                .add(Attributes.MAX_HEALTH, 60.0D)
                .add(Attributes.ATTACK_DAMAGE, 9.0D)
                .add(Attributes.ARMOR, 1.0D)
                .add(Attributes.KNOCKBACK_RESISTANCE, 0.2D)
                .add(Attributes.MOVEMENT_SPEED, 0.30D)
                .add(Attributes.FOLLOW_RANGE, 32.0D)
                .add(Attributes.ATTACK_KNOCKBACK, 1.2D);
    }

    @Override
    protected void registerGoals() {
        this.goalSelector.addGoal(1, new FloatGoal(this));
        this.goalSelector.addGoal(2, new BoarChargeGoal(this));
        this.goalSelector.addGoal(3, new MeleeAttackGoal(this, 1.2D, true));
        this.goalSelector.addGoal(5, new WaterAvoidingRandomStrollGoal(this, 1.0D));
        this.goalSelector.addGoal(6, new LookAtPlayerGoal(this, Player.class, 10.0F));
        this.goalSelector.addGoal(7, new RandomLookAroundGoal(this));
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
        boolean hit = super.doHurtTarget(target);
        if (hit) {
            playAttackSound();
            this.triggerAnim("main", "attack");
        }
        return hit;
    }

    @Override
    protected SoundEvent getAmbientSound() {
        return ModSounds.BOAR_AMBIENT.get();
    }

    @Override
    protected SoundEvent getHurtSound(DamageSource source) {
        return ModSounds.BOAR_HURT.get();
    }

    @Override
    protected SoundEvent getDeathSound() {
        return ModSounds.BOAR_DEATH.get();
    }

    @Override
    protected SoundEvent stepSound() {
        return ModSounds.BOAR_STEP.get();
    }

    @Override
    protected SoundEvent attackSound() {
        return ModSounds.BOAR_ATTACK.get();
    }

    @Override
    protected float getSoundVolume() {
        return 1.2F;
    }

    /** 웅크림(12틱) → 돌진(26틱). 돌진 중 닿은 플레이어에게 피해. 쿨타임 60틱. */
    static class BoarChargeGoal extends Goal {
        private static final int WINDUP_TICKS = 12;
        private static final int CHARGE_TICKS = 26;
        private static final int COOLDOWN_TICKS = 60;
        private final ForestBoar boar;
        private int windup;
        private int chargeTicks;
        private int cooldown;
        private int hitCooldown;
        private Vec3 dir = Vec3.ZERO;

        BoarChargeGoal(ForestBoar boar) {
            this.boar = boar;
        }

        @Override
        public boolean canUse() {
            if (cooldown > 0) return false;
            LivingEntity t = boar.getTarget();
            if (t == null || !t.isAlive()) return false;
            double d = boar.distanceToSqr(t);
            return d >= 9.0D && d <= 15.0D * 15.0D && boar.onGround() && boar.hasLineOfSight(t);
        }

        @Override
        public boolean canContinueToUse() {
            return windup > 0 || chargeTicks > 0;
        }

        @Override
        public void start() {
            windup = WINDUP_TICKS;
            chargeTicks = 0;
            boar.getNavigation().stop();
            LivingEntity t = boar.getTarget();
            if (t != null) faceAndAim(t);
            boar.triggerAnim("main", "attack");
        }

        @Override
        public void stop() {
            windup = 0;
            chargeTicks = 0;
            cooldown = COOLDOWN_TICKS;
        }

        @Override
        public void tick() {
            if (cooldown > 0) cooldown--;
            if (hitCooldown > 0) hitCooldown--;
            LivingEntity t = boar.getTarget();
            if (t == null || !t.isAlive()) {
                windup = 0;
                chargeTicks = 0;
                return;
            }
            if (windup > 0) {
                windup--;
                faceAndAim(t);
                boar.setDeltaMovement(0.0D, boar.getDeltaMovement().y, 0.0D);
                if (windup == 0) {
                    chargeTicks = CHARGE_TICKS;
                    boar.playAttackSound();
                }
                return;
            }
            if (chargeTicks > 0) {
                chargeTicks--;
                boar.getNavigation().stop();
                boar.setDeltaMovement(dir.x * 0.62D, boar.getDeltaMovement().y, dir.z * 0.62D);
                boar.getLookControl().setLookAt(t, 40.0F, 40.0F);
                if (hitCooldown <= 0) {
                    for (Player p : boar.level().getEntitiesOfClass(Player.class,
                            boar.getBoundingBox().inflate(0.55D, 0.3D, 0.55D), Player::isAlive)) {
                        if (p == boar.getTarget() || p.isCreative() || p.isSpectator()) continue;
                        boar.doHurtTarget(p);
                        hitCooldown = 20;
                        chargeTicks = 0;
                        break;
                    }
                }
                if (boar.horizontalCollision && chargeTicks > 4) {
                    chargeTicks = 4;
                }
            }
        }

        private void faceAndAim(LivingEntity t) {
            double dx = t.getX() - boar.getX();
            double dz = t.getZ() - boar.getZ();
            double len = Math.sqrt(dx * dx + dz * dz);
            if (len > 1.0E-4D) {
                dir = new Vec3(dx / len, 0.0D, dz / len);
                float yaw = (float) (Math.atan2(dz, dx) * (180.0D / Math.PI)) - 90.0F;
                boar.setYRot(yaw);
                boar.yBodyRot = yaw;
                boar.getLookControl().setLookAt(t, 40.0F, 40.0F);
            }
        }
    }
}
