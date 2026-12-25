package raks.xaerohide.mixin.minimap;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import raks.xaerohide.RaksXaeroHideUtil;
import xaero.hud.minimap.element.render.MinimapElementRenderLocation;
import xaero.hud.minimap.player.tracker.PlayerTrackerMinimapElementRenderer;

/**
 * 주변을 둘러보면 인게임 3D 화면에 떠 보이는 플레이어 얼굴(IN_WORLD 렌더)을
 * 본인이 관전/투명 상태일 때 아예 렌더하지 않는다.
 * 미니맵 HUD(IN_MINIMAP) 쪽 렌더는 그대로 둔다 — 거기서는 대상별 isHidden 이 처리한다.
 */
@Mixin(value = PlayerTrackerMinimapElementRenderer.class, remap = false)
public abstract class MinimapPlayerTrackerWorldMixin {

    @Inject(
            method = "shouldRender(Lxaero/hud/minimap/element/render/MinimapElementRenderLocation;)Z",
            at = @At("HEAD"),
            cancellable = true,
            remap = false
    )
    private void raksXaeroHide$hideWorldFacesInSpectator(
            MinimapElementRenderLocation location,
            CallbackInfoReturnable<Boolean> cir) {
        if (location == MinimapElementRenderLocation.IN_WORLD && RaksXaeroHideUtil.isLocalPlayerHidden()) {
            cir.setReturnValue(Boolean.FALSE);
        }
    }
}
