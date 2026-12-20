package org.spongepowered.asm.mixin.injection;

import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

/** Compile-time stub of Mixin's {@code @At}. */
@Retention(RetentionPolicy.RUNTIME)
public @interface At {
    String value();
    String target() default "";
    int ordinal() default -1;
    boolean remap() default true;
}
