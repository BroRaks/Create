package org.spongepowered.asm.mixin.injection;

import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

/** Compile-time stub of Mixin's {@code @Redirect}. */
@Retention(RetentionPolicy.RUNTIME)
public @interface Redirect {
    String[] method() default {};
    String[] target() default {};
    At[] at();
    int require() default 1;
    int expect() default 1;
    boolean remap() default true;
}
