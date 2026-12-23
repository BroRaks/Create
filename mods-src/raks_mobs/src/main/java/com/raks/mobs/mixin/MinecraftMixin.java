package com.raks.mobs.mixin;

import com.raks.mobs.client.combat.CombatHitstop;
import net.minecraft.client.Minecraft;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 저스트 패링 순간의 짧은 히트스톱(≈80ms · 최대 150ms) — 클라이언트 틱만 잠깐 멈춘다.
 * 렌더는 계속 돌아 같은 화면이 정지된 듯 보이고, 마감 시각이 지나면 즉시 재개된다.
 */
@Mixin(Minecraft.class)
public abstract class MinecraftMixin {
    @Inject(method = "tick()V", at = @At("HEAD"), cancellable = true)
    private void raks_mobs$combatHitstop(CallbackInfo ci) {
        try {
            if (CombatHitstop.active()) ci.cancel();
        } catch (Throwable ignored) {}
    }
}
