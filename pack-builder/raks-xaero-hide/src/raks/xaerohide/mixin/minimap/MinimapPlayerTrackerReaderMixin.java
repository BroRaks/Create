package raks.xaerohide.mixin.minimap;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import raks.xaerohide.RaksXaeroHideUtil;
import xaero.hud.minimap.player.tracker.PlayerTrackerMinimapElement;
import xaero.hud.minimap.player.tracker.PlayerTrackerMinimapElementReader;
import xaero.hud.minimap.player.tracker.PlayerTrackerMinimapElementRenderContext;

/**
 * 미니맵 트래커(동기화된 플레이어 얼굴) 렌더 전에 호출되는 isHidden 을 가로채
 * 관전/투명 상태의 플레이어는 미니맵 · 인게임 3D(IN_WORLD) · 월드맵 위에서 모두 숨긴다.
 */
@Mixin(value = PlayerTrackerMinimapElementReader.class, remap = false)
public abstract class MinimapPlayerTrackerReaderMixin {

    @Inject(
            method = "isHidden(Lxaero/hud/minimap/player/tracker/PlayerTrackerMinimapElement;Lxaero/hud/minimap/player/tracker/PlayerTrackerMinimapElementRenderContext;)Z",
            at = @At("HEAD"),
            cancellable = true,
            remap = false
    )
    private void raksXaeroHide$hidePlayerElement(
            PlayerTrackerMinimapElement<?> element,
            PlayerTrackerMinimapElementRenderContext context,
            CallbackInfoReturnable<Boolean> cir) {
        if (element != null && RaksXaeroHideUtil.isHiddenByUuid(element.getPlayerId())) {
            cir.setReturnValue(Boolean.TRUE);
        }
    }
}
