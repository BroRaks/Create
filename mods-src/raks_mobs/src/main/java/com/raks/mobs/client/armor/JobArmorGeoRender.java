package com.raks.mobs.client.armor;

import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.RaksMobs;
import net.minecraft.client.model.HumanoidModel;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.item.Equipable;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;

import java.util.HashMap;
import java.util.Map;
import java.util.function.BiConsumer;

/**
 * RRPG 4직업 기본 갑옷 v2 (원신풍 · 64×64) — kubejs 기본 방어구 16종을 GeckoLib GeoArmorRenderer 로 그린다.
 *
 *   kubejs:{warrior,rogue,archer,mage}_{helmet,chestplate,leggings,boots}
 *       → raks_mobs:geo/armor/&lt;job&gt;_armor.geo.json + textures/armor/&lt;job&gt;_armor.png (+ _glowmask.png)
 *
 * 기존 아이템 ID · 스탯 · 직업 제한 · 아이콘은 일절 건드리지 않는다 — 렌더링만 3D 로 바꾼다.
 * 아이템은 그대로 바닐라 ArmorItem(KubeJS 등록)이라 GeckoLib 의 GeoRenderProvider 경로를 못 타므로,
 * GeckoLib HumanoidArmorLayerMixin 이 부르는 InternalUtil.tryRenderGeoArmorPiece 머리에서
 * JobArmorHookMixin 이 이 함수로 가로챈다(GeckoLib 이 하던 순서를 그대로 재현).
 *
 * 렌더 중 예외가 나면 false 를 돌려 GeckoLib 기본 흐름 → 바닐라 2D 갑옷 렌더로 안전하게 떨어진다.
 */
public final class JobArmorGeoRender {
    private static final String KUBEJS_NS = "kubejs";
    private static final String[] JOBS = {"warrior", "rogue", "archer", "mage"};
    private static final String[] PARTS = {"helmet", "chestplate", "leggings", "boots"};
    /** 직업별 GeoArmorRenderer 1개 캐시 — GeckoLib 표준 예시처럼 지연 생성(클라 렌더 스레드 전용). */
    private static final Map<String, JobArmorRenderer> RENDERERS = new HashMap<>();
    private static boolean loggedFailure = false;

    private JobArmorGeoRender() {}

    /** kubejs 4직업 기본 방어구면 그 직업 id(warrior/rogue/archer/mage), 아니면 null. */
    public static String jobOf(Item item) {
        if (item == null) return null;
        ResourceLocation key = BuiltInRegistries.ITEM.getKey(item);
        if (key == null || !KUBEJS_NS.equals(key.getNamespace())) return null;
        String path = key.getPath();
        for (String job : JOBS) {
            if (!path.startsWith(job + "_")) continue;
            String part = path.substring(job.length() + 1);
            for (String p : PARTS) {
                if (p.equals(part)) return job;
            }
        }
        return null;
    }

    private static JobArmorRenderer rendererFor(String job) {
        JobArmorRenderer renderer = RENDERERS.get(job);
        if (renderer == null) {
            renderer = new JobArmorRenderer(new JobArmorGeoModel(job));
            RENDERERS.put(job, renderer);
        }
        return renderer;
    }

    /**
     * GeckoLib InternalUtil.tryRenderGeoArmorPiece 와 같은 순서:
     *   1) 부모(플레이어) 모델 자세 → 바닐라 갑옷 모델(armorModel) 복사
     *   2) 슬롯별 파츠 가시성 설정 (HumanoidArmorLayer.setPartVisibility)
     *   3) GeoArmorRenderer.prepForRender (entity · stack · slot · armorModel · bufferSource · 애니메이션 값)
     *   4) armorModel 자세 복사 → GeoArmorRenderer
     *   5) renderToBuffer (GeoArmorRenderer 가 자체 RenderType · glowmask 레이어로 그림)
     */
    @SuppressWarnings({"rawtypes", "unchecked"})
    public static boolean tryRender(PoseStack poseStack, MultiBufferSource bufferSource, LivingEntity entity, ItemStack stack,
                                    EquipmentSlot slot, HumanoidModel baseModel, HumanoidModel armorModel,
                                    float partialTick, int packedLight, float limbSwing, float limbSwingAmount,
                                    float netHeadYaw, float headPitch, BiConsumer partVisibilitySetter) {
        try {
            Item item = stack.getItem();
            if (!(item instanceof Equipable)) return false;
            if (((Equipable) item).getEquipmentSlot() != slot) return false;
            String job = jobOf(item);
            if (job == null) return false;

            JobArmorRenderer renderer = rendererFor(job);
            baseModel.copyPropertiesTo(armorModel);
            if (partVisibilitySetter != null) partVisibilitySetter.accept(armorModel, slot);
            renderer.prepForRender(entity, stack, slot, armorModel, bufferSource, partialTick, limbSwing, limbSwingAmount, netHeadYaw, headPitch);
            armorModel.copyPropertiesTo(renderer);
            renderer.renderToBuffer(poseStack, null, packedLight, OverlayTexture.NO_OVERLAY, 0xFFFFFFFF);
            return true;
        } catch (Throwable t) {
            if (!loggedFailure) {
                loggedFailure = true;
                RaksMobs.LOGGER.error("[raks_mobs] 3D 직업 갑옷 렌더 실패 — 바닐라 2D 갑옷으로 대체합니다", t);
            }
            return false;
        }
    }
}
