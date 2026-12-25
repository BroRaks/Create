package com.raks.mobs.client.fish;

import com.raks.mobs.RaksMobs;
import net.minecraft.resources.ResourceLocation;
import software.bernie.geckolib.model.GeoModel;

/**
 * 🐟 낚시 3D 물고기 공용 GeckoLib 모델 — 어종(base)마다 파일 1세트.
 *   raks_mobs:geo/entity/fish_<base>.geo.json
 *   raks_mobs:textures/entity/fish_<base>.png        (+ fish_<base>_glowmask.png → AutoGlowingGeoLayer)
 *   raks_mobs:animations/entity/fish_<base>.animation.json
 */
public final class FishGeoModel extends GeoModel<FishAnimatable> {
    private static ResourceLocation rl(String path) {
        return ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, path);
    }

    @Override
    public ResourceLocation getModelResource(FishAnimatable a) {
        return rl("geo/entity/" + a.base() + ".geo.json");
    }

    @Override
    public ResourceLocation getTextureResource(FishAnimatable a) {
        return rl("textures/entity/" + a.base() + ".png");
    }

    @Override
    public ResourceLocation getAnimationResource(FishAnimatable a) {
        return rl("animations/entity/" + a.base() + ".animation.json");
    }

    @Override
    public boolean crashIfBoneMissing() {
        return false;
    }
}
