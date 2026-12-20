package raks.xaerohide.mixin.worldmap;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.players.PlayerList;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;
import xaero.map.server.radar.tracker.SyncedPlayerTracker;

/**
 * Xaero's World Map 서버 트래커(SyncedPlayerTracker.onTick)도 미니맵과 같은 방식으로
 * 관전(isSpectator) · 투명(isInvisible) 플레이어를 동기화 대상에서 뺀다.
 * (빠진 이전 대상은 onTick 끝에서 제거 패킷이 나간다.)
 */
@Mixin(value = SyncedPlayerTracker.class, remap = false)
public abstract class WorldMapServerTrackerMixin {

    @Redirect(
            method = "onTick",
            at = @At(value = "INVOKE", target = "Lnet/minecraft/server/players/PlayerList;getPlayers()Ljava/util/List;"),
            remap = false
    )
    private List<ServerPlayer> raksXaeroHide$excludeHiddenPlayers(PlayerList playerList) {
        List<ServerPlayer> all = playerList.getPlayers();
        List<ServerPlayer> visible = new ArrayList<>(all.size());
        for (ServerPlayer player : all) {
            if (player != null && !(player.isSpectator() || player.isInvisible())) {
                visible.add(player);
            }
        }
        return visible;
    }
}
