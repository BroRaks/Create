package raks.xaerohide.mixin.minimap;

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
import xaero.common.server.MinecraftServerData;
import xaero.common.server.player.ServerPlayerData;
import xaero.common.server.radar.tracker.SyncedPlayerTracker;

/**
 * Xaero's Minimap 서버 트래커(SyncedPlayerTracker.onTick)가 everyone_tracks_everyone 로
 * 플레이어 위치를 동기화할 때, 관전(isSpectator) · 투명(isInvisible) 플레이어는 대상에서 뺀다.
 *
 * <p>onTick 은 한 명의 플레이어(player)를 기준으로 두 방향의 패킷을 보낸다.
 * <ol>
 *   <li>player → 다른 사람들: {@code server.getPlayerList().getPlayers()} 로 전체 목록을 훑으며
 *       player 를 추적 중인 otherPlayer 에게 player 의 위치를 보낸다.</li>
 *   <li>다른 사람들 → player: 같은 목록의 otherPlayer 위치를 player 에게 동기화한다.</li>
 * </ol>
 * 그래서 두 가지를 함께 막는다.
 * <ul>
 *   <li>{@code getPlayers()} 반환에서 관전·투명 플레이어를 뺀다 — (2)에서 그들의 위치가 남에게 가지 않고,
 *       (1)에서 일반 플레이어가 돈을 돌 때 그 목록에서 빠진 관전·투명 대상은 leftoverPlayers 로 남아
 *       onTick 끝에서 제거 패킷(sendRemovePacket)이 나간다.</li>
 *   <li>onTick HEAD 에서 player 본인이 관전·투명이면 틱 자체를 취소한다 — (1)로 자기 위치를
 *       남에게 보내는 것을 막는다(목록 필터만으로는 자기 자신의 송신을 막지 못한다).</li>
 * </ul>
 *
 * <p>★ 2026-12-29 — @Mixin 수명 문제(stub Mixin.java 가 RUNTIME 이라 전 믹신이 무시되던 것)를 고친 뒤,
 *   기존에는 관전자 본인의 onTick 이 다른 사람에게 자기 위치를 계속 보내는 구멍이 남아 있어 HEAD 취소를 추가했다.
 */
@Mixin(value = SyncedPlayerTracker.class, remap = false)
public abstract class MinimapServerTrackerMixin {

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
