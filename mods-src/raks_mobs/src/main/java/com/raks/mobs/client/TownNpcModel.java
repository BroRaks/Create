package com.raks.mobs.client;

import com.raks.mobs.RaksMobs;
import com.raks.mobs.entity.TownNpc;
import net.minecraft.resources.ResourceLocation;
import software.bernie.geckolib.model.GeoModel;

/**
 * 모험가 마을 NPC 6인방 공용 GeckoLib 모델 — 역할(role)마다 다른 모델 · 애니메이션 · 텍스처를 고른다.
 *   assets/raks_mobs/geo/entity/town_npc_&lt;role&gt;.geo.json
 *   assets/raks_mobs/animations/entity/town_npc_&lt;role&gt;.animation.json
 *   assets/raks_mobs/textures/entity/town_npc_&lt;role&gt;.png (+ _glowmask.png)
 */
public class TownNpcModel extends GeoModel<TownNpc> {
    private static ResourceLocation loc(String path) {
        return ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, path);
    }

    @Override
    public ResourceLocation getModelResource(TownNpc animatable) {
        String role = TownNpc.normalizeRole(animatable == null ? null : animatable.getRole());
        return loc("geo/entity/town_npc_" + role + ".geo.json");
    }

    @Override
    public ResourceLocation getTextureResource(TownNpc animatable) {
        String role = TownNpc.normalizeRole(animatable == null ? null : animatable.getRole());
        return loc("textures/entity/town_npc_" + role + ".png");
    }

    @Override
    public ResourceLocation getAnimationResource(TownNpc animatable) {
        String role = TownNpc.normalizeRole(animatable == null ? null : animatable.getRole());
        return loc("animations/entity/town_npc_" + role + ".animation.json");
    }
}
