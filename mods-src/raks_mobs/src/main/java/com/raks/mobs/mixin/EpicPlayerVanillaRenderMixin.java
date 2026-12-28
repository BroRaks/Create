package com.raks.mobs.mixin;

import com.raks.mobs.client.fish.FishShowPose;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

import java.lang.reflect.Method;

/**
 * 🐟 물고기 만세 포즈를 Epic Fight 렌더 경로에서도 100% 보이게 (2026-12-29 형락님 제보).
 *
 *   제보: "만세하는거 나는 잘들고있는데 다른사람은 만세 안하더라" · "그사람이 자기인벤열면 캐릭터는 또 하고있어"
 *         · "생활월드라 전투모드는 아닌데".
 *
 *   원인 (Epic Fight 21.18.0 실제 바이트코드):
 *     · EpicFight 는 RenderLivingEvent.Pre(RenderEngine.epicfight$renderLivingPre)에서
 *       `entitypatch.overrideRender()` 가 true 인 플레이어를 자체 아마추어 모델(PPlayerRenderer)로 그리고 바닐라 렌더를 취소한다.
 *     · 플레이어 클라 패치(AbstractClientPlayerPatch.overrideRender)=`ClientConfig.enableOriginalModel ? isEpicFightMode() : true`
 *       이고, PlayerPatch.playerMode 필드의 기본값은 EPICFIGHT 다. 서버→관찰자 모드 동기화 패킷이 그 플레이어에 대해 오지 않으면
 *       (생활 월드처럼 서버 상태가 처음부터 VANILLA 라 "변경"이 없을 때) 관찰자 클라이언트의 그 플레이어 패치는 EPICFIGHT 로 남는다.
 *     · 인벤토리 미리보기는 같은 플레이어를 바닐라 PlayerRenderer/PlayerModel 로 그려서 PlayerModelMixin(만세)이 적용되고,
 *       월드 3인칭은 EpicFight 아마추어 렌더가 바닐라 모델 팔을 덮어써(VanillaPoseSync) 만세가 사라진다.
 *
 *   수정: 물고기를 들고(또는 자랑 중) 있는 플레이어는 모드/동기화 상태와 무관하게 `overrideRender()` 를 false 로 만들어
 *        EpicFight 가 바닐라 PlayerRenderer 로 그리게 한다 → PlayerModelMixin(만세) · ItemInHandLayerMixin(물고기 숨김) ·
 *        FishRenderEvents.Post(머리 위 3D 물고기)가 모든 시점에서 똑같이 적용된다. (다른 플레이어·자기 3인칭·인벤 모두 동일)
 */
@Pseudo
@Mixin(targets = "yesman.epicfight.client.world.capabilites.entitypatch.player.AbstractClientPlayerPatch", remap = false)
public abstract class EpicPlayerVanillaRenderMixin {

    private static Method getOriginalMethod;
    private static boolean getOriginalResolved;

    @Inject(method = "overrideRender()Z", at = @At("HEAD"), cancellable = true, remap = false)
    private void raks_mobs$fishPosingUsesVanillaRenderer(CallbackInfoReturnable<Boolean> cir) {
        try {
            if (!getOriginalResolved) {
                getOriginalResolved = true;
                try {
                    getOriginalMethod = Class.forName("yesman.epicfight.world.capabilities.entitypatch.EntityPatch")
                            .getMethod("getOriginal");
                    getOriginalMethod.setAccessible(true);
                } catch (Throwable ignored) {
                    getOriginalMethod = null;
                }
            }
            if (getOriginalMethod == null) return;
            Object original = getOriginalMethod.invoke(this);
            if (original instanceof Player player && FishShowPose.isPosing(player)) {
                cir.setReturnValue(Boolean.FALSE);
            }
        } catch (Throwable ignored) {}
    }
}
