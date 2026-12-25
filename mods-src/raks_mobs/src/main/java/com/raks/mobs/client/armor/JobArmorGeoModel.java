package com.raks.mobs.client.armor;

import com.raks.mobs.RaksMobs;
import net.minecraft.resources.ResourceLocation;
import software.bernie.geckolib.animation.AnimationState;
import software.bernie.geckolib.model.GeoModel;

/**
 * RRPG 직업 갑옷 GeckoLib 아머 모델 — 모델 키마다 1개.
 *
 *   기본 세트(Lv.5 · 원신풍 64×64): modelKey = warrior · rogue · archer · mage
 *     assets/raks_mobs/geo/armor/&lt;modelKey&gt;_armor.geo.json          (표준 8본 · 14~17큐브)
 *     assets/raks_mobs/textures/armor/&lt;modelKey&gt;_armor.png          (64×64)
 *     assets/raks_mobs/textures/armor/&lt;modelKey&gt;_armor_glowmask.png  (AutoGlowingGeoLayer)
 *   Lv.20 세트(2026-12-25 · 128×128): modelKey = lv20_warrior · lv20_rogue · lv20_archer · lv20_mage
 *     assets/raks_mobs/geo/armor/&lt;modelKey&gt;_armor.geo.json          (표준 8본 + 하위 본 · 16~49큐브)
 *     assets/raks_mobs/textures/armor/&lt;modelKey&gt;_armor.png          (128×128 · glowmask 없음 → 발광 레이어 미부착)
 *
 * 세트당 .geo.json 1개를 투구/흉갑/각반/부츠 4부위가 공유한다(GeoArmorRenderer 가 슬롯별 본을 가린다).
 */
public class JobArmorGeoModel extends GeoModel<JobArmorPlaceholderItem> {
    private final ResourceLocation model;
    private final ResourceLocation texture;
    private final ResourceLocation animation;

    public JobArmorGeoModel(String modelKey) {
        this.model = ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "geo/armor/" + modelKey + "_armor.geo.json");
        this.texture = ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "textures/armor/" + modelKey + "_armor.png");
        this.animation = ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "animations/armor/" + modelKey + "_armor.animation.json");
    }

    @Override
    public ResourceLocation getModelResource(JobArmorPlaceholderItem animatable) {
        return model;
    }

    @Override
    public ResourceLocation getTextureResource(JobArmorPlaceholderItem animatable) {
        return texture;
    }

    @Override
    public ResourceLocation getAnimationResource(JobArmorPlaceholderItem animatable) {
        return animation;
    }

    /** 애니메이션 파일 없는 정적 갑옷 — GeckoLib 기본 AnimationProcessor 경로를 타지 않는다. */
    @Override
    public void handleAnimations(JobArmorPlaceholderItem animatable, long instanceId,
                                 AnimationState<JobArmorPlaceholderItem> animationState, float partialTick) {
        // no-op: 회전은 GeoArmorRenderer.applyBaseTransformations 가 바닐라 모델 파츠에서 복사한다
    }
}
