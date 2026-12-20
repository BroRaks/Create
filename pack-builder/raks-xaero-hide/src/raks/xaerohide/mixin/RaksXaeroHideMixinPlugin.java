package raks.xaerohide.mixin;

import java.util.List;
import java.util.Set;
import org.objectweb.asm.tree.ClassNode;
import org.spongepowered.asm.mixin.extensibility.IMixinConfigPlugin;
import org.spongepowered.asm.mixin.extensibility.IMixinInfo;

/**
 * Xaero's Minimap / Xaero's World Map 이 실제로 존재할 때만 해당 믹신을 적용한다.
 *
 * <p>두 모드 모두 모드 의존성이 optional 이라, 한쪽(또는 둘 다) 없는 서버/클라이언트에서도
 * 이 모드는 안전하게 로드되어야 한다. 믹신 대상(Xaero 클래스)이 없으면 그 믹신만 건너뛴다.
 * 판별은 jar 리소스 존재 여부(클래스 로딩 없음)를 먼저 보고, 안 되면 대표 클래스 Class.forName 으로 보완한다.
 */
public final class RaksXaeroHideMixinPlugin implements IMixinConfigPlugin {

    private static final String MINIMAP_PACKAGE = "raks.xaerohide.mixin.minimap.";
    private static final String WORLDMAP_PACKAGE = "raks.xaerohide.mixin.worldmap.";

    private static final String MINIMAP_RESOURCE = "xaero/common/HudMod.class";
    private static final String MINIMAP_CLASS = "xaero.common.HudMod";
    private static final String WORLDMAP_RESOURCE = "xaero/map/WorldMap.class";
    private static final String WORLDMAP_CLASS = "xaero.map.WorldMap";

    @Override
    public void onLoad(String mixinPackage) {
    }

    @Override
    public String getRefMapperConfig() {
        return null;
    }

    @Override
    public boolean shouldApplyMixin(String targetClassName, String mixinClassName) {
        if (mixinClassName == null) {
            return false;
        }
        if (mixinClassName.startsWith(MINIMAP_PACKAGE)) {
            return present(MINIMAP_RESOURCE, MINIMAP_CLASS);
        }
        if (mixinClassName.startsWith(WORLDMAP_PACKAGE)) {
            return present(WORLDMAP_RESOURCE, WORLDMAP_CLASS);
        }
        return false;
    }

    @Override
    public void acceptTargets(Set<String> myTargets, Set<String> otherTargets) {
    }

    @Override
    public List<String> getMixins() {
        return null;
    }

    @Override
    public void preApply(String targetClassName, ClassNode targetClass, String mixinClassName, IMixinInfo mixinInfo) {
    }

    @Override
    public void postApply(String targetClassName, ClassNode targetClass, String mixinClassName, IMixinInfo mixinInfo) {
    }

    private static boolean present(String resourcePath, String className) {
        ClassLoader loader = RaksXaeroHideMixinPlugin.class.getClassLoader();
        if (loader == null) {
            loader = Thread.currentThread().getContextClassLoader();
        }
        if (loader != null) {
            if (loader.getResource(resourcePath) != null) {
                return true;
            }
        }
        try {
            Class.forName(className, false, loader);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }
}
