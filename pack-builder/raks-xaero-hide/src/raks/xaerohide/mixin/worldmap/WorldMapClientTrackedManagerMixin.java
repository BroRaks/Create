package raks.xaerohide.mixin.worldmap;

import java.util.ArrayList;
import java.util.List;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import raks.xaerohide.RaksXaeroHideUtil;
import xaero.map.radar.tracker.synced.ClientSyncedTrackedPlayerManager;
import xaero.map.server.radar.tracker.SyncedTrackedPlayer;

/**
 * 월드맵 클라이언트가 서버에서 받아 들고 있는 동기화 플레이어 목록(getPlayers)에서
 * 관전/투명 상태인 플레이어를 걸러낸다.
 */
@Mixin(value = ClientSyncedTrackedPlayerManager.class, remap = false)
public abstract class WorldMapClientTrackedManagerMixin {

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
