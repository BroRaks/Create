package raks.xaerohide.mixin.minimap;

import com.mojang.blaze3d.vertex.PoseStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import raks.xaerohide.RaksXaeroHideUtil;
import xaero.common.minimap.render.MinimapRenderer;
import xaero.lib.client.config.ClientConfigManager;

/**
 * Xaero's Minimap HUD 의 본인 화살표(renderMinimap → private drawArrow)를
 * 본인이 관전/투명 상태일 때 그리지 않는다.
 */
@Mixin(value = MinimapRenderer.class, remap = false)
public abstract class MinimapOwnArrowMixin {

    @Inject(method = "drawArrow", at = @At("HEAD"), cancellable = true, remap = false)
    private void raksXaeroHide$hideOwnArrow(
            PoseStack poseStack,
            float rotation,
            double x,
            double y,
            float red,
            float green,
            float blue,
            float alpha,
            ClientConfigManager clientConfigManager,
            CallbackInfo ci) {
        if (RaksXaeroHideUtil.isLocalPlayerHidden()) {
            ci.cancel();
        }
    }
}
