package com.raks.mobs.client.fish;

import net.minecraft.client.Minecraft;
import software.bernie.geckolib.animatable.GeoAnimatable;
import software.bernie.geckolib.animatable.instance.AnimatableInstanceCache;
import software.bernie.geckolib.animation.AnimatableManager;
import software.bernie.geckolib.animation.AnimationController;
import software.bernie.geckolib.animation.PlayState;
import software.bernie.geckolib.animation.RawAnimation;
import software.bernie.geckolib.util.GeckoLibUtil;

import java.util.HashMap;
import java.util.Map;

/**
 * 🐟 낚시 3D 물고기 22종 GeckoLib 애니메이블 — base 별 싱글턴.
 *
 *   · 같은 어종이라도 손에 들 때(idle)와 양손 번쩍 자랑(swing)의 애니메이션 상태가 따로 놀도록
 *     (base, swing) 조합마다 인스턴스 1개를 캐시한다. GeoRenderer 의 인스턴스 id = hashCode() 라서
 *     싱글턴이어야 프레임 사이에 애니메이션 틱이 이어진다.
 *   · 애니메이션 파일: raks_mobs:animations/entity/fish_<base>.animation.json (idle · swing 루프)
 */
public final class FishAnimatable implements GeoAnimatable {
    private static final Map<String, FishAnimatable> CACHE = new HashMap<>();

    private final String base;
    private final boolean swing;
    private final AnimatableInstanceCache cache = GeckoLibUtil.createInstanceCache(this);

    private FishAnimatable(String base, boolean swing) {
        this.base = base;
        this.swing = swing;
    }

    public static FishAnimatable of(String base, boolean swing) {
        String key = base + (swing ? "|swing" : "|idle");
        FishAnimatable a = CACHE.get(key);
        if (a == null) {
            a = new FishAnimatable(base, swing);
            CACHE.put(key, a);
        }
        return a;
    }

    public String base() {
        return base;
    }

    @Override
    public void registerControllers(AnimatableManager.ControllerRegistrar controllers) {
        controllers.add(new AnimationController<>(this, "fish", 3, state -> {
            state.setAndContinue(RawAnimation.begin().thenLoop(swing ? "swing" : "idle"));
            return PlayState.CONTINUE;
        }));
    }

    @Override
    public AnimatableInstanceCache getAnimatableInstanceCache() {
        return cache;
    }

    @Override
    public double getTick(Object animatable) {
        Minecraft mc = Minecraft.getInstance();
        return mc != null && mc.level != null ? (double) mc.level.getGameTime() : 0.0;
    }
}
