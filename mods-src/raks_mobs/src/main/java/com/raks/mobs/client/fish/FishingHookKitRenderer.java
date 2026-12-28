package com.raks.mobs.client.fish;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.raks.mobs.RaksMobs;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.LightTexture;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.entity.EntityRenderer;
import net.minecraft.client.renderer.entity.EntityRendererProvider;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.projectile.FishingHook;
import net.minecraft.world.phys.Vec3;

/**
 * 🎣 낚싯대 커스텀 키트 인월드 렌더러 (2026-12-28) — EntityType.FISHING_BOBBER 에 등록해 바닐라 찌 렌더를 대체한다.
 *
 *   · 찌: 파츠 아이콘(32×32)을 카메라 빌보드(0.5배 스케일)로 — 로컬 내 찌(fishing_parts_v1 equip.bobber) 사용,
 *         다른 플레이어의 찌는 기본 외형(bobber_basic). 입질(DATA_BITING) 중에는 살짝 흔들림.
 *   · 바늘: 찌 아래 0.30블록에 hook_*.png 스프라이트(0.25배).
 *   · 낚싯줄: 바닐라와 같은 포물선 사그라짐 16분절 lineStrip · 색은 줄 파츠(line_*) 색.
 *   · 시작점은 FishingRodTipPos(1인칭 내 손 = 실제 모델 팁 · 다른 플레이어 = 대략 손 위치).
 *   · 텍스처: assets/raks_mobs/textures/entity/{bobber_*,hook_*}.png (fishing_parts 20종 중 10장).
 */
public class FishingHookKitRenderer extends EntityRenderer<FishingHook> {
    private static final String[] BOBBERS = { "bobber_basic", "bobber_hole", "bobber_bar", "bobber_led", "bobber_carbon" };
    private static final String[] HOOKS = { "hook_iron", "hook_barbed", "hook_double", "hook_carbon", "hook_titanium" };

    public FishingHookKitRenderer(EntityRendererProvider.Context ctx) {
        super(ctx);
    }

    @Override
    public ResourceLocation getTextureLocation(FishingHook entity) {
        return tex("bobber_basic");
    }

    private static ResourceLocation tex(String name) {
        return ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "textures/entity/" + name + ".png");
    }

    private static String normalized(String name, String[] allowed, String fallback) {
        if (name != null) {
            for (String s : allowed) if (s.equals(name)) return name;
        }
        return fallback;
    }

    @Override
    public void render(FishingHook hook, float entityYaw, float partialTick, PoseStack poseStack,
                       MultiBufferSource buffer, int packedLight) {
        Player owner = hook.getPlayerOwner();
        if (owner == null) return;
        Minecraft mc = Minecraft.getInstance();
        boolean local = mc != null && owner == mc.player;
        String bobber = local ? normalized(FishingRodTipPos.localBobber, BOBBERS, "bobber_basic") : "bobber_basic";
        String hookName = local ? normalized(FishingRodTipPos.localHook, HOOKS, "hook_iron") : "hook_iron";
        String lineName = local ? FishingRodTipPos.localLine : "line_nylon";
        try {
            // ── ① 낚싯줄 (바닐라와 같은 포물선 사그라짐 · 16분절) ──
            Vec3 hand = local ? FishingRodTipPos.firstPersonTipOrNull(owner, partialTick) : null;
            if (hand == null) hand = FishingRodTipPos.thirdPersonHand(owner, partialTick);
            Vec3 hookTop = hook.getPosition(partialTick).add(0.0, 0.25, 0.0);
            float dx = (float) (hand.x - hookTop.x);
            float dy = (float) (hand.y - hookTop.y);
            float dz = (float) (hand.z - hookTop.z);
            int col = FishingRodTipPos.lineColor(lineName);
            int r = (col >> 16) & 0xFF, g = (col >> 8) & 0xFF, b = col & 0xFF;
            PoseStack.Pose linePose = poseStack.last();
            VertexConsumer lineBuf = buffer.getBuffer(RenderType.lineStrip());
            for (int i = 0; i < 16; i++) {
                stringVertex(dx, dy, dz, lineBuf, linePose, i / 16.0F, (i + 1) / 16.0F, r, g, b);
            }

            // ── ② 찌 (카메라 빌보드 · 0.5배 스케일) ──
            float bob = 0.0F;
            try {
                if (hook.isInWater()) {
                    // 물 위에 떠 있을 때 미세한 상하 흔들림
                    bob = 0.02F * Mth.sin((hook.tickCount + partialTick) * 0.35F);
                }
            } catch (Throwable ignored) {}
            poseStack.pushPose();
            poseStack.translate(0.0, bob, 0.0);
            poseStack.scale(0.5F, 0.5F, 0.5F);
            try { poseStack.mulPose(this.entityRenderDispatcher.cameraOrientation()); } catch (Throwable ignored) {}
            PoseStack.Pose bp = poseStack.last();
            int light = ("bobber_led".equals(bobber)) ? LightTexture.FULL_SKY : packedLight;
            VertexConsumer bobBuf = buffer.getBuffer(RenderType.entityCutoutNoCull(tex(bobber)));
            quad(bobBuf, bp, light);
            poseStack.popPose();

            // ── ③ 바늘 (찌 아래 0.30블록 · 0.25배) ──
            poseStack.pushPose();
            poseStack.translate(0.0, -0.30F + bob, 0.0);
            poseStack.scale(0.25F, 0.25F, 0.25F);
            try { poseStack.mulPose(this.entityRenderDispatcher.cameraOrientation()); } catch (Throwable ignored) {}
            PoseStack.Pose hp = poseStack.last();
            VertexConsumer hookBuf = buffer.getBuffer(RenderType.entityCutoutNoCull(tex(hookName)));
            quad(hookBuf, hp, packedLight);
            poseStack.popPose();
        } catch (Throwable t) {
            // 렌더 실패가 클라를 죽이지 않게 — 첫 1회만 로그
            if (!warned) {
                warned = true;
                RaksMobs.LOGGER.error("[raks_mobs] FishingHookKitRenderer 오류", t);
            }
        }
    }

    private static boolean warned = false;

    /** 카메라 정면 빌보드 사각형 1장 — 바닐라 FishingHookRenderer.vertex 와 같은 꼭짓점(스케일 적용 후 −0.5..0.5 · uv 0..1). */
    private static void quad(VertexConsumer vc, PoseStack.Pose pose, int light) {
        vertex(vc, pose, light, 0.0F, 0.0F, 0, 1);
        vertex(vc, pose, light, 1.0F, 0.0F, 1, 1);
        vertex(vc, pose, light, 1.0F, 1.0F, 1, 0);
        vertex(vc, pose, light, 0.0F, 1.0F, 0, 0);
    }

    private static void vertex(VertexConsumer vc, PoseStack.Pose pose, int light, float x, float y, int u, int v) {
        vc.addVertex(pose, x - 0.5F, y - 0.5F, 0.0F)
                .setColor(-1)
                .setUv((float) u, (float) v)
                .setOverlay(OverlayTexture.NO_OVERLAY)
                .setLight(light)
                .setNormal(pose, 0.0F, 1.0F, 0.0F);
    }

    /** 바닐라 FishingHookRenderer.stringVertex 와 같은 식 (포물선 사그라짐 + 분절 법선). */
    private static void stringVertex(float dx, float dy, float dz, VertexConsumer vc, PoseStack.Pose pose, float f0, float f1, int r, int g, int b) {
        float x0 = dx * f0;
        float y0 = (dy * f0 * f0 + f0) * 0.5F + 0.25F;
        float z0 = dz * f0;
        float x1 = dx * f1 - x0;
        float y1 = (dy * f1 * f1 + f1) * 0.5F + 0.25F - y0;
        float z1 = dz * f1 - z0;
        float len = Mth.sqrt(x1 * x1 + y1 * y1 + z1 * z1);
        if (len > 1.0E-6F) {
            x1 /= len; y1 /= len; z1 /= len;
        }
        vc.addVertex(pose, x0, y0, z0)
                .setColor(r, g, b, 255)
                .setNormal(pose, x1, y1, z1);
    }
}
