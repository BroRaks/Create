package com.raks.mobs.combat;

import com.raks.mobs.RaksMobs;
import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.state.BlockState;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.event.entity.player.PlayerInteractEvent;
import net.neoforged.neoforge.event.level.BlockEvent;

/**
 * RRPG(·보스 차원) 풀떼기 통과 공격 — 서버 측 안전망.
 *  · 같은 차원의 비고형 식생(잔디·고사리·꽃·덩굴 등)은 좌클릭·파괴 이벤트를 취소해 부서지지 않게 한다.
 *  · 클라 픽 보정(RrpgGrassPass.adjustPick)으로 이미 풀은 픽에서 제외되지만,
 *    홀드 클릭·다른 경로로 파괴 패킷이 와도 풀이 사라지지 않도록 이중으로 막는다.
 *  · 생활 월드는 아무것도 하지 않는다 (100% 바닐라).
 */
@EventBusSubscriber(modid = RaksMobs.MODID, bus = EventBusSubscriber.Bus.GAME)
public final class RrpgGrassPassEvents {
    private RrpgGrassPassEvents() {}

    @SubscribeEvent
    public static void onLeftClickBlock(PlayerInteractEvent.LeftClickBlock event) {
        try {
            if (event == null) return;
            Level level = event.getLevel();
            if (level == null || !RrpgGrassPass.isRrpgDim(level)) return;
            BlockPos pos = event.getPos();
            BlockState st = level.getBlockState(pos);
            if (!RrpgGrassPass.isSoftVegetation(level, pos, st)) return;
            Player p = event.getEntity();
            if (p != null && p.isCreative()) return; // 크리에이티브 파괴는 허용
            event.setCanceled(true);
        } catch (Throwable ignored) {}
    }

    @SubscribeEvent
    public static void onBreak(BlockEvent.BreakEvent event) {
        try {
            if (event == null) return;
            Level level = event.getLevel() instanceof Level l ? l : null;
            if (level == null || !RrpgGrassPass.isRrpgDim(level)) return;
            BlockPos pos = event.getPos();
            BlockState st = event.getState();
            if (!RrpgGrassPass.isSoftVegetation(level, pos, st)) return;
            Player p = event.getPlayer();
            if (p != null && p.isCreative()) return;
            event.setCanceled(true);
        } catch (Throwable ignored) {}
    }
}
