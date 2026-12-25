package com.raks.mobs.client;

import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.entity.TriObsidianDragon;
import net.minecraft.client.renderer.entity.EntityRendererProvider;
import software.bernie.geckolib.renderer.GeoEntityRenderer;

/**
 * 삼두 흑요석 드래곤 전용 GeckoLib 렌더러.
 *
 *  · 모델(tri_obsidian_dragon.geo.json)의 원점은 가슴(앞몸통, z=42px)에 있고
 *    나머지 몸통·꼬리가 +Z(뒤)로 261px(16.3블록), 머리 3개가 -Z(앞)로 85px(5.3블록) 뻗는다.
 *    → 엔티티 히트박스(6.0 × 5.8) 중심과 몸통 중앙을 맞추기 위해,
 *      요 회전(applyRotations) 뒤 모델 로컬 Z 로 -5.5블록(모델 rest 중심 88.13px) 이동시킨다.
 *      결과: 머리 10.8블록 앞 ~ 꼬리 끝 10.8블록 뒤 (전장 21.6블록 대칭).
 *  · AutoGlowingGeoLayer 가 textures/entity/tri_obsidian_dragon_glowmask.png 발광 레이어를 붙인다.
 */
public class TriObsidianDragonRenderer extends GeoEntityRenderer<TriObsidianDragon> {
    /** 모델 rest 경계 z -84.83..261.09px 의 중심 88.13px = 5.51블록. */
    public static final float CENTER_Z_OFFSET = -5.5F;
    /** 2026-12-25 형락님 — 드래곤 사이즈 ×2.0 (플레이어 대비 압도적 거대 사이즈). */
    public static final float MODEL_SCALE = 2.0F;

    public TriObsidianDragonRenderer(EntityRendererProvider.Context ctx) {
        super(ctx, new RakGeoModel<TriObsidianDragon>("tri_obsidian_dragon"));
        this.withScale(MODEL_SCALE);
    }

    @Override
    protected void applyRotations(TriObsidianDragon animatable, PoseStack poseStack, float ageInTicks,
                                  float rotationYaw, float partialTick, float scale) {
        super.applyRotations(animatable, poseStack, ageInTicks, rotationYaw, partialTick, scale);
        // 요 회전이 적용된 뒤라 로컬 Z 이동 = 드래곤의 앞뒤 방향 이동.
        // (이 translate 는 preRender 스케일보다 먼저 적용되므로 ×2 스케일을 직접 곱해 중심을 맞춘다)
        poseStack.translate(0.0F, 0.0F, CENTER_Z_OFFSET * MODEL_SCALE);
    }
}
