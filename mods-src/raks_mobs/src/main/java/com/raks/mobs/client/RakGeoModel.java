package com.raks.mobs.client;

import com.raks.mobs.RaksMobs;
import net.minecraft.resources.ResourceLocation;
import software.bernie.geckolib.animatable.GeoAnimatable;
import software.bernie.geckolib.model.GeoModel;

/** raks_mobs 5종 공용 GeckoLib 모델 — assets/raks_mobs/{geo,animations,textures}/entity/&lt;name&gt;.* */
public class RakGeoModel<T extends GeoAnimatable> extends GeoModel<T> {
    private final ResourceLocation model;
    private final ResourceLocation texture;
    private final ResourceLocation animation;

    public RakGeoModel(String name) {
        this.model = ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "geo/entity/" + name + ".geo.json");
        this.texture = ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "textures/entity/" + name + ".png");
        this.animation = ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "animations/entity/" + name + ".animation.json");
    }

    @Override
    public ResourceLocation getModelResource(T animatable) {
        return model;
    }

    @Override
    public ResourceLocation getTextureResource(T animatable) {
        return texture;
    }

    @Override
    public ResourceLocation getAnimationResource(T animatable) {
        return animation;
    }
}
