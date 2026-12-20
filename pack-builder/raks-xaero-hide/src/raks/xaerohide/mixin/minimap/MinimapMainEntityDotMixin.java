package raks.xaerohide.mixin.minimap;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import raks.xaerohide.RaksXaeroHideUtil;
import xaero.common.minimap.render.MinimapFBORenderer;

/**
 * 미니맵이 화살표 대신 본인을 레이더 점/아이콘(renderMainEntityDot → RadarRenderer.renderSingleEntity)으로
 * 그리는 설정일 때도, 본인이 관전/투명 상태면 본인 표식을 그리지 않는다.
 */
@Mixin(value = MinimapFBORenderer.class, remap = false)
public abstract class MinimapMainEntityDotMixin {

    @Inject(method = "renderMainEntityDot", at = @At("HEAD"), cancellable = true, remap = false)
    private void raksXaeroHide$hideOwnMainDot(
            GuiGraphics graphics,
            Entity entity,
            boolean bl,
            MultiBufferSource.BufferSource bufferSource,
            CallbackInfo ci) {
        if (RaksXaeroHideUtil.isLocalPlayerHidden()) {
            ci.cancel();
        }
    }
}
