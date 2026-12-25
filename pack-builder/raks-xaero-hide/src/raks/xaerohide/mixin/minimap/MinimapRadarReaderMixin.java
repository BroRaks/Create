package raks.xaerohide.mixin.minimap;

import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import xaero.hud.minimap.radar.render.element.RadarElementReader;
import xaero.hud.minimap.radar.render.element.RadarRenderContext;

/**
 * 미니맵 엔티티 레이더(RadarRenderer 가 쓰는 RadarElementReader)에서도
 * 관전/투명 플레이어 엔티티는 목록에서 숨긴다(레이더 설정과 무관하게 항상).
 * (RadarStateUpdater 의 RADAR_HIDE_INVISIBLE 설정은 클라이언트 설정에 따라 꺼져 있을 수 있다.)
 */
@Mixin(value = RadarElementReader.class, remap = false)
public abstract class MinimapRadarReaderMixin {

    @Inject(
            method = "isHidden(Lnet/minecraft/world/entity/Entity;Lxaero/hud/minimap/radar/render/element/RadarRenderContext;)Z",
            at = @At("HEAD"),
            cancellable = true,
            remap = false
    )
    private void raksXaeroHide$hideRadarPlayer(
            Entity entity,
            RadarRenderContext context,
            CallbackInfoReturnable<Boolean> cir) {
        if (entity instanceof Player) {
            Player player = (Player) entity;
            if (player.isSpectator() || player.isInvisible()) {
                cir.setReturnValue(Boolean.TRUE);
            }
        }
    }
}
