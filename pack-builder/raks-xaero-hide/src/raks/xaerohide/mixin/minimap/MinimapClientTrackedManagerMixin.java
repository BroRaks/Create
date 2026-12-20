package raks.xaerohide.mixin.minimap;

import java.util.ArrayList;
import java.util.List;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import raks.xaerohide.RaksXaeroHideUtil;
import xaero.common.server.radar.tracker.SyncedTrackedPlayer;
import xaero.hud.minimap.player.tracker.synced.ClientSyncedTrackedPlayerManager;

/**
 * 클라이언트가 서버에서 받아 들고 있는 동기화 플레이어 목록(getPlayers)에서
 * 관전/투명 상태인 플레이어를 걸러낸다(미니맵 트래커 엘리먼트 자체를 만들지 않게).
 */
@Mixin(value = ClientSyncedTrackedPlayerManager.class, remap = false)
public abstract class MinimapClientTrackedManagerMixin {

    @Inject(method = "getPlayers", at = @At("RETURN"), cancellable = true, remap = false)
    private void raksXaeroHide$filterTrackedPlayers(
            CallbackInfoReturnable<Iterable<SyncedTrackedPlayer>> cir) {
        Iterable<SyncedTrackedPlayer> original = cir.getReturnValue();
        if (original == null) {
            return;
        }
        List<SyncedTrackedPlayer> kept = new ArrayList<>();
        for (SyncedTrackedPlayer tracked : original) {
            if (tracked != null && !RaksXaeroHideUtil.isHiddenByUuid(tracked.getId())) {
                kept.add(tracked);
            }
        }
        cir.setReturnValue(kept);
    }
}
