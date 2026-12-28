package com.raks.mobs.client;

import com.raks.mobs.RaksMobs;
import com.raks.mobs.client.fish.FishingHookKitRenderer;
import com.raks.mobs.entity.RakMob;
import com.raks.mobs.entity.TownNpc;
import com.raks.mobs.entity.TrainingDummy;
import com.raks.mobs.entity.TriObsidianDragon;
import net.minecraft.world.entity.EntityType;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.client.event.EntityRenderersEvent;
import software.bernie.geckolib.renderer.GeoEntityRenderer;
import software.bernie.geckolib.renderer.layer.AutoGlowingGeoLayer;

/**
 * 클라이언트 전용 — 5종 GeckoLib 렌더러 등록.
 *  · 모든 렌더러에 AutoGlowingGeoLayer 부착: textures/entity/&lt;name&gt;_glowmask.png 발광 레이어
 *    (눈·포자·코어·룬·아가미 등이 어둠 속에서도 밝게 빛난다).
 */
@EventBusSubscriber(modid = RaksMobs.MODID, bus = EventBusSubscriber.Bus.MOD, value = Dist.CLIENT)
public final class RaksMobsClient {
    private RaksMobsClient() {}

    private static <T extends RakMob> void register(EntityRenderersEvent.RegisterRenderers event,
                                                    EntityType<T> type, String name) {
        event.registerEntityRenderer(type, ctx -> {
            GeoEntityRenderer<T> renderer = new GeoEntityRenderer<>(ctx, new RakGeoModel<>(name));
            renderer.withScale(1.0F);
            renderer.addRenderLayer(new AutoGlowingGeoLayer<>(renderer));
            return renderer;
        });
    }

    @SubscribeEvent
    public static void onRegisterRenderers(EntityRenderersEvent.RegisterRenderers event) {
        register(event, RaksMobs.BROWN_SPORELING.get(), "brown_sporeling");
        register(event, RaksMobs.RED_SPORELING.get(), "red_sporeling");
        register(event, RaksMobs.SPORE_LORD.get(), "spore_lord");
        // 2026-12-24 검은숲(3구역) 신규 2종 — 해골 전사 · 숲의 수호자 (형락님 .bbmodel 변환)
        register(event, RaksMobs.SKELETON_WARRIOR.get(), "skeleton_warrior");
        register(event, RaksMobs.FOREST_GUARDIAN.get(), "forest_guardian");

        // 모험가 마을 자체 NPC 6인방 — TownNpcModel 이 역할별 모델/텍스처를 고른다.
        event.registerEntityRenderer(RaksMobs.TOWN_NPC.get(), ctx -> {
            GeoEntityRenderer<TownNpc> renderer = new GeoEntityRenderer<>(ctx, new TownNpcModel());
            renderer.withScale(1.0F);
            renderer.addRenderLayer(new AutoGlowingGeoLayer<>(renderer));
            return renderer;
        });

        // 훈련용 나무 허수아비 — BlockverseStudio 「Wooden Dummy」 변환 모델 (spawn/idle/damaged).
        event.registerEntityRenderer(RaksMobs.TRAINING_DUMMY.get(), ctx -> {
            GeoEntityRenderer<TrainingDummy> renderer = new GeoEntityRenderer<>(ctx, new RakGeoModel<>("training_dummy"));
            renderer.withScale(1.0F);
            renderer.addRenderLayer(new AutoGlowingGeoLayer<>(renderer));
            return renderer;
        });

        // 삼두 흑요석 드래곤 — 몸통 중앙 정렬 렌더러(TriObsidianDragonRenderer · 사이즈 ×2.0 내장) + glowmask 발광 레이어.
        event.registerEntityRenderer(RaksMobs.TRI_OBSIDIAN_DRAGON.get(), ctx -> {
            TriObsidianDragonRenderer renderer = new TriObsidianDragonRenderer(ctx);
            renderer.addRenderLayer(new AutoGlowingGeoLayer<>(renderer));
            return renderer;
        });

        // 2026-12-28 — 낚싯대 커스텀 키트 인월드 렌더(찌·바늘 스프라이트 · 줄 색) — 바닐라 찌 렌더 대체
        event.registerEntityRenderer(EntityType.FISHING_BOBBER, FishingHookKitRenderer::new);
    }
}
