package raks.xaerohide.mixin.worldmap;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.players.PlayerList;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import xaero.map.server.MinecraftServerData;
import xaero.map.server.player.ServerPlayerData;
import xaero.map.server.radar.tracker.SyncedPlayerTracker;

/**
 * Xaero's World Map 서버 트래커(SyncedPlayerTracker.onTick)가 관전(isSpectator) · 투명(isInvisible)
 * 플레이어를 동기화 대상에서 뺀다.
 *
 * <p>미니맵 쪽(MinimapServerTrackerMixin)과 같은 two-way 구조라 같은 두 가지를 막는다.
 * <ul>
 *   <li>getPlayers() 목록에서 관전·투명 플레이어를 제외 — 남에게 그들의 위치가 동기화되지 않고,
 *       이미 동기화돼 있던 대상은 leftoverPlayers 정리 단계에서 제거 패킷이 나간다.</li>
 *   <li>onTick HEAD 에서 player 본인이 관전·투명이면 틱 자체를 취소 — 자기 위치를 남에게 보내지 않는다.</li>
 * </ul>
 */
@Mixin(value = SyncedPlayerTracker.class, remap = false)
public abstract class WorldMapServerTrackerMixin {

    @Inject(method = "onTick", at = @At("HEAD"), cancellable = true, remap = false)
    private void raksXaeroHide$skipHiddenTicker(MinecraftServer server, ServerPlayer player,
                                               MinecraftServerData serverData, ServerPlayerData playerData,
                                               CallbackInfo ci) {
        if (isHidden(player)) {
            ci.cancel();
        }
    }

    @Redirect(
            method = "onTick",
            at = @At(value = "INVOKE", target = "Lnet/minecraft/server/players/PlayerList;getPlayers()Ljava/util/List;"),
            remap = false
    )
    private List<ServerPlayer> raksXaeroHide$excludeHiddenPlayers(PlayerList playerList) {
        List<ServerPlayer> all = playerList.getPlayers();
        List<ServerPlayer> visible = new ArrayList<>(all.size());
        for (ServerPlayer player : all) {
            if (!isHidden(player)) {
                visible.add(player);
            }
        }
        return visible;
    }

    private static boolean isHidden(ServerPlayer player) {
        return player != null && (player.isSpectator() || player.isInvisible());
    }
}
