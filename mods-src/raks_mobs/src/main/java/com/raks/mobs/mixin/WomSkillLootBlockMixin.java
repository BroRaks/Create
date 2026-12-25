package com.raks.mobs.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 🚫 Weapons of Miracles(wom) 스킬북 몹 드롭 테이블 차단 — WOMLootDropTables.SkillLootDrop(RegisterMobSkillBookLootTableEvent) 취소.
 * (2026-12-25 — wom:* 아이템 자연 획득 차단 · Epic Fight 스킬북 드롭 자체도 epicDrop=false 로 OFF)
 */
@Mixin(targets = "reascer.wom.world.loot.WOMLootDropTables")
public abstract class WomSkillLootBlockMixin {
    @Inject(method = "SkillLootDrop(Lyesman/epicfight/api/event/types/registry/RegisterMobSkillBookLootTableEvent;)V",
            at = @At("HEAD"), cancellable = true, remap = false)
    private static void raks_mobs$blockWomSkillLoot(CallbackInfo ci) {
        ci.cancel();
    }
}
