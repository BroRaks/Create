package com.raks.mobs.entity;

import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.ai.goal.Goal;

import java.util.EnumSet;

/**
 * 포자쟁이(붉은 · 갈색) 공격 모션 + 판정 정상화 (2026-12-25 형락님 제보).
 *
 *  · 기존: 바닐라 MeleeAttackGoal 이 사거리 안에 들어오자마자 doHurtTarget → 모션이 보이기도 전에 무조건 데미지.
 *  · 신규: 사거리 진입 → attack 트리거 애니메이션 재생(0.5초 치켜듦 → 0.625초 내려침)
 *          → 임팩트 프레임(0.6초 = 12틱)에 그 시점에서도 사거리 안에 있는 대상에게만 데미지(휘두르는 동안 벗어나면 헛스윙).
 *  · 붉은 포자쟁이는 검(rightarm + sword) 휘두르기, 갈색은 팔 휘두르기(같은 attack 애니 — 모델에 검 본이 없음).
 */
public final class SporelingAttackGoal extends Goal {
    /** 치켜듦 → 내려침 임팩트까지 (attack 애니 0.5s → 0.625s 구간의 임팩트 프레임 = 12틱). */
    public static final int WINDUP_TICKS = 12;
    /** attack 애니메이션 길이 1.5초 = 30틱. */
    public static final int ATTACK_ANIM_TICKS = 30;
    /** 임팩트 후 다음 휘두르기까지 여유 (틱). */
    public static final int ATTACK_COOLDOWN_TICKS = 10;
    /** 추격 · 타겟 유지 반경 (블록). */
    private static final double CHASE_RANGE = 32.0D;

    private final RakMob mob;
    private final double speed;
    private final double reach;
    private int windup;
    private int animTicks;
    private int cooldown;
    private int pathTick;
    private LivingEntity struck;

    public SporelingAttackGoal(RakMob mob, double speed, double reach) {
        this.mob = mob;
        this.speed = speed;
        this.reach = Math.max(1.2D, reach);
        this.setFlags(EnumSet.of(Flag.MOVE, Flag.LOOK));
    }

    private boolean valid(LivingEntity t) {
        if (t == null || t == this.mob || !t.isAlive()) return false;
        if (t instanceof net.minecraft.world.entity.player.Player p && (p.isCreative() || p.isSpectator())) return false;
        return this.mob.canAttack(t);
    }

    @Override
    public boolean canUse() {
        LivingEntity t = this.mob.getTarget();
        if (!valid(t)) return false;
        return this.mob.distanceToSqr(t) <= CHASE_RANGE * CHASE_RANGE;
    }

    @Override
    public boolean canContinueToUse() {
        LivingEntity t = this.mob.getTarget();
        if (!valid(t)) return false;
        return this.mob.distanceToSqr(t) <= (CHASE_RANGE + 8.0D) * (CHASE_RANGE + 8.0D);
    }

    @Override
    public void start() {
        this.windup = 0;
        this.animTicks = 0;
        this.cooldown = 0;
        this.pathTick = 0;
        this.struck = null;
    }

    @Override
    public void stop() {
        this.windup = 0;
        this.struck = null;
        this.mob.getNavigation().stop();
    }

    @Override
    public boolean requiresUpdateEveryTick() {
        return true;
    }

    @Override
    public void tick() {
        LivingEntity t = this.mob.getTarget();
        if (t == null) return;
        if (this.animTicks > 0) this.animTicks--;
        if (this.cooldown > 0) this.cooldown--;
        double dist = Math.sqrt(this.mob.distanceToSqr(t));
        this.mob.getLookControl().setLookAt(t, 30.0F, 30.0F);

        // ── 휘두르는 중 — 선딜(치켜듦) → 임팩트 프레임에 판정 ──
        if (this.windup > 0) {
            this.mob.getNavigation().stop();
            this.windup--;
            if (this.windup == 0) this.impact(t);
            return;
        }

        // ── 사거리 진입 → 모션 시작 ──
        if (dist <= this.reach && this.cooldown <= 0 && this.animTicks <= 0 && this.mob.hasLineOfSight(t)) {
            this.startSwing(t);
            return;
        }

        // ── 접근 — 사거리 바로 앞까지 붙는다 ──
        if (dist > this.reach * 0.80D) {
            if (--this.pathTick <= 0) {
                this.pathTick = 4;
                this.mob.getNavigation().moveTo(t, this.speed);
            }
        } else {
            this.mob.getNavigation().stop();
        }
    }

    private void startSwing(LivingEntity t) {
        this.windup = WINDUP_TICKS;
        this.animTicks = ATTACK_ANIM_TICKS;
        this.struck = t;
        this.mob.getNavigation().stop();
        this.mob.getLookControl().setLookAt(t, 30.0F, 30.0F);
        try {
            this.mob.triggerAnim("main", "attack");
        } catch (Throwable ignored) {}
        // 2026-12-25 형락님 — 전조(모션 시작) 순간의 사운드는 재생하지 않는다(이상한 소리 제거).
        //   실제 스윙/타격 순간(impact)에만 붉은=칼 베는 소리 · 갈색=맨손 타격음을 낸다.
    }

    /** 임팩트 프레임 — 그 순간에도 사거리 · 정면 안에 있는 대상에게만 데미지. */
    private void impact(LivingEntity fallback) {
        this.cooldown = ATTACK_COOLDOWN_TICKS;
        // 실제 타격 순간의 스윙 사운드 (Red=PLAYER_ATTACK_SWEEP · Brown=PLAYER_ATTACK_WEAK)
        try { this.mob.playAttackSound(); } catch (Throwable ignored) {}
        LivingEntity hit = (this.struck != null && this.struck.isAlive()) ? this.struck : fallback;
        this.struck = null;
        if (hit == null || !hit.isAlive()) return;
        double lim = this.reach + 0.45D;
        if (this.mob.distanceToSqr(hit) > lim * lim) return;      // 휘두르는 동안 벗어나면 헛스윙
        if (Math.abs(hit.getY() - this.mob.getY()) > 2.5D) return;
        double dx = hit.getX() - this.mob.getX();
        double dz = hit.getZ() - this.mob.getZ();
        double dl = Math.sqrt(dx * dx + dz * dz);
        if (dl > 0.35D) {
            double yaw = Math.toRadians(this.mob.getYRot());
            double fx = -Math.sin(yaw), fz = Math.cos(yaw);
            if ((dx * fx + dz * fz) / dl < -0.15D) return;        // 등 뒤는 안 맞는다
        }
        this.mob.doHurtTarget(hit);
    }
}
