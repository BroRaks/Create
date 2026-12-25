package com.raks.mobs.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 🚫 Weapons of Miracles(wom) 자연 루팅 차단 — 생활 월드에서 wom 아이템을 구조물 상자·스킬북 드롭으로 얻을 수 없게 한다.
 *
 *  · WOMChestLootTables.modifyVanillaLootPools(LootTableLoadEvent) — 바닐라 상자(요새 회랑·교차로 등)에
 *    wom:* 루인/에메랄드 장신구 풀을 코드로 끼워 넣는다(WOM jar 에 loot_table JSON 이 없고 전부 코드 주입).
 *    데이터팩으로 덮어쓸 수 없어 이 메서드 진입 자체를 취소한다.
 *  · WOMLootDropTables.SkillLootDrop(RegisterMobSkillBookLootTableEvent) — 몹 스킬북 루트에 wom 스킬북을 추가한다 → 취소.
 *  · 대상 클래스가 없는 환경(WoM 미설치)에서는 믹스인이 조용히 건너뛴다(raks_mobs.mixins.json defaultRequire 0).
 *  · wom 은 LootTableLoadEvent 말고도 mobs 자체 드롭은 LivingDropsEvent(CombatAddonDropBlock_Server_v1.js)가 2차로 거른다.
 */
@Mixin(targets = "reascer.wom.world.loot.WOMChestLootTables")
public abstract class WomLootBlockMixin {
    @Inject(method = "modifyVanillaLootPools(Lnet/neoforged/neoforge/event/LootTableLoadEvent;)V",
            at = @At("HEAD"), cancellable = true, remap = false)
    private static void raks_mobs$blockWomChestLoot(CallbackInfo ci) {
        ci.cancel();
    }
}
