package com.raks.mobs.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.client.armor.JobArmorGeoRender;
import net.minecraft.client.model.HumanoidModel;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import software.bernie.geckolib.util.InternalUtil;

import java.util.function.BiConsumer;

/**
 * GeckoLib 4.9.6 아머 훅 — kubejs 직업 방어구 32종(4직업 기본 16 + Lv.20 16)을 raks_mobs GeoArmorRenderer(3D) 로 렌더.
 *
 * GeckoLib 의 HumanoidArmorLayerMixin(@WrapWithCondition) 이 HumanoidArmorLayer.render 의
 * renderArmorPiece 호출마다 InternalUtil.tryRenderGeoArmorPiece(...) 를 먼저 부른다.
 * 여기 머리에서 대상이 kubejs 직업 방어구면 JobArmorGeoRender 로 대신 그리고 true 를 돌려주면
 * GeckoLib 이 원래 renderArmorPiece(바닐라 2D 갑옷) 호출을 건너뛴다.
 * 대상이 아니면 아무것도 하지 않고 GeckoLib 원래 로직(GeoItem 방어구)에 그대로 맡긴다.
 */
@Mixin(InternalUtil.class)
public abstract class JobArmorHookMixin {
    @Inject(
            method = "tryRenderGeoArmorPiece(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/world/entity/EquipmentSlot;Lnet/minecraft/client/model/HumanoidModel;Lnet/minecraft/client/model/HumanoidModel;FIFFFFFLjava/util/function/BiConsumer;)Z",
            at = @At("HEAD"),
            cancellable = true
    )
    @SuppressWarnings({"rawtypes", "unchecked"})
    private static void raks_mobs$renderJobArmor(PoseStack poseStack, MultiBufferSource bufferSource, LivingEntity entity,
                                                 ItemStack stack, EquipmentSlot slot, HumanoidModel baseModel,
                                                 HumanoidModel armorModel, float partialTick, int packedLight,
                                                 float limbSwing, float limbSwingAmount, float lerpedTickCount,
                                                 float netHeadYaw, float headPitch, BiConsumer partVisibilitySetter,
                                                 CallbackInfoReturnable<Boolean> cir) {
        if (JobArmorGeoRender.tryRender(poseStack, bufferSource, entity, stack, slot, baseModel, armorModel,
                partialTick, packedLight, limbSwing, limbSwingAmount, netHeadYaw, headPitch, partVisibilitySetter)) {
            cir.setReturnValue(Boolean.TRUE);
        }
    }
}
