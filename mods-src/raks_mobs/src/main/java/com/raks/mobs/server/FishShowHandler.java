package com.raks.mobs.server;

import com.raks.mobs.RaksMobs;
import com.raks.mobs.fish.FishItems;
import com.raks.mobs.network.FishShowPayload;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.event.entity.player.PlayerInteractEvent;
import net.neoforged.neoforge.event.tick.ServerTickEvent;
import net.neoforged.neoforge.network.PacketDistributor;

import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.UUID;

/**
 * 🐟 물고기 양손 번쩍 자랑(show_off) — 서버 권위 상태·트리거.
 *
 *   · 트리거: 물고기(kubejs:fish_*)를 주손에 들고(스니킹 아님) 우클릭 → 6초(120틱) 자랑 시작.
 *     자랑 중 같은 물고기로 다시 우클릭하면 취소(연타로 인한 즉시 토글을 막으려 0.75초 뒤부터).
 *   · 자동 취소: 6초 경과 · 주손 물고기 변경/버리기/판매 · 피격(체력 감소) · 사망 · 차원 이동 · 접속 종료.
 *   · 동기화: raks_mobs:fish_showoff S2C (추적 중인 플레이어 + 본인).
 *     ticksLeft = 120(시작) … 0(종료).
 */
@EventBusSubscriber(modid = RaksMobs.MODID, bus = EventBusSubscriber.Bus.GAME)
public final class FishShowHandler {
    public static final int SHOW_TICKS = 120;      // 6초
    private static final int MIN_CANCEL_TICKS = 15; // 시작 직후 연타 취소 방지
    private static final int TOGGLE_GUARD_TICKS = 12;

    private static final class Active {
        long endTick;
        long startTick;
        ResourceKey<Level> dim;
        String base;
        float cm;
        float kg;
        int tier;
        float lastHealth;

        FishShowPayload payload(ServerPlayer sp, int ticksLeft) {
            return new FishShowPayload(sp.getId(), base, cm, kg, tier, ticksLeft);
        }
    }

    private static final Map<UUID, Active> ACTIVE = new HashMap<>();
    private static final Map<UUID, Long> LAST_TOGGLE = new HashMap<>();

    private FishShowHandler() {}

    @SubscribeEvent
    public static void onRightClick(PlayerInteractEvent.RightClickItem event) {
        try {
            if (event.getLevel() == null || event.getLevel().isClientSide()) return;
            if (event.getHand() != InteractionHand.MAIN_HAND) return;
            Player p = event.getEntity();
            if (!(p instanceof ServerPlayer sp)) return;
            if (sp.isSpectator() || sp.isDeadOrDying()) return;
            if (sp.isShiftKeyDown()) return; // 시프트 우클릭은 예약(자랑 아님)
            ItemStack stack = event.getItemStack();
            if (!FishItems.isFishItem(stack)) return;

            long now = sp.serverLevel().getGameTime();
            UUID id = sp.getUUID();
            Long last = LAST_TOGGLE.get(id);
            Active cur = ACTIVE.get(id);
            if (cur != null) {
                // 자랑 중 다시 우클릭 → 0.75초 지났으면 취소
                if (now - cur.startTick >= MIN_CANCEL_TICKS) {
                    stop(sp, id, cur, now);
                }
                return;
            }
            if (last != null && now - last < TOGGLE_GUARD_TICKS) return;

            String base = FishItems.baseOf(stack);
            if (!FishItems.known(base)) return;
            double cm = FishItems.sizeCmOf(stack);
            if (!(cm > 0.0)) cm = FishItems.worldLenOf(-1.0) * 100.0; // 크기 정보 없는 지급품 → 기본 60cm
            double kg = FishItems.weightKgOf(stack);

            Active a = new Active();
            a.startTick = now;
            a.endTick = now + SHOW_TICKS;
            a.dim = sp.serverLevel().dimension();
            a.base = base;
            a.cm = (float) cm;
            a.kg = (float) Math.max(0.0, kg);
            a.tier = FishItems.tierOf(stack);
            a.lastHealth = sp.getHealth();
            ACTIVE.put(id, a);
            LAST_TOGGLE.put(id, now);
            broadcast(sp, a, SHOW_TICKS);
        } catch (Throwable t) {
            RaksMobs.LOGGER.error("[raks_mobs] 물고기 자랑 트리거 오류", t);
        }
    }

    @SubscribeEvent
    public static void onServerTick(ServerTickEvent.Post event) {
        if (ACTIVE.isEmpty()) return;
        try {
            MinecraftServer server = event.getServer();
            if (server == null) return;
            Iterator<Map.Entry<UUID, Active>> it = ACTIVE.entrySet().iterator();
            while (it.hasNext()) {
                Map.Entry<UUID, Active> e = it.next();
                UUID id = e.getKey();
                Active a = e.getValue();
                ServerPlayer sp = server.getPlayerList().getPlayer(id);
                boolean cancel = false;
                long now = 0L;
                if (sp == null) {
                    cancel = true;
                } else {
                    now = sp.serverLevel().getGameTime();
                    ItemStack main = sp.getMainHandItem();
                    if (!FishItems.isFishItem(main)) cancel = true;
                    else if (!a.base.equals(FishItems.baseOf(main))) cancel = true;
                    else {
                        double cm = FishItems.sizeCmOf(main);
                        if (cm > 0.0 && Math.abs(cm - a.cm) > 0.01) cancel = true;
                    }
                    if (sp.isDeadOrDying() || sp.isSpectator()) cancel = true;
                    if (sp.serverLevel().dimension() != a.dim) cancel = true;
                    float hp = sp.getHealth();
                    if (hp < a.lastHealth - 0.001F) cancel = true;
                    else a.lastHealth = hp;
                    if (now >= a.endTick) cancel = true;
                }
                if (cancel) {
                    if (sp != null) broadcast(sp, a, 0);
                    it.remove();
                }
            }
        } catch (Throwable t) {
            RaksMobs.LOGGER.error("[raks_mobs] 물고기 자랑 틱 오류", t);
        }
    }

    private static void stop(ServerPlayer sp, UUID id, Active a, long now) {
        ACTIVE.remove(id);
        LAST_TOGGLE.put(id, now);
        broadcast(sp, a, 0);
    }

    private static void broadcast(ServerPlayer sp, Active a, int ticksLeft) {
        try {
            PacketDistributor.sendToPlayersTrackingEntityAndSelf(sp, a.payload(sp, ticksLeft));
        } catch (Throwable t) {
            // 클라 핸들러가 등록되지 않은 환경(테스트 등)은 조용히 무시
        }
    }
}
