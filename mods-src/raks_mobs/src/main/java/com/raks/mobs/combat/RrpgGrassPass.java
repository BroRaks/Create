package com.raks.mobs.combat;

import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.BushBlock;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.EntityHitResult;
import net.minecraft.world.phys.HitResult;
import net.minecraft.world.phys.Vec3;

/**
 * RRPG(·보스 차원) 전용 「풀떼기 통과 공격」 (2026-12-24).
 *
 *  kubejs:rrpg · kubejs:rrpg_boss 에서만 동작하고, 생활 월드(overworld·nether·end)는 100% 바닐라 그대로다.
 *
 *  · 잔디·고사리·꽃·덩굴 같은 비고형 식생(충돌 형상이 없는 BushBlock)을 좌클릭해도
 *    풀을 부수거나 칼질이 막히지 않고, 그대로 통과해 뒤에 있는 몹을 때리도록 한다.
 *  · 바닐라 GameRenderer.pick 은 "블록 히트가 엔티티 히트보다 가까우면 블록을 고른다" —
 *    그래서 풀 바로 뒤의 몹이 있어도 풀이 먼저 잡혀 풀이 부서지고 공격이 끊겼다.
 *    → 클라 픽을 고쳐 식생 블록이면 블록을 무시(MISS)하고, 사거리 안의 몹을 다시 레이캐스트해 고른다.
 *  · 서버 쪽에서는 같은 차원·같은 식생 블록의 파괴(LeftClickBlock · BreakEvent)를 취소해
 *    홀드 클릭으로도 풀이 부서지지 않게 막는다. (공격은 바닐라 스윙 패킷 → 기존 전투모션·FX 그대로)
 */
public final class RrpgGrassPass {
    private RrpgGrassPass() {}

    public static boolean isRrpgDim(Level level) {
        if (level == null) return false;
        try {
            String id = String.valueOf(level.dimension().location());
            return "kubejs:rrpg".equals(id) || "kubejs:rrpg_boss".equals(id);
        } catch (Throwable ignored) {
            return false;
        }
    }

    /**
     * 비고형 식생인가 — 잔디(short_grass·tall_grass)·고사리(fern·large_fern)·dead_bush·
     * 꽃류·덩굴·묘목·작물 등 BushBlock 이면서 충돌 형상이 비어 있는 블록.
     * (선인장·베리 덤불처럼 충돌 형상이 있는 것은 제외 — 정상적으로 막힌다.)
     */
    public static boolean isSoftVegetation(Level level, BlockPos pos, BlockState state) {
        if (level == null || pos == null || state == null) return false;
        if (state.isAir()) return false;
        try {
            Block b = state.getBlock();
            if (!(b instanceof BushBlock)) return false;
            return state.getCollisionShape(level, pos).isEmpty();
        } catch (Throwable ignored) {
            return false;
        }
    }

    /**
     * 클라 픽 보정 — 바닐라 pick 결과가 RRPG 차원의 비고형 식생 블록이면:
     *   ① 사거리 안에 몹이 있으면 그 몹(EntityHitResult)을 고르고
     *   ② 없으면 MISS 로 바꿔 좌클릭이 풀을 부수지 않고 그냥 공중 스윙(스윙 패킷 → 전투모션·FX)이 되게 한다.
     * 식생이 아니거나 다른 차원이면 원래 결과를 그대로 돌려준다.
     */
    public static HitResult adjustPick(Entity entity, double blockReach, double entityReach, float partialTicks, HitResult res) {
        try {
            if (!(res instanceof BlockHitResult bhr)) return res;
            if (bhr.getType() != HitResult.Type.BLOCK) return res;
            if (entity == null) return res;
            Level level = entity.level();
            if (!isRrpgDim(level)) return res;
            BlockPos pos = bhr.getBlockPos();
            BlockState st = level.getBlockState(pos);
            if (!isSoftVegetation(level, pos, st)) return res;
            // ① 풀 뒤의 몹을 다시 레이캐스트 (엔티티 사거리 기준 — 바닐라와 같은 조건)
            Vec3 from = entity.getEyePosition(partialTicks);
            Vec3 view = entity.getViewVector(partialTicks);
            double reach = Math.max(blockReach, entityReach);
            Vec3 to = from.add(view.x * reach, view.y * reach, view.z * reach);
            AABB box = entity.getBoundingBox().expandTowards(view.scale(reach)).inflate(1.0D);
            // 엔티티 판정은 바닐라와 같은 엔티티 사거리(entityReach · 기본 3.0)로 제한
            double entityReachSq = entityReach * entityReach;
            EntityHitResult ehr = net.minecraft.world.entity.projectile.ProjectileUtil.getEntityHitResult(
                    entity, from, to, box,
                    e -> e != entity && !e.isSpectator() && e.isPickable(), entityReachSq);
            if (ehr != null && ehr.getLocation().distanceToSqr(from) <= entityReachSq) return ehr;
            // ② 뒤에 몹이 없으면 MISS — 풀을 부수지 않고 공중 스윙
            return BlockHitResult.miss(bhr.getLocation(), bhr.getDirection(), pos);
        } catch (Throwable ignored) {
            return res;
        }
    }
}
