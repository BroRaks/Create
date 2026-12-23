package com.raks.mobs.client;

import com.raks.mobs.RaksMobs;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.client.event.EntityRenderersEvent;
import software.bernie.geckolib.renderer.GeoEntityRenderer;

/** 클라이언트 전용 — 5종 GeckoLib 렌더러 등록. */
@EventBusSubscriber(modid = RaksMobs.MODID, bus = EventBusSubscriber.Bus.MOD, value = Dist.CLIENT)
public final class RaksMobsClient {
    private RaksMobsClient() {}

    @SubscribeEvent
    public static void onRegisterRenderers(EntityRenderersEvent.RegisterRenderers event) {
        event.registerEntityRenderer(RaksMobs.BROWN_SPORELING.get(),
                ctx -> new GeoEntityRenderer<>(ctx, new RakGeoModel<>("brown_sporeling")).withScale(1.0F));
        event.registerEntityRenderer(RaksMobs.RED_SPORELING.get(),
                ctx -> new GeoEntityRenderer<>(ctx, new RakGeoModel<>("red_sporeling")).withScale(1.0F));
        event.registerEntityRenderer(RaksMobs.FOREST_BEAR.get(),
                ctx -> new GeoEntityRenderer<>(ctx, new RakGeoModel<>("forest_bear")).withScale(1.0F));
        event.registerEntityRenderer(RaksMobs.FOREST_BOAR.get(),
                ctx -> new GeoEntityRenderer<>(ctx, new RakGeoModel<>("forest_boar")).withScale(1.0F));
        event.registerEntityRenderer(RaksMobs.SPORE_LORD.get(),
                ctx -> new GeoEntityRenderer<>(ctx, new RakGeoModel<>("spore_lord")).withScale(1.0F));
    }
}
