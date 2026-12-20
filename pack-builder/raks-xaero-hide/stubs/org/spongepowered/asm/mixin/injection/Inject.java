package org.spongepowered.asm.mixin.injection;

import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

/** Compile-time stub of Mixin's {@code @Inject}. */
@Retention(RetentionPolicy.RUNTIME)
public @interface Inject {
    String[] method() default {};
    String[] target() default {};
    At[] at();
    boolean cancellable() default false;
    int require() default 1;
    int expect() default 1;
    boolean remap() default true;
}
