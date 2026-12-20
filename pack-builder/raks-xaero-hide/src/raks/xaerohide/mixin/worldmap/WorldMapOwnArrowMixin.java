package raks.xaerohide.mixin.worldmap;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import raks.xaerohide.RaksXaeroHideUtil;
import xaero.map.gui.GuiMap;

/**
 * Xaero's World Map 전체 화면 지도에서 본인 화살표(drawArrowOnMap, 화면 밖일 때의
 * 가장자리 화살표 drawFarArrowOnMap)를 본인이 관전/투명 상태일 때 그리지 않는다.
 * (GuiMap.render 안에서 그림자·본체용으로 여러 번 호출되므로 각 호출을 HEAD 에서 막는다.)
 */
@Mixin(value = GuiMap.class, remap = false)
public abstract class WorldMapOwnArrowMixin {

    @Inject(method = "drawArrowOnMap", at = @At("HEAD"), cancellable = true, remap = false)
    private void raksXaeroHide$hideArrowOnMap(
            PoseStack poseStack,
            VertexConsumer vertexConsumer,
            double x,
            double y,
            float rotation,
            double scale,
            CallbackInfo ci) {
        if (RaksXaeroHideUtil.isLocalPlayerHidden()) {
            ci.cancel();
        }
    }

    @Inject(method = "drawFarArrowOnMap", at = @At("HEAD"), cancellable = true, remap = false)
    private void raksXaeroHide$hideFarArrowOnMap(
            PoseStack poseStack,
            VertexConsumer vertexConsumer,
            double x,
            double y,
            float rotation,
            double scale,
            CallbackInfo ci) {
        if (RaksXaeroHideUtil.isLocalPlayerHidden()) {
            ci.cancel();
        }
    }
}
