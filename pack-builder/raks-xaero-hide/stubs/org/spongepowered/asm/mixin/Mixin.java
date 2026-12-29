package org.spongepowered.asm.mixin;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Compile-time stub of SpongePowered Mixin's {@code @Mixin} (provided by the Mixin runtime at game start).
 *
 * <p>★ 2026-12-29 — 수명을 반드시 {@link RetentionPolicy#CLASS} 로 맞춘다.
 * 실제 Mixin 런타임(sponge-mixin 의 org.spongepowered.asm.mixin.Mixin)은
 * {@code @Retention(RetentionPolicy.CLASS)} 라서 클래스 파일의 RuntimeInvisibleAnnotations 에서만 읽는다
 * (MixinInfo.readPriority → Annotations.getInvisible(classNode, Mixin.class)).
 * 여기를 RUNTIME 으로 두면 컴파일된 모든 믹신이 RuntimeVisibleAnnotations 로만 기록돼
 * 게임 시작 때 "The mixin '...' is missing an @Mixin annotation" 오류로 전부 무시된다
 * (raks-xaero-hide 1.0.0~1.2.0 이 이 문제로 아예 적용되지 않았다).
 */
@Retention(RetentionPolicy.CLASS)
@Target(ElementType.TYPE)
public @interface Mixin {
    Class<?>[] value() default {};
    String[] targets() default {};
    int priority() default 1000;
    boolean remap() default true;
}
