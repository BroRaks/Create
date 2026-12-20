package raks.xaerohide.mixin.worldmap;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import raks.xaerohide.RaksXaeroHideUtil;
import xaero.map.radar.tracker.PlayerTrackerMapElement;
import xaero.map.radar.tracker.PlayerTrackerMapElementReader;
import xaero.map.radar.tracker.PlayerTrackerMapElementRenderContext;

/**
 * 월드맵 플레이어 얼굴/아이콘(PlayerTrackerMapElementRenderer) 렌더 전 isHidden 을 가로채
 * 관전/투명 상태의 플레이어는 월드맵(및 플레이어 목록 메뉴)에서 숨긴다.
 */
@Mixin(value = PlayerTrackerMapElementReader.class, remap = false)
public abstract class WorldMapPlayerTrackerReaderMixin {

    @Inject(
            method = "isHidden(Lxaero/map/radar/tracker/PlayerTrackerMapElement;Lxaero/map/radar/tracker/PlayerTrackerMapElementRenderContext;)Z",
            at = @At("HEAD"),
            cancellable = true,
            remap = false
    )
    private void raksXaeroHide$hidePlayerElement(
            PlayerTrackerMapElement<?> element,
            PlayerTrackerMapElementRenderContext context,
            CallbackInfoReturnable<Boolean> cir) {
        if (element != null && RaksXaeroHideUtil.isHiddenByUuid(element.getPlayerId())) {
            cir.setReturnValue(Boolean.TRUE);
        }
    }
}
