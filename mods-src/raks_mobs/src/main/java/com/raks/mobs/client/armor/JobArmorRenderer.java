package com.raks.mobs.client.armor;

import net.minecraft.client.model.HumanoidModel;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import software.bernie.geckolib.model.GeoModel;
import software.bernie.geckolib.renderer.GeoArmorRenderer;
import software.bernie.geckolib.renderer.layer.AutoGlowingGeoLayer;

/**
 * GeckoLib 4.9.6 GeoArmorRenderer 서브클래스 — kubejs 직업 갑옷 32종(기본 16 + Lv.20 16) 전용.
 *  · glow=true  : 기본 세트(Lv.5) — textures/armor/&lt;job&gt;_armor_glowmask.png 가 있어 AutoGlowingGeoLayer 부착.
 *  · glow=false : Lv.20 세트 — glowmask 파일이 없으므로 AutoGlowingGeoLayer 를 아예 붙이지 않는다.
 *                 (붙인 채 glowmask 리소스가 없으면 GeckoLib 이 발광 텍스처 생성에 실패해 로그를 남기고
 *                  빈 레이어를 그린다 — 2026-12-25: glowmask 없는 세트는 레이어를 안 붙여 안전 처리.)
 *  · prepForRender 에서 animatable 을 JobArmorPlaceholderItem 으로 교체한다.
 *    (GeoArmorRenderer.prepForRender 는 stack.getItem() 을 그대로 animatable 에 넣는데,
 *     kubejs 방어구는 GeoItem 이 아니라 actuallyRender 의 GeoItem 캐스트에서 터진다.)
 *    진짜 아이템은 currentStack 에 그대로 남아 foil·dye 색(getRenderColor)에 쓰인다.
 */
public class JobArmorRenderer extends GeoArmorRenderer<JobArmorPlaceholderItem> {
    private static final JobArmorPlaceholderItem PLACEHOLDER = new JobArmorPlaceholderItem();

    public JobArmorRenderer(GeoModel<JobArmorPlaceholderItem> model, boolean glow) {
        super(model);
        if (glow) addRenderLayer(new AutoGlowingGeoLayer<>(this));
    }

    @Override
    public void prepForRender(Entity entity, ItemStack stack, EquipmentSlot slot, HumanoidModel<?> baseModel,
                              MultiBufferSource bufferSource, float partialTick, float limbSwing, float limbSwingAmount,
                              float netHeadYaw, float headPitch) {
        super.prepForRender(entity, stack, slot, baseModel, bufferSource, partialTick, limbSwing, limbSwingAmount, netHeadYaw, headPitch);
        this.animatable = PLACEHOLDER;
    }
}
