package com.raks.mobs.client.armor;

import net.minecraft.world.item.Item;
import software.bernie.geckolib.animatable.GeoItem;
import software.bernie.geckolib.animatable.instance.AnimatableInstanceCache;
import software.bernie.geckolib.animatable.instance.SingletonAnimatableInstanceCache;
import software.bernie.geckolib.animation.AnimatableManager;

/**
 * 4직업 기본 갑옷 3D 렌더 전용 자리표시자(등록하지 않는 더미 Item).
 *
 * 기존 kubejs 방어구 16종(kubejs:warrior_helmet 등)은 KubeJS 가 만든 바닐라 ArmorItem 이라
 * GeoItem 이 아니다. GeoArmorRenderer&lt;T extends Item &amp; GeoItem&gt; 는 렌더 도중 animatable 을
 * GeoItem 으로 캐스팅하므로(actuallyRender · getAnimatable 브리지), 실제 아이템 대신 이 더미를
 * animatable 슬롯에 넣어 GeckoLib 내부 캐스트를 모두 통과시킨다. 텍스처·모델·상태는 전부
 * JobArmorGeoModel · currentStack(진짜 kubejs 아이템) 에서 나온다.
 */
public class JobArmorPlaceholderItem extends Item implements GeoItem {
    private final AnimatableInstanceCache cache = new SingletonAnimatableInstanceCache(this);

    public JobArmorPlaceholderItem() {
        super(new Item.Properties());
    }

    @Override
    public void registerControllers(AnimatableManager.ControllerRegistrar controllers) {
        // 정적 갑옷 — 애니메이션 컨트롤러 없음
    }

    @Override
    public AnimatableInstanceCache getAnimatableInstanceCache() {
        return cache;
    }
}
