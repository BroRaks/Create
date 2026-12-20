package raks.xaerohide.mixin.minimap;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.players.PlayerList;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;
import xaero.common.server.radar.tracker.SyncedPlayerTracker;

/**
 * Xaero's Minimap 서버 트래커(SyncedPlayerTracker.onTick)가 everyone_tracks_everyone 로
 * 플레이어 위치를 동기화할 때, 관전(isSpectator) · 투명(isInvisible) 플레이어는 대상에서 뺀다.
 *
 * <p>onTick 은 {@code server.getPlayerList().getPlayers()} 로 전체 플레이어를 훑으면서
 * 추적 대상 여부를 판단하고, 목록에서 빠진 이전 대상에게는 제거 패킷을 보내므로
 * getPlayers() 결과에서 숨길 플레이어를 빼기만 하면
 * (1) 새 동기화 없음 (2) 이미 동기화돼 있던 대상은 제거 패킷 발송 이 그대로 성립한다.
 */
@Mixin(value = SyncedPlayerTracker.class, remap = false)
public abstract class MinimapServerTrackerMixin {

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
