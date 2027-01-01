// kubejs/server_scripts/RpgBossPartyScale_Server_v1.js
// ⚔️ 레이드 보스 참가 인원수 스케일링 — 독립 서버 스크립트 (2026-12-28)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   ① RRPG 보스 전용 차원(kubejs:rrpg_boss)의 레이드 보스만, 보스 반경 RANGE(96)블록 안의
//      "살아 있는 비-관전 · 비-크리에이티브 플레이어" 수 n(최소 1 · 상한 MAX_PLAYERS=8)을 센다.
//      · 대상 태그: BOSS_TAGS (rrpg_boss · rrpg_boss_spore · rrpg_boss_void · rrpg_dragon_boss)
//      · 제외 태그: EXCLUDE_TAGS (쫄·소환수·허수아비 rrpg_boss_add · rrpg_boss_minion · rrpg_dummy)
//      · 생활 월드(오버월드 등)는 LevelEvents.tick 이 kubejs:rrpg_boss 차원에만 붙어 부하 0.
//   ② 인원수가 늘면 표(BOSS_SCALE_CFG)대로 보스가 강해진다 — 1인 기준에서 "다시 계산"하지 않고
//      항상 "원본 기본값 × 표 배율" 로만 계산하므로 중복 곱셈이 절대 없다.
//       1인 ×1.00 / 2인 ×1.65 / 3인 ×2.30 / 4인 ×2.95 / 5인 ×3.60 / 6인 ×4.25 / 7인 ×4.90 / 8인 ×5.55
//       공격력 1.00 / 1.12 / 1.24 / 1.36 / 1.48 / 1.60 / 1.72 / 1.84
//       방어   +0   / +2.0 / +4.0 / +6.0 / +8.0 / +10.0 / +12.0 / +14.0   (2027-01-01 +1.5→+2/인 · RRPG 방어력 = ARMOR_TOUGHNESS)
//   ③ 단조 증가 — 도중 퇴장·사망으로 n 이 줄어도 이미 올라간 스케일은 절대 낮추지 않는다.
//   ④ 원본 기본 스탯은 엔티티 persistentData 에 전투/개체당 최초 1회만 기록한다
//      (raks_scale_base_hp · raks_scale_base_atk · raks_scale_base_armor · raks_scale_n).
//   ⑤ 체력 비율 보존 — max 쪽을 올릴 때 curHp/oldMax 비율을 그대로 새 체력에 옮긴다(풀피는 풀피).
//   ⑥ 기존 보스 스크립트 무변경 — 각 보스 스크립트의 공개 API 를 빌려 쓴다.
//      · 공허의 꽃(RpgBossVoid): 매 10틱 ensureBossStats 가 FIGHT.hpMax/atk 로 속성을 되돌리므로
//        global.RpgBossVoid.srv.state() 의 FIGHT.hpMax · atk · hpMult · atkMult · partySize 를 갱신하고
//        보스바(rrpg_void:blossom) max 명령을 다시 보낸다. 기존 입장 파티 스케일(1.45/1.85/2.25)은
//        새 표로 대체(정규화)한다 — 최종 배율 = max(기존 입장 배율, 새 표 배율).
//      · 균사체 포자 군주(RpgBossSpore): 가상 체력 풀(persistentData raks_boss_max_hp / raks_boss_hp)과
//        FIGHT.hpMax · hpMult · atkMult 를 갱신하고 syncBossRealHp(엔티티) 를 호출, 보스바 max 도 갱신.
//        오염 데미지는 diff.dmgMult × FIGHT.atkMult 라 fight.atkMult 로 공격력 배율이 그대로 먹는다.
//      · 삼두 흑요석 드래곤 · 추후 신규 보스(어댑터 없음): 속성 모디파이어(ADD_MULTIPLIED_BASE / ADD_VALUE)
//        raks:boss_party_scale_hp · _atk · _armor 를 붙인다(영구 모디파이어 우선, 재로드에도 유지).
//        드래곤 포격 화염구처럼 ATTACK_DAMAGE 를 안 읽는 보스 투사체·마법 피해는 beforeHurt 에서
//        raks_scale_atk_mult 을 한 번 곱한다(근접·mobAttack 패턴은 제외 — 이중 곱셈 0).
//        공허의 꽃(BOMD void_blossom)은 꽃잎 칼날·포자탄 '직격' 투사체(thrown)도 원본 모드가
//        owner.getAttributeValue(ATTACK_DAMAGE) 를 그대로 피해로 쓰므로 beforeHurt 보정에서 제외한다
//        (ATTACK_DAMAGE 에 이미 파티 atkMult 가 들어 있어 이중 곱셈이 된다 · 2027-01-01).
//      · 쫄/소환수는 태그로 제외. 추후 보스가 자체 스케일을 갖고 있으면
//        global.RaksBossScale.registerAdapter(fn) 로 어댑터를 붙일 수 있다.
//   ⑦ 상향될 때 반경 내 참가자에게 액션바 1줄:
//      §6[레이드 보정] §f참가 4인 §7· §c체력 ×2.95 §7· §e공격력 ×1.36 §7· §b방어 +6
//   ⑧ 공개 API: global.RaksBossScale.getConfig() · calcMult(n) · getBossState(entity)
//      (디버그: scanNow(server) · checkBossNow(server, level, entity) · registerAdapter(fn))
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음(BS 속성만).
(function () {
  'use strict'

  var BS = (typeof global !== 'undefined' && global) ? global.RaksBossScale : null
  if (!BS) {
    console.error('[레이드보정] startup_scripts/RpgBossPartyScale_Shared_v1.js 가 없습니다 — 파일을 넣고 게임을 "재시작"하세요.')
    return
  }

  var TAG = '[레이드보정]'

  // ══════════════════════════════════════════════════════════════
  //  설정 테이블 — 숫자만 바꾸면 된다
  // ══════════════════════════════════════════════════════════════
  var BOSS_SCALE_CFG = {
    BOSS_DIM: 'kubejs:rrpg_boss',                                 // 보스 전용 차원
    BOSS_TAGS: ['rrpg_boss', 'rrpg_boss_spore', 'rrpg_boss_void', 'rrpg_dragon_boss'],
    EXCLUDE_TAGS: ['rrpg_boss_add', 'rrpg_boss_minion', 'rrpg_dummy'],  // 쫄·소환수·허수아비 제외
    RANGE: 96,                                                    // 보스 기준 참가 집계 반경(블록)
    MIN_PLAYERS: 1,
    MAX_PLAYERS: 8,                                               // 8인 초과는 8인 상한으로 고정
    HP_PER_EXTRA: 0.65,                                           // 추가 1인당 체력 배율 +
    ATK_PER_EXTRA: 0.12,                                          // 추가 1인당 공격력 배율 +
    ARMOR_PER_EXTRA: 2.0,                                         // 추가 1인당 RRPG 방어(고정값) + (2027-01-01 def/(def+50) 개편 · 기존 1.5→2.0)
    TICK_PERIOD: 20,                                              // 주기 점검(틱 = 1초)
    SPAWN_DELAY_TICKS: 5,                                         // 스폰 감지 후 보스 스크립트 초기화 대기(틱)
    MESSAGE: true                                                 // 상향 안내 액션바
  }

  // ── persistentData 키 (원본 기본 스탯은 최초 1회만 기록) ─────────
  var K_BASE_HP = 'raks_scale_base_hp'
  var K_BASE_ATK = 'raks_scale_base_atk'
  var K_BASE_ARMOR = 'raks_scale_base_armor'
  var K_N = 'raks_scale_n'
  var K_HP_MULT = 'raks_scale_hp_mult'
  var K_ATK_MULT = 'raks_scale_atk_mult'
  var K_ARMOR_ADD = 'raks_scale_armor_add'
  var K_MODE = 'raks_scale_mode'
  var K_REF = 'raks_scale_fight_ref'
  var K_ENTRY_HP = 'raks_scale_entry_hp_mult'
  var K_ENTRY_ATK = 'raks_scale_entry_atk_mult'
  var K_ENTRY_N = 'raks_scale_entry_n'

  // ── 전용 속성 모디파이어 ID (보스 스크립트 ID 와 겹치지 않음) ────
  var MOD_HP = 'raks:boss_party_scale_hp'
  var MOD_ATK = 'raks:boss_party_scale_atk'
  var MOD_ARMOR = 'raks:boss_party_scale_armor'
  // 2027-01-01 RRPG 방어 개편 — 보스 RRPG 방어력 저장·동기화 채널. 바닐라 ARMOR 는 0으로 막고 이 속성에 방어력을 둔다.
  //   (ARMOR 가 0이면 ARMOR_TOUGHNESS 는 바닐라 경감에 영향 없음 · RpgGearStats_Server 의 Pre(LOWEST) 훅이 def/(def+50) 적용)
  var ATTR_DEF = 'ARMOR_TOUGHNESS'

  // ── 가상 체력 풀 키 (RpgBossSpore_Server_v1.js 와 동일) ─────────
  var VK_MAX = 'raks_boss_max_hp'
  var VK_HP = 'raks_boss_hp'

  // ── 보스바 ID ──────────────────────────────────────────────────
  var SPORE_BOSSBAR_BASE = 'rrpg_spore:lord'
  var VOID_BOSSBAR_FALLBACK = 'rrpg_void:blossom'

  // ── 장시간 상태 ────────────────────────────────────────────────
  var TICK = 0
  var PENDING = []
  var WARNED = {}

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(key, fn) {
    try { return fn() } catch (e) { warnOnce(key, e); return null }
  }

  // ── 자바 클래스 ────────────────────────────────────────────────
  function loadClass(name) { try { return Java.loadClass(name) } catch (e) { return null } }
  var MobClsPS = null
  try { MobClsPS = Java.loadClass('net.minecraft.world.entity.Mob') } catch (eMobPS) { MobClsPS = null }
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var AttrModCls = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
  var AttrOpCls = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
  var ResourceLocCls = loadClass('net.minecraft.resources.ResourceLocation')
  var OP_ADD = AttrOpCls ? AttrOpCls.ADD_VALUE : null
  var OP_MULT_BASE = AttrOpCls ? AttrOpCls.ADD_MULTIPLIED_BASE : null

  // ── 공통 도우미 ────────────────────────────────────────────────
  function round2(v) { return Math.round(Number(v) * 100) / 100 }
  function safeNum(v, def) { var n = Number(v); return (isFinite(n)) ? n : def }
  function fmtNum(v) { return String(Math.round(Number(v) * 100) / 100) }

  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }
  function entityDimId(ent) {
    if (!ent) return ''
    var d = ''
    try { d = levelDimId(ent.level) } catch (e1) {}
    if (d) return d
    try { d = levelDimId(ent.getLevel()) } catch (e2) {}
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }
  function collectInto(src, out) {
    if (!src) return
    try {
      var it = src.iterator()
      while (it.hasNext()) out.push(it.next())
      return
    } catch (e2) {}
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
        return
      }
    } catch (e1) {}
    try {
      if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) out.push(src[j])
      }
    } catch (e3) {}
  }
  function playersOf(server) {
    var out = []
    if (!server) return out
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) { try { collectInto(server.getPlayers(), out) } catch (e2) {} }
    if (out.length === 0) { try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {} }
    return out
  }
  function nameOf(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    return '플레이어'
  }
  function actionBar(p, text) {
    try {
      if (!p) return
      if (typeof p.displayClientMessage === 'function') { p.displayClientMessage(Text.of(String(text)), true); return }
    } catch (e0) {}
    try { if (p && typeof p.tell === 'function') p.tell(String(text)) } catch (e1) {}
  }
  function hasTag(ent, tag) {
    try {
      var tags = ent.getTags()
      if (!tags) return false
      var it = tags.iterator()
      var n = 0
      while (it.hasNext() && n < 64) {
        n++
        if (String(it.next()) === tag) return true
      }
    } catch (e) {}
    return false
  }
  function entityKey(ent) {
    try {
      var id = Number(ent.getId())
      if (isFinite(id)) return Math.floor(id)
    } catch (e0) {}
    return -1
  }
  function isRemovedEnt(ent) {
    try { if (ent && typeof ent.isRemoved === 'function') return !!ent.isRemoved() } catch (e0) {}
    return !ent
  }
  function alive(p) {
    if (!p) return false
    try { if (typeof p.isAlive === 'function') return !!p.isAlive() } catch (e0) {}
    try { return Number(p.getHealth()) > 0 } catch (e1) {}
    return true
  }
  function isCreative(p) {
    try { if (typeof p.isCreative === 'function' && p.isCreative()) return true } catch (e0) {}
    return false
  }
  function isSpectator(p) {
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) return true } catch (e0) {}
    return false
  }
  function isLivingAlive(ent) {
    if (!ent || isRemovedEnt(ent)) return false
    try {
      if (typeof ent.isAlive === 'function') return !!ent.isAlive()
    } catch (e0) {}
    try { return Number(ent.getHealth()) > 0 } catch (e1) {}
    return true
  }
  // ── 성능: 엔티티 타입 문자열 'ns:path' 파싱 — 정규식 제거 · 결과 캐시 ──
  var TYPE_ID_CACHE = {}
  function parseTypeLower(raw) {
    if (!raw) return ''
    var key = String(raw)
    var hit = TYPE_ID_CACHE[key]
    if (hit !== undefined) return hit
    var s = key
    var n = s.length
    var out = ''
    var colon = s.indexOf(':')
    while (colon >= 0) {
      var ls = colon
      while (ls > 0) {
        var lc = s.charCodeAt(ls - 1)
        if ((lc >= 97 && lc <= 122) || (lc >= 65 && lc <= 90) || (lc >= 48 && lc <= 57) || lc === 95 || lc === 46 || lc === 45) ls--
        else break
      }
      var re = colon + 1
      while (re < n) {
        var rc = s.charCodeAt(re)
        if ((rc >= 97 && rc <= 122) || (rc >= 65 && rc <= 90) || (rc >= 48 && rc <= 57) || rc === 95 || rc === 47 || rc === 46 || rc === 45) re++
        else break
      }
      if (ls < colon && re > colon + 1) {
        out = (s.substring(ls, colon) + ':' + s.substring(colon + 1, re)).toLowerCase()
        break
      }
      colon = s.indexOf(':', colon + 1)
    }
    if (n <= 96) TYPE_ID_CACHE[key] = out
    return out
  }
  function entityTypeIdOf(ent) {
    if (!ent) return ''
    var raw = ''
    try { var t = ent.type; if (t != null) raw = String(t) } catch (e1) {}
    if (!raw || raw === 'undefined' || raw === 'null') { try { var t2 = ent.getType(); if (t2 != null) raw = String(t2) } catch (e2) {} }
    if (!raw) return ''
    // 정규식 제거 — parseTypeLower 캐시 사용
    return parseTypeLower(raw)
  }
  function getMaxHpOf(ent) {
    try { return Number(ent.getMaxHealth()) } catch (e0) {}
    try { return attrCurValue(ent, 'MAX_HEALTH') } catch (e1) {}
    return 0
  }
  function getHpOf(ent) {
    try { return Number(ent.getHealth()) } catch (e0) {}
    return 0
  }
  function runCmd(server, c) {
    if (!server || typeof server.runCommandSilent !== 'function') return false
    try { server.runCommandSilent(String(c)); return true } catch (e) { return false }
  }
  function pdOf(ent) {
    try { return ent && ent.persistentData ? ent.persistentData : null } catch (e) { return null }
  }
  function pdGetStr(pd, key) {
    try { return String(pd.getString(key) || '') } catch (e) { return '' }
  }
  function pdGetNum(pd, key, def) {
    try {
      var v = Number(pd.getDouble(key))
      if (isFinite(v) && v !== 0) return v
    } catch (e0) {}
    try {
      var i = Number(pd.getInt(key))
      if (isFinite(i) && i !== 0) return i
    } catch (e1) {}
    return def
  }
  function pdGetInt(pd, key, def) {
    try {
      var v = Number(pd.getInt(key))
      if (isFinite(v) && v !== 0) return Math.floor(v)
    } catch (e0) {}
    try {
      var d = Number(pd.getDouble(key))
      if (isFinite(d) && d !== 0) return Math.floor(d)
    } catch (e1) {}
    return def
  }
  function pdPutNum(pd, key, v) { try { pd.putDouble(key, Number(v)) } catch (e) {} }
  function pdPutInt(pd, key, v) { try { pd.putInt(key, Math.floor(Number(v) || 0)) } catch (e) {} }
  function pdPutStr(pd, key, v) { try { pd.putString(key, String(v)) } catch (e) {} }

  // ── 속성 도우미 ────────────────────────────────────────────────
  function attrHolder(name) {
    if (!AttributesCls) return null
    try { return AttributesCls[name] || null } catch (e) { return null }
  }
  function attrInstance(ent, name) {
    var h = attrHolder(name)
    if (!ent || !h) return null
    try { return ent.getAttribute(h) } catch (e) { return null }
  }
  function attrBaseValue(ent, name) {
    var inst = attrInstance(ent, name)
    if (inst && typeof inst.getBaseValue === 'function') {
      try { var v = Number(inst.getBaseValue()); if (isFinite(v)) return v } catch (e) {}
    }
    return NaN
  }
  function attrCurValue(ent, name) {
    var inst = attrInstance(ent, name)
    if (inst && typeof inst.getValue === 'function') {
      try { var v = Number(inst.getValue()); if (isFinite(v)) return v } catch (e) {}
    }
    return NaN
  }
  function setAttrBaseValue(ent, name, v) {
    var inst = attrInstance(ent, name)
    if (inst && typeof inst.setBaseValue === 'function') {
      try { inst.setBaseValue(Number(v)); return true } catch (e) {}
    }
    return false
  }
  function makeResourceLocation(path) {
    if (!ResourceLocCls) return null
    try { return ResourceLocCls.parse(path) } catch (e) {}
    try {
      var cut = String(path).indexOf(':')
      if (cut < 0) return null
      return ResourceLocCls.fromNamespaceAndPath(String(path).substring(0, cut), String(path).substring(cut + 1))
    } catch (e2) {}
    return null
  }
  function removeOurModifier(ent, name, path) {
    var h = attrHolder(name)
    var id = makeResourceLocation(path)
    if (!ent || !h || !id) return
    try { ent.removeAttribute(h, id); return } catch (e0) {}
    var inst = attrInstance(ent, name)
    if (inst && typeof inst.removeModifier === 'function') {
      try { inst.removeModifier(id) } catch (e1) {}
    }
  }
  function applyOurModifier(ent, name, path, amount, op) {
    removeOurModifier(ent, name, path)
    var amt = Number(amount)
    if (!(Math.abs(amt) > 0.000001) || !op) return true
    var h = attrHolder(name)
    var id = makeResourceLocation(path)
    var inst = attrInstance(ent, name)
    if (!h || !id || !inst) return false
    if (AttrModCls) {
      // 영구 모디파이어 우선 — 청크 재로드·재접속에도 엔티티 NBT 에 남는다
      try {
        if (typeof inst.addPermanentModifier === 'function') {
          inst.addPermanentModifier(new AttrModCls(id, amt, op))
          return true
        }
      } catch (eP) {}
      try {
        if (typeof inst.addTransientModifier === 'function') {
          inst.addTransientModifier(new AttrModCls(id, amt, op))
          return true
        }
      } catch (eT) {}
    }
    try { ent.modifyAttribute(h, id, amt, op); return true } catch (eM) {}
    warnOnce('mod_' + path, '속성 모디파이어를 붙이지 못했습니다 (' + name + ')')
    return false
  }

  // ── 인원수 배율표 ──────────────────────────────────────────────
  function calcMult(n) {
    var k = Math.floor(Number(n) || 0)
    if (!(k >= BOSS_SCALE_CFG.MIN_PLAYERS)) k = BOSS_SCALE_CFG.MIN_PLAYERS
    if (k < 1) k = 1
    if (k > BOSS_SCALE_CFG.MAX_PLAYERS) k = BOSS_SCALE_CFG.MAX_PLAYERS
    var extra = k - 1
    return {
      n: k,
      hpMult: round2(1 + extra * BOSS_SCALE_CFG.HP_PER_EXTRA),
      atkMult: round2(1 + extra * BOSS_SCALE_CFG.ATK_PER_EXTRA),
      armorAdd: round2(extra * BOSS_SCALE_CFG.ARMOR_PER_EXTRA)
    }
  }

  function getConfig() {
    return {
      BOSS_DIM: BOSS_SCALE_CFG.BOSS_DIM,
      BOSS_TAGS: BOSS_SCALE_CFG.BOSS_TAGS.slice(),
      EXCLUDE_TAGS: BOSS_SCALE_CFG.EXCLUDE_TAGS.slice(),
      RANGE: BOSS_SCALE_CFG.RANGE,
      MIN_PLAYERS: BOSS_SCALE_CFG.MIN_PLAYERS,
      MAX_PLAYERS: BOSS_SCALE_CFG.MAX_PLAYERS,
      HP_PER_EXTRA: BOSS_SCALE_CFG.HP_PER_EXTRA,
      ATK_PER_EXTRA: BOSS_SCALE_CFG.ATK_PER_EXTRA,
      ARMOR_PER_EXTRA: BOSS_SCALE_CFG.ARMOR_PER_EXTRA,
      TICK_PERIOD: BOSS_SCALE_CFG.TICK_PERIOD,
      SPAWN_DELAY_TICKS: BOSS_SCALE_CFG.SPAWN_DELAY_TICKS,
      MESSAGE: BOSS_SCALE_CFG.MESSAGE
    }
  }

  // ── 보스 판정 ──────────────────────────────────────────────────
  function isExcludedTag(ent) {
    var ex = BOSS_SCALE_CFG.EXCLUDE_TAGS
    for (var i = 0; i < ex.length; i++) {
      if (hasTag(ent, ex[i])) return true
    }
    return false
  }
  function isBossEntity(ent) {
    if (!ent) return false
    if (isPlayerLike(ent)) return false
    // 2027-01-01: 태그 목록은 한 번만 읽는다 — 예전에는 후보 태그마다 getTags()·iterator 를 새로 만들었다.
    //   (= 포함 태그 중 하나 + 제외 태그 없음. 처음 64개까지만 보는 것도 hasTag 와 같다)
    var ex = BOSS_SCALE_CFG.EXCLUDE_TAGS
    var tags = BOSS_SCALE_CFG.BOSS_TAGS
    var excluded = false
    var boss = false
    try {
      var set = ent.getTags()
      if (!set) return false
      var it = set.iterator()
      var n = 0
      var t = ''
      while (it.hasNext() && n < 64) {
        n++
        t = String(it.next())
        if (!excluded && ex.indexOf(t) >= 0) excluded = true
        if (!boss && tags.indexOf(t) >= 0) boss = true
        if (excluded && boss) break
      }
    } catch (e) { return false }
    return boss && !excluded
  }

  // ── 반경 내 참가자 ─────────────────────────────────────────────
  function nearbyParticipants(server, boss) {
    var out = []
    var list = playersOf(server)
    var range = Number(BOSS_SCALE_CFG.RANGE) || 96
    var r2 = range * range
    for (var i = 0; i < list.length; i++) {
      var p = list[i]
      if (!p || !isPlayerLike(p)) continue
      if (entityDimId(p) !== BOSS_SCALE_CFG.BOSS_DIM) continue
      if (!alive(p)) continue
      if (isCreative(p)) continue
      if (isSpectator(p)) continue
      var dx = Number(p.x) - Number(boss.x)
      var dyy = Number(p.y) - Number(boss.y)
      var dz = Number(p.z) - Number(boss.z)
      if (!isFinite(dx) || !isFinite(dyy) || !isFinite(dz)) continue
      if (dx * dx + dyy * dyy + dz * dz > r2) continue
      out.push(p)
    }
    return out
  }

  // ── 보스 스크립트 전투 상태 어댑터 ──────────────────────────────
  function findFightAdapter(ent) {
    // 1) 공허의 꽃 — global.RpgBossVoid.srv.state() → FIGHT{hpMax, atk, hpMult, atkMult, partySize, boss}
    try {
      var V = (typeof global !== 'undefined' && global) ? global.RpgBossVoid : null
      var vs = V ? V.srv : null
      if (vs && typeof vs.state === 'function') {
        var vf = vs.state()
        if (vf && vf.boss && (vf.boss === ent || entityKey(vf.boss) === entityKey(ent))) {
          return { mode: 'void', api: vs, fight: vf, slot: '' }
        }
      }
    } catch (e1) {}
    // 2) 균사체 포자 군주 — global.RpgBossSpore.srv.stateOf(diffKey) → FIGHT (normal/easy/hard 슬롯)
    try {
      var SP = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
      var ss = SP ? SP.srv : null
      if (ss && typeof ss.stateOf === 'function') {
        var keys = (typeof ss.diffKeys === 'function') ? ss.diffKeys() : []
        for (var i = 0; i < keys.length; i++) {
          var f = ss.stateOf(keys[i])
          if (f && f.boss && (f.boss === ent || entityKey(f.boss) === entityKey(ent))) {
            return { mode: 'spore', api: ss, fight: f, slot: String(keys[i]) }
          }
        }
      }
    } catch (e2) {}
    // 3) 추후 보스 스크립트용 확장 어댑터 — global.RaksBossScale.registerAdapter(fn)
    try {
      var ad = BS.adapters
      if (ad && ad.length) {
        for (var j = 0; j < ad.length; j++) {
          var r = null
          try { r = ad[j](ent) } catch (eA) { r = null }
          if (r && r.mode && r.fight) return r
        }
      }
    } catch (e3) {}
    return null
  }

  function makeRef(mode, ent, fight, slot) {
    var ek = entityKey(ent)
    if (mode === 'void') return 'void:' + ek + ':' + String(fight && fight.startTick !== undefined ? fight.startTick : 0)
    if (mode === 'spore') return 'spore:' + slot + ':' + ek + ':' + String(fight && fight.startTick !== undefined ? fight.startTick : 0)
    if (mode === 'virtual') return 'virtual:' + ek
    return 'attr:' + ek
  }

  // ── 상태 읽기/쓰기 ─────────────────────────────────────────────
  function readState(pd) {
    var st = {}
    st.n = pdGetInt(pd, K_N, 0)
    st.hpMult = pdGetNum(pd, K_HP_MULT, 0)
    st.atkMult = pdGetNum(pd, K_ATK_MULT, 0)
    st.armorAdd = pdGetNum(pd, K_ARMOR_ADD, 0)
    st.mode = pdGetStr(pd, K_MODE)
    st.ref = pdGetStr(pd, K_REF)
    st.baseHp = pdGetNum(pd, K_BASE_HP, 0)
    st.baseAtk = pdGetNum(pd, K_BASE_ATK, 0)
    st.baseArmor = pdGetNum(pd, K_BASE_ARMOR, 0)
    st.entryHpMult = pdGetNum(pd, K_ENTRY_HP, 1)
    st.entryAtkMult = pdGetNum(pd, K_ENTRY_ATK, 1)
    st.entryN = pdGetInt(pd, K_ENTRY_N, 1)
    return st
  }
  function writeState(pd, st, includeBase) {
    pdPutInt(pd, K_N, st.n)
    pdPutNum(pd, K_HP_MULT, st.hpMult)
    pdPutNum(pd, K_ATK_MULT, st.atkMult)
    pdPutNum(pd, K_ARMOR_ADD, st.armorAdd)
    pdPutStr(pd, K_MODE, st.mode)
    pdPutStr(pd, K_REF, st.ref)
    if (includeBase) {
      pdPutNum(pd, K_BASE_HP, st.baseHp)
      pdPutNum(pd, K_BASE_ATK, st.baseAtk)
      pdPutNum(pd, K_BASE_ARMOR, st.baseArmor)
      pdPutNum(pd, K_ENTRY_HP, st.entryHpMult)
      pdPutNum(pd, K_ENTRY_ATK, st.entryAtkMult)
      pdPutInt(pd, K_ENTRY_N, st.entryN)
    }
  }

  // ── 원본 기본값 읽기 (새 전투·새 개체 최초 1회) ─────────────────
  function baseForNewState(ent, pd, mode, api, fight) {
    var out = { baseHp: 0, baseAtk: 0, baseArmor: 0, entryHpMult: 1, entryAtkMult: 1, entryN: 1 }
    var arm = attrBaseValue(ent, ATTR_DEF)
    out.baseArmor = isFinite(arm) ? arm : 0
    if (mode === 'void' || mode === 'spore') {
      var eHp = safeNum(fight.hpMult, 1); if (!(eHp > 0)) eHp = 1
      var eAtk = safeNum(fight.atkMult, 1); if (!(eAtk > 0)) eAtk = 1
      var eN = Math.floor(safeNum(fight.partySize, 1)); if (!(eN >= 1)) eN = 1
      out.entryHpMult = eHp
      out.entryAtkMult = eAtk
      out.entryN = eN
      out.baseHp = safeNum(fight.hpMax, 0) / eHp
      if (mode === 'void') {
        out.baseAtk = safeNum(fight.atk, 0) / eAtk
      } else {
        var dfn = null
        try { if (api && typeof api.diffOf === 'function') dfn = api.diffOf(fight.diff) } catch (eD) { dfn = null }
        out.baseAtk = dfn ? safeNum(dfn.dmgMult, 1) : 1
      }
    } else if (mode === 'virtual') {
      var vm = 0
      try { vm = Number(pd.getDouble(VK_MAX)) } catch (eV) { vm = 0 }
      out.baseHp = vm > 0 ? vm : safeNum(getMaxHpOf(ent), 100)
      var va = attrBaseValue(ent, 'ATTACK_DAMAGE')
      out.baseAtk = isFinite(va) ? va : 0
    } else {
      var bh = attrBaseValue(ent, 'MAX_HEALTH')
      if (!isFinite(bh) || !(bh > 0)) bh = safeNum(getMaxHpOf(ent), 100)
      var ba = attrBaseValue(ent, 'ATTACK_DAMAGE')
      out.baseHp = bh
      out.baseAtk = isFinite(ba) ? ba : 0
    }
    return out
  }

  // ── 상향 적용 ──────────────────────────────────────────────────
  function applyScaling(server, ent, pd, mode, api, fight, slot, st, hpMult, atkMult, armorAdd, n) {
    if (mode === 'void') {
      var oldMaxV = getMaxHpOf(ent)
      var curHpV = getHpOf(ent)
      var ratioV = oldMaxV > 0 ? curHpV / oldMaxV : 1
      if (!(ratioV >= 0)) ratioV = 0
      if (ratioV > 1) ratioV = 1
      var newMaxV = Math.round(st.baseHp * hpMult)
      var newAtkV = Math.round(st.baseAtk * atkMult * 100) / 100
      if (fight) {
        fight.hpMax = newMaxV
        fight.atk = newAtkV
        fight.hpMult = hpMult
        fight.atkMult = atkMult
        fight.partySize = n
      }
      setAttrBaseValue(ent, 'MAX_HEALTH', newMaxV)
      setAttrBaseValue(ent, 'ATTACK_DAMAGE', newAtkV)
      var newHpV = ratioV * newMaxV
      if (curHpV > 0 && newHpV < 1) newHpV = 1
      if (newHpV > newMaxV) newHpV = newMaxV
      try { ent.setHealth(newHpV) } catch (eHV) {}
      applyOurModifier(ent, ATTR_DEF, MOD_ARMOR, armorAdd, OP_ADD)
      var bid = VOID_BOSSBAR_FALLBACK
      try { if (api && api.BOSSBAR_ID) bid = String(api.BOSSBAR_ID) } catch (eBV) {}
      runCmd(server, 'bossbar set ' + bid + ' max ' + newMaxV)
      runCmd(server, 'bossbar set ' + bid + ' value ' + Math.max(0, Math.ceil(newHpV)))
      return
    }
    if (mode === 'spore') {
      var curVMax = pdGetNum(pd, VK_MAX, 0)
      var curVHp = pdGetNum(pd, VK_HP, 0)
      var ratioS = 1
      if (curVMax > 0) ratioS = curVHp / curVMax
      else {
        var omS = getMaxHpOf(ent)
        ratioS = omS > 0 ? getHpOf(ent) / omS : 1
      }
      if (!(ratioS >= 0)) ratioS = 0
      if (ratioS > 1) ratioS = 1
      var newMaxS = Math.round(st.baseHp * hpMult)
      var newHpS = ratioS * newMaxS
      if (curVHp > 0 && newHpS < 1) newHpS = 1
      if (newHpS > newMaxS) newHpS = newMaxS
      pdPutNum(pd, VK_MAX, newMaxS)
      pdPutNum(pd, VK_HP, newHpS)
      if (fight) {
        fight.hpMax = newMaxS
        fight.hpMult = hpMult
        fight.atkMult = atkMult
        fight.partySize = n
      }
      applyOurModifier(ent, ATTR_DEF, MOD_ARMOR, armorAdd, OP_ADD)
      try { if (api && typeof api.syncBossRealHp === 'function') api.syncBossRealHp(ent) } catch (eSync) {}
      var sbid = (slot && slot !== 'normal') ? (SPORE_BOSSBAR_BASE + '_' + slot) : SPORE_BOSSBAR_BASE
      runCmd(server, 'bossbar set ' + sbid + ' max ' + newMaxS)
      runCmd(server, 'bossbar set ' + sbid + ' value ' + Math.max(0, Math.round(newHpS)))
      return
    }
    if (mode === 'virtual') {
      var curVM = pdGetNum(pd, VK_MAX, 0)
      var curVHP = pdGetNum(pd, VK_HP, 0)
      var ratioVR = curVM > 0 ? curVHP / curVM : 1
      if (!(ratioVR >= 0)) ratioVR = 0
      if (ratioVR > 1) ratioVR = 1
      var newVM = Math.round(st.baseHp * hpMult)
      var newVHP = ratioVR * newVM
      if (curVHP > 0 && newVHP < 1) newVHP = 1
      if (newVHP > newVM) newVHP = newVM
      pdPutNum(pd, VK_MAX, newVM)
      pdPutNum(pd, VK_HP, newVHP)
      applyOurModifier(ent, 'ATTACK_DAMAGE', MOD_ATK, atkMult - 1, OP_MULT_BASE)
      applyOurModifier(ent, ATTR_DEF, MOD_ARMOR, armorAdd, OP_ADD)
      return
    }
    // 기본(속성 보스) — 드래곤 · 추후 신규 보스
    var oldMaxA = getMaxHpOf(ent)
    var curHpA = getHpOf(ent)
    var ratioA = oldMaxA > 0 ? curHpA / oldMaxA : 1
    if (!(ratioA >= 0)) ratioA = 0
    if (ratioA > 1) ratioA = 1
    applyOurModifier(ent, 'MAX_HEALTH', MOD_HP, hpMult - 1, OP_MULT_BASE)
    applyOurModifier(ent, 'ATTACK_DAMAGE', MOD_ATK, atkMult - 1, OP_MULT_BASE)
    applyOurModifier(ent, ATTR_DEF, MOD_ARMOR, armorAdd, OP_ADD)
    var newMaxA = getMaxHpOf(ent)
    var newHpA = ratioA * newMaxA
    if (curHpA > 0 && newHpA < 1) newHpA = 1
    if (newHpA > newMaxA) newHpA = newMaxA
    setHealthSafe(ent, newHpA)
  }
  function setHealthSafe(ent, v) { try { if (typeof ent.setHealth === 'function') ent.setHealth(Number(v)) } catch (e) {} }

  // ── 유지 보정 (재로드 등으로 모디파이어가 날아갔을 때 메시지 없이 복구) ──
  function reassertScaling(ent, st) {
    if (!(st.n > 0)) return
    if (st.mode === 'attr') {
      var expMax = st.baseHp * st.hpMult
      var expAtk = st.baseAtk * st.atkMult
      var expArm = st.baseArmor + st.armorAdd
      var curMax = getMaxHpOf(ent)
      var curAtk = attrCurValue(ent, 'ATTACK_DAMAGE')
      var curArm = attrCurValue(ent, ATTR_DEF)
      var driftHp = Math.abs(curMax - expMax) > Math.max(0.5, expMax * 0.005)
      var driftAtk = isFinite(curAtk) && Math.abs(curAtk - expAtk) > Math.max(0.05, Math.abs(expAtk) * 0.005)
      var driftArm = isFinite(curArm) && Math.abs(curArm - expArm) > 0.05
      if (driftHp && st.hpMult > 1.000001) applyOurModifier(ent, 'MAX_HEALTH', MOD_HP, st.hpMult - 1, OP_MULT_BASE)
      if (driftAtk && st.atkMult > 1.000001) applyOurModifier(ent, 'ATTACK_DAMAGE', MOD_ATK, st.atkMult - 1, OP_MULT_BASE)
      if (driftArm && st.armorAdd > 0.000001) applyOurModifier(ent, ATTR_DEF, MOD_ARMOR, st.armorAdd, OP_ADD)
      var hpNow = getHpOf(ent)
      var maxNow = getMaxHpOf(ent)
      if (maxNow > 0 && hpNow > maxNow) setHealthSafe(ent, maxNow)
      return
    }
    // void · spore · virtual — 체력·공격은 각 보스 스크립트/API 가 유지, 방어 모디파이어만 보정
    if (st.armorAdd > 0.000001) {
      var expArm2 = st.baseArmor + st.armorAdd
      var curArm2 = attrCurValue(ent, ATTR_DEF)
      if (!isFinite(curArm2) || Math.abs(curArm2 - expArm2) > 0.05) {
        applyOurModifier(ent, ATTR_DEF, MOD_ARMOR, st.armorAdd, OP_ADD)
      }
    }
  }

  // ── 투사체·마법 피해에도 공격력 배율 — 근접은 ATTACK_DAMAGE 속성에 이미 반영됨 ──
  //   드래곤 포격 화염구(바닐라 고정 피해 → beforeHurt 에서 난이도 배율만 곱함)처럼
  //   ATTACK_DAMAGE 속성을 읽지 않는 보스 투사체 피해를 우리 공격력 배율(raks_scale_atk_mult)로 한 번 더 보정한다.
  //   source.directEntity === 공격자(모브 근접·mobAttack 패턴)는 건너뛴다 — 이중 곱셈 0.
  //   (스포어·보이드 패턴은 각 스크립트가 FIGHT.atkMult 로 이미 처리하고 mobAttack 이라 여기 걸리지 않는다.)
  //   ※ 공허의 꽃(BOMD void_blossom)만 예외 — 아래 rrpg_boss_void 제외 참고.
  function scaleBossProjectileHurt(event) {
    if (!event) return
    var target = null
    try { target = event.entity } catch (e0) {}
    if (!target) { try { target = event.getEntity() } catch (e1) {} }
    if (!target || !isPlayerLike(target)) return
    var source = null
    try { source = event.source } catch (e2) {}
    if (!source) { try { source = event.getSource() } catch (e3) {} }
    if (!source) return
    var attacker = null
    try { attacker = source.getEntity() } catch (e4) {}
    if (!attacker || isPlayerLike(attacker)) return
    // 생활 월드 피격은 차원 비교 한 번으로 즉시 빠져나간다
    if (entityDimId(attacker) !== BOSS_SCALE_CFG.BOSS_DIM) return
    if (!isBossEntity(attacker)) return
    // ── 공허의 꽃(BOMD void_blossom · rrpg_boss_void) 제외 — 이중 곱셈 방지 (2027-01-01) ──
    //   꽃잎 칼날 · 포자탄 '직격' 같은 thrown 투사체도 원본 모드가 owner.getAttributeValue(ATTACK_DAMAGE) 를
    //   그대로 피해로 쓴다(BOMD 1.3.3 PetalBladeProjectile.entityHit · SporeBallProjectile.entityHit —
    //   피해 소스는 damageSources().thrown(projectile, owner)). 그 ATTACK_DAMAGE 에는 이미 파티 atkMult 가
    //   들어 있으므로(RpgBossVoid startFight = ATK × dmgMult × atkMult · void 모드 applyScaling 도 FIGHT.atk 와
    //   ATTACK_DAMAGE 를 같은 배율로 갱신) 여기서 한 번 더 곱하면 2인 꽃잎/포자 직격이 8.4 → 9.408 이 된다.
    //   공허의 꽃 원작 피해는 전부 ATTACK_DAMAGE 를 읽는다(Spikes · 가시 파도 Spikes · SporeBall 직격/폭발 ·
    //   PetalBlade · VoidBlossomSpikeTick · 가시 반사 VoidBlossomCompoundHitbox) — 고정 피해 투사체가 없다.
    //   드래곤 포격 화염구처럼 ATTACK_DAMAGE 를 안 읽는 고정 피해 투사체만 여기서 한 번 곱한다.
    if (hasTag(attacker, 'rrpg_boss_void')) return
    var direct = null
    try { direct = source.getDirectEntity() } catch (e5) {}
    var msg = ''
    try { msg = String(source.getMsgId() || '') } catch (e6) {}
    var dtid = direct ? entityTypeIdOf(direct) : ''
    var atid = entityTypeIdOf(attacker)
    var isProj = false
    if (dtid && dtid !== atid) isProj = true
    if (msg === 'indirectMagic' || msg === 'fireball' || msg === 'thrown' || msg === 'spit') isProj = true
    if (!isProj) return
    var pd = pdOf(attacker)
    if (!pd) return
    var am = pdGetNum(pd, K_ATK_MULT, 1)
    if (!(am > 1.000001)) return
    var dmg = 0
    try { dmg = Number(event.getDamage()) } catch (e7) { dmg = Number(event.damage) || 0 }
    if (!isFinite(dmg) || !(dmg > 0)) return
    var out = Math.round(dmg * am * 100) / 100
    try {
      if (typeof event.setDamage === 'function') { event.setDamage(out); return }
    } catch (e8) {}
    try { event.damage = out } catch (e9) {}
  }

  // ── 안내 액션바 ────────────────────────────────────────────────
  function sendScaleMessage(players, n, hpMult, atkMult, armorAdd) {
    if (!BOSS_SCALE_CFG.MESSAGE) return
    var text = '§6[레이드 보정] §f참가 ' + n + '인 §7· §c체력 ×' + fmtNum(hpMult) +
      ' §7· §e공격력 ×' + fmtNum(atkMult) + ' §7· §b방어 +' + fmtNum(armorAdd)
    for (var i = 0; i < players.length; i++) actionBar(players[i], text)
  }

  // ── 보스 1마리 점검 ────────────────────────────────────────────
  function checkBoss(server, level, ent) {
    if (!ent) return null
    if (entityDimId(ent) !== BOSS_SCALE_CFG.BOSS_DIM) return null
    if (!isBossEntity(ent)) return null
    if (!isLivingAlive(ent)) return null
    var pd = pdOf(ent)
    if (!pd) return null

    var players = nearbyParticipants(server, ent)
    var m = calcMult(players.length)

    var adapter = findFightAdapter(ent)
    var mode = adapter ? String(adapter.mode) : ''
    var fight = adapter ? adapter.fight : null
    var api = adapter ? adapter.api : null
    var slot = adapter ? String(adapter.slot || '') : ''
    if (!mode) {
      var vm0 = 0
      try { vm0 = Number(pd.getDouble(VK_MAX)) } catch (eVM) { vm0 = 0 }
      mode = (vm0 > 0) ? 'virtual' : 'attr'
    }
    var ref = makeRef(mode, ent, fight, slot)
    var st = readState(pd)
    var isNew = (st.n <= 0) || (st.mode !== mode) || (st.ref !== ref)
    var needBaseWrite = false
    if (isNew) {
      // 새 전투·새 보스 — 이전 배율 위에 곱하지 않고 지금의 (스케일 전) 원본값을 기준으로 새로 기록
      var base = baseForNewState(ent, pd, mode, api, fight)
      st = {
        n: Math.max(1, Math.floor(base.entryN)),
        hpMult: base.entryHpMult,
        atkMult: base.entryAtkMult,
        armorAdd: 0,
        mode: mode,
        ref: ref,
        baseHp: base.baseHp,
        baseAtk: base.baseAtk,
        baseArmor: base.baseArmor,
        entryHpMult: base.entryHpMult,
        entryAtkMult: base.entryAtkMult,
        entryN: base.entryN
      }
      needBaseWrite = true
      // 새 전투·모드 전환 — 이전 모드가 남긴 우리 모디파이어를 먼저 걷어낸다(이중 곱셈 0)
      removeOurModifier(ent, ATTR_DEF, MOD_ARMOR)
      if (mode !== 'attr') removeOurModifier(ent, 'MAX_HEALTH', MOD_HP)
      if (mode !== 'attr' && mode !== 'virtual') removeOurModifier(ent, 'ATTACK_DAMAGE', MOD_ATK)
    }

    // 목표 배율 — 항상 "원본 기본값 × 표 배율" 로만 계산 (곱 누적 0)
    // 보스 스크립트가 이미 입장 인원수로 올려 둔 배율(entry)보다 낮아지지 않게 max.
    var targetHp = Math.max(st.entryHpMult, m.hpMult)
    var targetAtk = Math.max(st.entryAtkMult, m.atkMult)
    var targetArmor = m.armorAdd

    // 단조 증가 — 현재 적용값보다 클 때만 올린다(인원이 줄어도 내리지 않음)
    var upHp = targetHp > st.hpMult + 0.000001
    var upAtk = targetAtk > st.atkMult + 0.000001
    var upArmor = targetArmor > st.armorAdd + 0.000001
    var upgraded = upHp || upAtk || upArmor

    if (upgraded) {
      var newHpMult = Math.max(st.hpMult, targetHp)
      var newAtkMult = Math.max(st.atkMult, targetAtk)
      var newArmorAdd = Math.max(st.armorAdd, targetArmor)
      var newN = Math.max(st.n, m.n)
      applyScaling(server, ent, pd, mode, api, fight, slot, st, newHpMult, newAtkMult, newArmorAdd, newN)
      st.hpMult = newHpMult
      st.atkMult = newAtkMult
      st.armorAdd = newArmorAdd
      st.n = newN
      sendScaleMessage(players, m.n, newHpMult, newAtkMult, newArmorAdd)
      writeState(pd, st, needBaseWrite)
    } else {
      reassertScaling(ent, st)
      if (needBaseWrite) writeState(pd, st, true)
    }
    return st
  }

  // ── 공개 상태 ──────────────────────────────────────────────────
  function getBossState(ent) {
    if (!ent) return null
    var pd = pdOf(ent)
    if (!pd) return null
    var st = readState(pd)
    var out = {
      isBoss: isBossEntity(ent),
      entityId: entityKey(ent),
      mode: st.mode,
      participants: st.n,
      hpMult: st.hpMult,
      atkMult: st.atkMult,
      armorAdd: st.armorAdd,
      baseHp: st.baseHp,
      baseAtk: st.baseAtk,
      baseArmor: st.baseArmor,
      entryHpMult: st.entryHpMult,
      entryAtkMult: st.entryAtkMult,
      entryN: st.entryN,
      maxHp: getMaxHpOf(ent),
      hp: getHpOf(ent),
      attack: attrCurValue(ent, 'ATTACK_DAMAGE'),
      armor: attrCurValue(ent, ATTR_DEF)
    }
    try {
      if (st.mode === 'spore' || st.mode === 'virtual') {
        out.virtualMaxHp = pdGetNum(pd, VK_MAX, 0)
        out.virtualHp = pdGetNum(pd, VK_HP, 0)
      }
    } catch (eV) {}
    return out
  }

  // ── 스캔 · 대기열 ──────────────────────────────────────────────
  function processPending(server, level) {
    var i = 0
    while (i < PENDING.length && i < 80) {
      var pe = PENDING[i]
      if (!pe || TICK < pe.due) { i++; continue }
      PENDING.splice(i, 1)
      var ent = pe.ent
      if (!ent || isRemovedEnt(ent)) continue
      try { checkBoss(server, level, ent) } catch (e0) { warnOnce('pending_check', e0) }
    }
  }
  function scanLevel(server, level) {
    if (!level) return
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e0) { return }
    for (var i = 0; i < all.length; i++) {
      var ent = all[i]
      if (!ent) continue
      if (!isBossEntity(ent)) continue
      try { checkBoss(server, level, ent) } catch (e1) { warnOnce('scan_check', e1) }
    }
  }
  function scanNow(server, level) {
    var lv = level || (server ? server.getLevel(BOSS_SCALE_CFG.BOSS_DIM) : null)
    if (!lv) return 0
    if (levelDimId(lv) !== BOSS_SCALE_CFG.BOSS_DIM) return 0
    var all = []
    try { collectInto(lv.getAllEntities(), all) } catch (e0) { return 0 }
    var cnt = 0
    for (var i = 0; i < all.length; i++) {
      var ent = all[i]
      if (!ent || !isBossEntity(ent)) continue
      try { checkBoss(server, lv, ent); cnt++ } catch (e1) { warnOnce('scan_now', e1) }
    }
    return cnt
  }

  // ── 이벤트 등록 — 보스 차원(kubejs:rrpg_boss) 전용 ─────────────
  try {
    LevelEvents.tick(BOSS_SCALE_CFG.BOSS_DIM, function (event) {
      TICK++
      var level = null
      try { level = event.level } catch (e0) {}
      if (!level) return
      if (levelDimId(level) !== BOSS_SCALE_CFG.BOSS_DIM) return
      var server = null
      try { server = event.server } catch (e1) {}
      if (!server) { try { server = level.server } catch (e2) {} }
      try {
        if (PENDING.length > 0) processPending(server, level)
        var per = Number(BOSS_SCALE_CFG.TICK_PERIOD) || 20
        if (per < 1) per = 20
        if (TICK % per === 0) scanLevel(server, level)
      } catch (eT) { warnOnce('tick', eT) }
    })
  } catch (eRegTick) { console.error(TAG + ' LevelEvents.tick 등록 실패: ' + eRegTick) }

  try {
    EntityEvents.spawned(function (event) {
      try {
        if (!event) return
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (!ent) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        // 초고속 가드: Mob 이 아니면(낙하 블록·아이템·경험치 구슬·투사체) 즉시 종료
        try { if (MobClsPS && !(ent instanceof MobClsPS)) return } catch (eFastM) {}
        var lv = null
        try { lv = event.level } catch (e2) {}
        if (!lv) { try { lv = ent.level } catch (e3) {} }
        if (levelDimId(lv) !== BOSS_SCALE_CFG.BOSS_DIM) return
        if (!isBossEntity(ent)) return
        if (isRemovedEnt(ent)) return
        var delay = Number(BOSS_SCALE_CFG.SPAWN_DELAY_TICKS) || 5
        if (delay < 1) delay = 1
        PENDING.push({ ent: ent, due: TICK + delay })
        if (PENDING.length > 64) PENDING.splice(0, PENDING.length - 64)
      } catch (eS) { warnOnce('spawned', eS) }
    })
  } catch (eRegSpawn) { console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eRegSpawn) }

  try {
    EntityEvents.beforeHurt(function (event) {
      try { scaleBossProjectileHurt(event) } catch (eBH) { warnOnce('beforeHurt', eBH) }
    })
  } catch (eRegBH) { console.error(TAG + ' EntityEvents.beforeHurt 등록 실패: ' + eRegBH) }

  // ── 공개 API — global.RaksBossScale ────────────────────────────
  try {
    BS.version = 1
    BS.getConfig = getConfig
    BS.calcMult = calcMult
    BS.getBossState = getBossState
    BS.scanNow = scanNow
    BS.checkBossNow = function (server, level, ent) { return checkBoss(server, level, ent) }
    if (!BS.adapters) BS.adapters = []
    BS.registerAdapter = function (fn) {
      if (typeof fn === 'function') BS.adapters.push(fn)
      return BS.adapters.length
    }
  } catch (eApi) { warnOnce('api', eApi) }

  try {
    console.info(TAG + ' 로드 완료 — 차원 ' + BOSS_SCALE_CFG.BOSS_DIM + ' · 반경 ' + BOSS_SCALE_CFG.RANGE +
      ' · 최대 ' + BOSS_SCALE_CFG.MAX_PLAYERS + '인 · 1인 +HP ' + (BOSS_SCALE_CFG.HP_PER_EXTRA * 100).toFixed(0) + '% / +ATK ' +
      (BOSS_SCALE_CFG.ATK_PER_EXTRA * 100).toFixed(0) + '% / +방어 ' + BOSS_SCALE_CFG.ARMOR_PER_EXTRA + ' · 보스 태그 ' +
      BOSS_SCALE_CFG.BOSS_TAGS.join(','))
  } catch (eLog) {}
})()
