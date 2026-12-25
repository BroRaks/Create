package com.raks.mobs.client.armor;

import com.raks.mobs.RaksMobs;
import net.minecraft.resources.ResourceLocation;
import software.bernie.geckolib.animation.AnimationState;
import software.bernie.geckolib.model.GeoModel;

/**
 * RRPG 4직업 기본 갑옷 v2 (원신풍 · 마크 64×64) GeckoLib 아머 모델 — 직업마다 1개.
 *   assets/raks_mobs/geo/armor/&lt;job&gt;_armor.geo.json          (표준 8본 · 14~17큐브)
 *   assets/raks_mobs/textures/armor/&lt;job&gt;_armor.png          (64×64)
 *   assets/raks_mobs/textures/armor/&lt;job&gt;_armor_glowmask.png  (AutoGlowingGeoLayer)
 * 세트당 .geo.json 1개를 투구/흉갑/각반/부츠 4부위가 공유한다(GeoArmorRenderer 가 슬롯별 본을 가린다).
 */
public class JobArmorGeoModel extends GeoModel<JobArmorPlaceholderItem> {
    private final ResourceLocation model;
    private final ResourceLocation texture;
    private final ResourceLocation animation;

    public JobArmorGeoModel(String job) {
        this.model = ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "geo/armor/" + job + "_armor.geo.json");
        this.texture = ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "textures/armor/" + job + "_armor.png");
        this.animation = ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "animations/armor/" + job + "_armor.animation.json");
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
