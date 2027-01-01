// kubejs/server_scripts/RpgMageCast_Server_v1.js
// 🔮 RRPG 법사 원소 캐스팅 마법탄 — 서버 (v2 · 2026-12-22)
//   필요: startup_scripts/RpgMageCast_Shared_v1.js (지팡이 11종 · 원소 · 스킬별 캐스팅 시간 · 피해식 · global.RpgMageCast)
//         startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js · RpgWeapon_Shared_v1.js
//         startup_scripts/RpgCustomWeapons_Shared_v1.js (지팡이 atk 표) · RpgSkill_Shared_v1.js (법사 스탯 계수 · 스킬 정의)
//         server_scripts/RpgSkill_Server_v1.js (S.srv.checkSkill · S.srv.castDirect)
//
// ── 무엇을 하나 (RRPG 차원 kubejs:rrpg 안에서만 · 법사 mage 전용) ──────────
//   1) 근접 평타 차단 — RRPG에서 법사가 엔티티를 직접 때리면(AttackEntityEvent · LOWEST)
//      취소하고 액션바 "법사는 평타 대신 마법을 시전해요."(1.5초 스로틀).
//      · RpgWeapon_Server(무기 제한)가 먼저 처리한다.
//      · 스킬·마법탄 피해(hurtTarget → LivingEntity.hurt)는 AttackEntityEvent 를 거치지 않으므로 절대 막히지 않는다.
//   2) 스킬 미리 선택(프라이밍) — 2026-12-22 v2 "스킬 키로 선택 → 우클릭 캐스팅 발동":
//      · 법사 스킬 키(SkillTab → RpgSkill.srv.castByKey)가 오면 즉시 발동하지 않고 PRIMED[uid] 에 선택만 저장한다
//        (prime 패킷 · 같은 스킬 키 다시 → 해제(toggle) · 다른 키 → 교체).
//      · 미해금·쿨타임·마나 부족·비지팡이·캐스팅 중 → 짧은 안내만 띄우고 선택 거부(fail 패킷 · locked/cooldown/mana/blocked/busy).
//      · 해제: 같은 키 · 무기 교체 · GUI 열림(gui 패킷) · 차원 이동 · 사망 · 직업 변경 · 로그아웃 · 발동 완료.
//   3) 우클릭 캐스팅 — 법사가 지팡이/법구(kubejs:mage_staff + 커스텀 법사 무기 10종 + RpgWeapon 상 법사 무기)를
//      주손에 들고 우클릭(RightClickItem · LOWEST)하면 캐스팅을 시작한다.
//      · 선택된 스킬(PRIMED)이 있으면 그 스킬(스킬별 캐스팅 시간 600~1200ms · 스킬 원소색 · 스킬 마나),
//        없으면 기본 원소 마법탄(650ms · 지팡이 원소 · 마나 2).
//      · RpgSkill_Server 의 법사 자동 우클릭(화염구) 시작은 제거했다 — 우클릭은 100% 캐스팅.
//      · 타 직업 / 생활 월드 / RRPG 밖 차원 / 무기 제한 위반(RpgWeapon_Server 가 취소)은 아무 일도 하지 않는다.
//      · 마나: 완료 시에만 차감(취소 시 미소모) · 시작 시 부족하면 거부 + 액션바 안내 + 쿨타임 0.35초.
//      · 캐스팅 중 발밑 회전 원소 마법진 + 지팡이 끝 응축 + 차징 사운드. 큰 캐스팅(유성 낙하·천벌의 뇌우)은
//        진행률에 따라 마법진이 커지고(1.35→2.2) 회전이 빨라진다(2.6배 · 중간 링 · 불꽃기둥).
//      · 취소: 우클릭 해제(클라 'release' · 선택 유지) · GUI 열림('gui' · 선택도 해제) · 무기 교체 · 사망 · 차원 이동 ·
//              거리 급변(틱 이동 > 1.5칸 또는 시작점에서 6칸 초과) · 직업 변경 · 접속 종료. 취소 시 마나·쿨 미소모.
//   4) 완료:
//      · 선택 스킬 — S.srv.checkSkill 로 쿨타임·마나·해금·무기 재검증 → S.srv.castDirect(스킬 실행: RpgSkill_Server/
//        RpgSkillTier_Server 재사용 — 지팡이 합산·원신풍 이펙트·궁극기 비네트 그대로) → 선택 자동 해제 + 원소 방출.
//      · 기본 마법탄 — 22블록 라인트레이스(벽에서 멈춤) · MC.boltDamageOf 피해(지팡이 합산) · 원신풍 다층 폭발.
//        지형 파괴 0% — 폭발 엔티티·블록 변경 없음(파티클·사운드·피해뿐).
//        대상 규칙은 기존 RRPG 스킬과 같다 — 플레이어(PVP)·길들인/주인 있는 몹·죽은 몹·관전 제외, RRPG 몹만.
//   5) 24블록 제한 — 모든 파티클은 반경 24블록 안 RRPG 플레이어에게만 보낸다(ServerLevel.players() 있으면 그 방식,
//      없으면 기존 level.sendParticles 로 폴백). Dust 로딩 실패 시 원소별 바닐라 파티클로 폴백.
//   6) 법사 스킬 5종 지팡이 합산 — MC.srv.staffSkillBonus(p, skill) 를 RpgSkill_Server.powerOf 가 호출해
//      법사 스킬에 지팡이 공격력(지팡이 공격력 ÷ 연타 수)을 더한다.
//
// ── 채널 (양방향) 'rrpg:magecast' ────────────────────────────────
//   서버 → 클라 { act:'start', ms, total, el, elEn, c1, c2, item, skill, skillName, isSkill, mana }
//                { act:'end', result:'fire'|'cancel', reason, hit, dmg, skill }
//                { act:'fail', reason:'mana'|'cooldown'|'locked'|'blocked'|'target'|'busy'|'fail', ms, skill, name, text }
//                { act:'prime', skill, name, el, elEn, c1, c2, ms }
//                { act:'unprime', reason }
//   클라 → 서버 { act:'release' } · { act:'gui' }
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지 · cancel 은 try/catch 밖에서.
(function () {
  var MC = (typeof global !== 'undefined' && global) ? global.RpgMageCast : null
  if (!MC) {
    console.error('[법사캐스팅] kubejs/startup_scripts/RpgMageCast_Shared_v1.js 가 없습니다. 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[법사캐스팅]'
  var DIM = MC.DIM
  var CH = MC.CH
  var K_JOB = 'raks_job'
  var K_MANA = 'raks_job_mana'
  var K_LEVEL = 'raks_rpg_level'
  var STAT_AGI = 'raks_rpg_agi'
  var STAT_LUK = 'raks_rpg_luk'
  var MAX_LEVEL = 100
  var VFX_RADIUS = MC.VFX_RADIUS || 24

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }

  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var BlockPosCls = loadClass('net.minecraft.core.BlockPos')
  var ParticleTypes = loadClass('net.minecraft.core.particles.ParticleTypes')
  var SoundEvents = loadClass('net.minecraft.sounds.SoundEvents')
  var SoundSource = loadClass('net.minecraft.sounds.SoundSource')
  var DustCls = loadClass('net.minecraft.core.particles.DustParticleOptions')
  var Vec3fCls = loadClass('org.joml.Vector3f')
  var DUST_OK = !!(DustCls && Vec3fCls)
  var DUST_CACHE = {}

  // ── 공통 도우미 (기존 RRPG 서버 스크립트와 같은 방식) ───────────────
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
    if (!d) { try { d = levelDimId(ent.getLevel()) } catch (e2) {} }
    // 2026-12-24 보스 전용 차원(kubejs:rrpg_boss)도 RRPG 차원으로 취급한다
    if (d === 'kubejs:rrpg_boss') d = 'kubejs:rrpg'
    return d
  }
  function viewLevel(p) {
    var lv = null
    try { lv = p.level } catch (e0) { lv = null }
    if (!lv) { try { lv = p.getLevel() } catch (e1) { lv = null } }
    return lv
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }
  function collectInto(src, out) {
    if (!src) return
    // iterator 우선: getAllEntities 등 Iterable 래퍼는 get(i)가 Guava Iterables.get 라
    // 인덱스 루프가 O(n^2) 가 된다 (spark: Iterators.get/advance 54%).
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
  function uuidStr(p) {
    if (!p) return ''
    var u = null
    try { u = p.getUUID() } catch (e1) { u = null }
    if (!u) { try { u = p.uuid } catch (e2) { u = null } }
    if (!u) return ''
    try {
      var t = String(u)
      return (t && t !== '[object Object]') ? t : ''
    } catch (e3) { return '' }
  }
  function playerName(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    try { if (p && p.scoreboardName) return String(p.scoreboardName) } catch (e2) {}
    return ''
  }
  function playerKey(p) { return uuidStr(p) || playerName(p) }
  function playerOf(event) {
    var p = null
    try { p = event.getEntity() } catch (e0) {}
    if (!p) { try { p = event.entity } catch (e1) {} }
    if (!p) { try { p = event.player } catch (e2) {} }
    return p
  }
  function nbtStr(data, key) {
    if (!data) return ''
    var s = ''
    try { if (typeof data.getString === 'function') s = String(data.getString(key) || '') } catch (e) {}
    if (!s) { try { var v = data[key]; if (v !== undefined && v !== null) s = String(v) } catch (e2) { s = '' } }
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s
  }
  function actionBar(p, text) {
    try { p.displayClientMessage(Text.of(String(text)), true) } catch (e) {}
  }
  function inRrpg(p) { return !!p && entityDimId(p) === DIM }
  function isRrpgEntity(e) { return !!e && entityDimId(e) === DIM }
  function isAlivePlayer(p) {
    try { if (typeof p.isAlive === 'function' && !p.isAlive()) return false } catch (e1) {}
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) return false } catch (e2) {}
    try { if (typeof p.getHealth === 'function' && !(Number(p.getHealth()) > 0)) return false } catch (e3) {}
    return true
  }
  function eventHand(event) {
    var h = ''
    try { h = String(event.getHand()) } catch (e0) {}
    if (!h) { try { h = String(event.hand) } catch (e1) {} }
    return h.toUpperCase().indexOf('OFF') >= 0 ? 'off' : 'main'
  }
  function isCanceledEvent(event) {
    if (!event) return false
    try { if (typeof event.isCanceled === 'function' && event.isCanceled()) return true } catch (e1) {}
    try { if (event.canceled === true) return true } catch (e2) {}
    return false
  }

  // ── 플레이어 상태 ────────────────────────────────────────────────
  function jobIdOf(p) {
    var s = ''
    try { s = String(p.persistentData.getString(K_JOB) || '') } catch (e) {}
    if (s === 'shaman') s = 'mage'   // 옛 도사 저장값 → 법사 (전직 8종 개편)
    return s
  }
  function levelOf(p) {
    var lv = 0
    try { lv = Math.floor(Number(p.persistentData.getInt(K_LEVEL))) } catch (e) {}
    if (!(lv >= 0)) lv = 0
    if (lv > MAX_LEVEL) lv = MAX_LEVEL
    return lv
  }
  function statOf(p, key) {
    var v = 0
    try { v = Number(p.persistentData.getInt(key)) } catch (e) {}
    return isFinite(v) && v > 0 ? v : 0
  }
  function manaOf(p) {
    var v = 0
    try { v = Number(p.persistentData.getDouble(K_MANA)) } catch (e) {}
    return isFinite(v) && v > 0 ? v : 0
  }
  function setMana(p, v) {
    try { p.persistentData.putDouble(K_MANA, Math.max(0, Number(v) || 0)) } catch (e) {}
  }
  function stackId(st) {
    if (!st) return ''
    var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
    try { if (W && typeof W.stackId === 'function') return W.stackId(st) } catch (e0) {}
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e1) {}
    var id = ''
    try { id = String(st.id === undefined || st.id === null ? '' : st.id) } catch (e2) { id = '' }
    if (!id) { try { id = String(st.getId()) } catch (e3) { id = '' } }
    if (id === 'minecraft:air' || id === 'air') return ''
    return id
  }
  function mainHandId(p) {
    var st = null
    try { st = p.mainHandItem } catch (e0) { st = null }
    if (!st) { try { st = p.getMainHandItem() } catch (e1) { st = null } }
    return stackId(st)
  }
  function restrictionOfHand(p, hand) {
    var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
    if (!W || typeof W.restrictionOfHand !== 'function') return null
    try { return W.restrictionOfHand(p, hand === 'off' ? 'off' : 'main') } catch (e) { return null }
  }
  function isCrouch(p) {
    try { if (typeof p.isCrouching === 'function') return !!p.isCrouching() } catch (e1) {}
    try { if (p.shiftKeyDown !== undefined) return !!p.shiftKeyDown } catch (e2) {}
    try { if (typeof p.isShiftKeyDown === 'function') return !!p.isShiftKeyDown() } catch (e3) {}
    return false
  }

  // ── 위치·시선 ────────────────────────────────────────────────────
  // KubeJS 2101.7.2 는 Entity.getYRot()/getXRot() 를 @RemapForJS 로 getYaw()/getPitch() 로 노출한다.
  //   (kubejs jar EntityMixin) → Mojang 이름만 읽으면 yaw/pitch 가 0 으로 떨어져 이펙트가 남쪽 고정.
  function yawDegOf(e) {
    var v = NaN
    var pv = null
    try { if (typeof e.getYaw === 'function') v = Number(e.getYaw()) } catch (e0) {}
    if (!isFinite(v)) { try { pv = e.yaw; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e1) {} }
    if (!isFinite(v)) { try { if (typeof e.getYRot === 'function') v = Number(e.getYRot()) } catch (e2) {} }
    if (!isFinite(v)) { try { pv = e.yRot; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e3) {} }
    return isFinite(v) ? v : 0
  }
  function pitchDegOf(e) {
    var v = NaN
    var pv = null
    try { if (typeof e.getPitch === 'function') v = Number(e.getPitch()) } catch (e0) {}
    if (!isFinite(v)) { try { pv = e.pitch; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e1) {} }
    if (!isFinite(v)) { try { if (typeof e.getXRot === 'function') v = Number(e.getXRot()) } catch (e2) {} }
    if (!isFinite(v)) { try { pv = e.xRot; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e3) {} }
    return isFinite(v) ? v : 0
  }
  function yawOf(e) { return yawDegOf(e) }
  function pitchOf(e) { return pitchDegOf(e) }
  function lookVec(e) {
    var yaw = yawOf(e) * Math.PI / 180
    var pitch = pitchOf(e) * Math.PI / 180
    var cp = Math.cos(pitch)
    return { x: -Math.sin(yaw) * cp, y: -Math.sin(pitch), z: Math.cos(yaw) * cp }
  }
  function posOf(e) {
    var x = NaN, y = NaN, z = NaN
    try { x = Number(e.x); y = Number(e.y); z = Number(e.z) } catch (e0) {}
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) {
      try { x = Number(e.getX()); y = Number(e.getY()); z = Number(e.getZ()) } catch (e1) {}
    }
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return null
    return { x: x, y: y, z: z }
  }
  function eyePos(e) {
    var p = posOf(e)
    if (!p) return null
    var ey = p.y + 1.62
    try { if (typeof e.getEyeY === 'function') { var v = Number(e.getEyeY()); if (isFinite(v)) ey = v } } catch (e0) {}
    return { x: p.x, y: ey, z: p.z }
  }
  function bodyCenter(e) {
    var p = posOf(e)
    if (!p) return null
    var h = 1.8
    try { if (typeof e.getBbHeight === 'function') { var v = Number(e.getBbHeight()); if (isFinite(v) && v > 0) h = v } } catch (e0) {}
    return { x: p.x, y: p.y + h * 0.5, z: p.z }
  }
  // 지팡이 끝(오른손 응축 지점) — 시선 0.95칸 앞 + 오른쪽 0.38칸 + 눈 높이보다 0.52칸 아래
  function staffTip(p) {
    var eye = eyePos(p)
    if (!eye) return null
    var d = lookVec(p)
    var yaw = yawOf(p) * Math.PI / 180
    var rx = -Math.cos(yaw), rz = -Math.sin(yaw)
    return {
      x: eye.x + d.x * 0.95 + rx * 0.38,
      y: eye.y - 0.52 + d.y * 0.95,
      z: eye.z + d.z * 0.95 + rz * 0.38
    }
  }

  // ── 파티클 · 사운드 (24블록 RRPG 플레이어 한정 · Dust 폴백) ───────────
  var PER_PLAYER_PARTICLE_OK = true
  function levelPlayers(level) {
    var out = []
    if (!level) return out
    try {
      var src = level.players
      if (typeof src === 'function') collectInto(src.call(level), out)
      else if (src !== undefined && src !== null) collectInto(src, out)
    } catch (e1) {}
    return out
  }
  function particleOf(name) {
    if (!ParticleTypes) return null
    try {
      var pt = ParticleTypes[name]
      if (pt === undefined || pt === null) return null
      return pt
    } catch (e) { return null }
  }
  function makeDust(rgb, scale) {
    if (!DUST_OK) return null
    if (!rgb || rgb.length < 3) return null
    var r = Number(rgb[0]), g = Number(rgb[1]), b = Number(rgb[2])
    if (!isFinite(r)) r = 0
    if (!isFinite(g)) g = 0
    if (!isFinite(b)) b = 0
    if (r < 0) r = 0; if (r > 1) r = 1
    if (g < 0) g = 0; if (g > 1) g = 1
    if (b < 0) b = 0; if (b > 1) b = 1
    var sc = Number(scale)
    if (!isFinite(sc)) sc = 1
    if (sc < 0.1) sc = 0.1
    if (sc > 4) sc = 4
    var key = Math.round(r * 50) + '_' + Math.round(g * 50) + '_' + Math.round(b * 50) + '_' + Math.round(sc * 10)
    var cached = DUST_CACHE[key]
    if (cached) return cached
    try {
      var v = new Vec3fCls(r, g, b)
      var d = new DustCls(v, sc)
      DUST_CACHE[key] = d
      return d
    } catch (e) {
      DUST_OK = false
      warnOnce('dust', e)
      return null
    }
  }
  function rawParticle(p, pt, x, y, z, count, dx, dy, dz, speed) {
    try {
      var lv = viewLevel(p)
      if (!pt || !lv || typeof lv.sendParticles !== 'function') return
      var fx0 = Number(x), fy0 = Number(y), fz0 = Number(z)
      if (!isFinite(fx0) || !isFinite(fy0) || !isFinite(fz0)) return
      var n = Math.floor(Number(count) || 1)
      if (n < 1) n = 1
      var ox = Number(dx) || 0, oy = Number(dy) || 0, oz = Number(dz) || 0
      var sp = Number(speed) || 0
      if (PER_PLAYER_PARTICLE_OK) {
        var list = levelPlayers(lv)
        if (list.length > 0) {
          var r2 = VFX_RADIUS * VFX_RADIUS
          var i, q, qp, ddx, ddy, ddz
          for (i = 0; i < list.length; i++) {
            q = list[i]
            if (!q) continue
            if (entityDimId(q) !== DIM) continue
            qp = posOf(q)
            if (!qp) continue
            ddx = qp.x - fx0; ddy = qp.y - fy0; ddz = qp.z - fz0
            if (ddx * ddx + ddy * ddy + ddz * ddz > r2) continue
            try {
              lv.sendParticles(q, pt, true, fx0, fy0, fz0, n, ox, oy, oz, sp)
            } catch (eOne) {
              PER_PLAYER_PARTICLE_OK = false
              break
            }
          }
          if (PER_PLAYER_PARTICLE_OK) return
        }
      }
      lv.sendParticles(pt, fx0, fy0, fz0, n, ox, oy, oz, sp)
    } catch (e) {}
  }
  // 세션당 파티클 예산(상한 260) — 캐스팅 1회가 서버 TPS 를 잡아먹지 않게
  function spendFx(sess, n) {
    var want = Math.floor(Number(n) || 1)
    if (want < 1) return 0
    if (!sess) return want
    var left = Number(sess.fxLeft)
    if (!(left > 0)) return 0
    if (want > left) want = left
    sess.fxLeft = left - want
    return want
  }
  function fxDust(p, sess, rgb, x, y, z, count, dx, dy, dz, speed, scale, fallback) {
    var n = spendFx(sess, count)
    if (n <= 0) return
    var fx0 = Number(x), fy0 = Number(y), fz0 = Number(z)
    if (!isFinite(fx0) || !isFinite(fy0) || !isFinite(fz0)) return
    var d = makeDust(rgb, scale)
    if (d) { rawParticle(p, d, fx0, fy0, fz0, n, dx, dy, dz, speed); return }
    var pt = particleOf(fallback || 'ENCHANTED_HIT')
    if (pt) rawParticle(p, pt, fx0, fy0, fz0, n, dx, dy, dz, speed)
  }
  function fxParticle(p, sess, name, x, y, z, count, dx, dy, dz, speed) {
    var n = spendFx(sess, count)
    if (n <= 0) return
    var pt = particleOf(name)
    if (!pt) return
    rawParticle(p, pt, x, y, z, n, dx, dy, dz, speed)
  }
  var __sndEvCls = null
  try { __sndEvCls = Java.loadClass('net.minecraft.sounds.SoundEvent') } catch (eSndEv) { __sndEvCls = null }
  // 2026-12-25 — 사운드 이름 해석 보강: 1.21.1 SoundEvents 상수는 접두사가 없다(ENTITY_PLAYER_ATTACK_SWEEP → PLAYER_ATTACK_SWEEP).
  //   기존에는 ENTITY_/ITEM_/BLOCK_ 접두사 이름이 전부 null 이 되어 스킬·평타 사운드가 조용히 사라졌다.
  //   → ① 정확한 상수명 ② 접두사 제거 변형 ③ 레지스트리 id 직접 생성(minecraft:entity.player.attack.sweep) 순으로 찾는다.
  function soundOf(name) {
    var SE = SoundEvents
    if (!SE) return null
    try {
      var key = String(name || '')
      if (!key) return null
      var ev = null
      try { ev = SE[key] } catch (e0) { ev = null }
      if (ev === undefined || ev === null) {
        var alt = key.replace(/^(ENTITY_|ITEM_|BLOCK_|EVENT_)+/, '')
        if (alt && alt !== key) { try { ev = SE[alt] } catch (e1) { ev = null } }
      }
      if ((ev === undefined || ev === null) && __sndEvCls) {
        try {
          var RLc = Java.loadClass('net.minecraft.resources.ResourceLocation')
          var idStr = key.toLowerCase().replace(/_/g, '.')
          var rl = null
          try { rl = RLc.parse('minecraft:' + idStr) } catch (eRL1) { rl = RLc.fromNamespaceAndPath('minecraft', idStr) }
          ev = __sndEvCls.createVariableRangeEvent(rl)
        } catch (e2) { ev = null }
      }
      if (ev === undefined || ev === null) return null
      try { if (typeof ev.value === 'function') ev = ev.value() } catch (e3) {}
      return ev
    } catch (e) { return null }
  }
  function fxSoundAt(p, name, vol, pitch, x, y, z) {
    try {
      var ev = soundOf(name)
      if (!ev) return
      var src = SoundSource ? SoundSource.PLAYERS : null
      var lv = viewLevel(p)
      if (lv && typeof lv.playSound === 'function') {
        var mx = Number(x) || 0, my = Number(y) || 64, mz = Number(z) || 0
        // 🔊 18번 사운드 믹서: '보스 / 전투' 배율 (실패 시 원래 브로드캐스트)
        try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.srv && typeof ra.srv.playAt === 'function' && ra.srv.playAt(lv, mx, my, mz, ev, src, Number(vol) || 1, Number(pitch) || 1, 'boss')) return } catch (eRa) {}
        lv.playSound(null, mx, my, mz, ev, src, Number(vol) || 1, Number(pitch) || 1)
        return
      }
      if (p && typeof p.playNotifySound === 'function') p.playNotifySound(ev, src, Number(vol) || 1, Number(pitch) || 1)
    } catch (e) {}
  }
  function fxSound(p, name, vol, pitch) {
    var pos = posOf(p)
    if (!pos) return
    fxSoundAt(p, name, vol, pitch, pos.x, pos.y + 1, pos.z)
  }

  // ── 원소 연출 ────────────────────────────────────────────────────
  function elementOfSess(sess) {
    return MC.elementById(sess.elId) || MC.ELEMENTS[MC.DEFAULT_ELEMENT]
  }
  function fxCastStart(p, sess) {
    var pos = posOf(p)
    if (!pos) return
    var el = elementOfSess(sess)
    var i, ang, cx, cz
    // 발밑 마법진 첫 펄스 — 바깥 링 + 안쪽 링 (큰 캐스팅은 처음부터 넓고 촘촘하게)
    var big = !!sess.big
    var outerR = big ? 1.4 : 1.15
    var outerN = big ? 16 : 12
    for (i = 0; i < outerN; i++) {
      ang = (i / outerN) * Math.PI * 2
      cx = pos.x + Math.cos(ang) * outerR
      cz = pos.z + Math.sin(ang) * outerR
      fxDust(p, sess, (i % 2 === 0) ? el.rgb : el.rgb2, cx, pos.y + 0.08, cz, 1, 0, 0, 0, 0, big ? 1.0 : 0.85, el.fallback)
    }
    var innerR = big ? 0.78 : 0.62
    var innerN = big ? 8 : 6
    for (i = 0; i < innerN; i++) {
      ang = (i / innerN) * Math.PI * 2 + Math.PI / 6
      cx = pos.x + Math.cos(ang) * innerR
      cz = pos.z + Math.sin(ang) * innerR
      fxDust(p, sess, el.rgb2, cx, pos.y + 0.05, cz, 1, 0, 0, 0, 0, big ? 0.85 : 0.7, el.fallback)
    }
    var tip = staffTip(p)
    if (tip) fxDust(p, sess, el.rgb2, tip.x, tip.y, tip.z, 2, 0.04, 0.04, 0.04, 0.01, 1.0, el.fallback)
    fxParticle(p, sess, 'ENCHANT', pos.x, pos.y + 0.5, pos.z, big ? 10 : 6, 0.8, 0.4, 0.8, 0.02)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.55, big ? 0.7 : 0.85)
    fxSound(p, 'BLOCK_ENCHANTMENT_TABLE_USE', 0.35, big ? 1.15 : 1.4)
  }
  function fxCastTick(p, sess, progress) {
    var pos = posOf(p)
    if (!pos) return
    var el = elementOfSess(sess)
    var i, ang, cx, cz
    // 1) 발밑 회전 원소 마법진 — 진행률에 따라 도는 두 겹 링.
    //    로아 소서리스 감성(2026-12-22): 캐스팅이 차오를수록 마법진이 커지고·촘촘해지고·빨라진다.
    //    유성 낙하·천벌의 뇌우 같은 큰 캐스팅은 성장폭과 회전 속도를 확실히 키워 "차오르는" 느낌을 준다.
    var big = !!sess.big
    var spin = progress * Math.PI * 2 * (big ? 2.6 : 1)
    var outerR = (big ? 1.35 : 1.15) + progress * (big ? 0.85 : 0.35)
    var outerN = big ? 14 : 10
    var sc = (big ? 0.9 : 0.8) + progress * (big ? 0.85 : 0.35)
    for (i = 0; i < outerN; i++) {
      ang = spin + (i / outerN) * Math.PI * 2
      cx = pos.x + Math.cos(ang) * outerR
      cz = pos.z + Math.sin(ang) * outerR
      fxDust(p, sess, (i % 2 === 0) ? el.rgb : el.rgb2, cx, pos.y + 0.08, cz, 1, 0, 0, 0, 0, sc, el.fallback)
    }
    var innerN = big ? 6 : 4
    for (i = 0; i < innerN; i++) {
      ang = -spin * 1.6 + (i / innerN) * Math.PI * 2
      cx = pos.x + Math.cos(ang) * 0.6
      cz = pos.z + Math.sin(ang) * 0.6
      fxDust(p, sess, el.rgb2, cx, pos.y + 0.06, cz, 1, 0, 0, 0, 0, 0.65 + progress * 0.25, el.fallback)
    }
    if (big) {
      // 큰 캐스팅 — 중간 링(반대 회전) + 발밑에서 피어오르는 원소 불꽃기둥
      var midR = outerR * 0.72
      for (i = 0; i < 8; i++) {
        ang = -spin * 1.25 + (i / 8) * Math.PI * 2 + 0.3
        fxDust(p, sess, el.rgb, pos.x + Math.cos(ang) * midR, pos.y + 0.1, pos.z + Math.sin(ang) * midR, 1, 0, 0, 0, 0, sc * 0.9, el.fallback)
      }
      for (i = 0; i < 4; i++) {
        ang = spin * 0.8 + (i / 4) * Math.PI * 2 + progress * 3.1
        cx = pos.x + Math.cos(ang) * (outerR * 0.4)
        cz = pos.z + Math.sin(ang) * (outerR * 0.4)
        fxParticle(p, sess, i % 2 === 0 ? 'END_ROD' : el.fallback, cx, pos.y + 0.15 + progress * 1.4, cz, 1, 0.02, 0.08, 0.02, 0.01)
      }
      fxParticle(p, sess, 'ENCHANT', pos.x, pos.y + 0.35 + progress * 0.5, pos.z, 4, outerR * 0.5, 0.2, outerR * 0.5, 0.02)
    }
    // 2) 지팡이 끝 응축 — 진행률에 따라 수축하는 링 + 밝아지는 코어
    var tip = staffTip(p)
    if (tip) {
      var r2 = 0.55 * (1 - progress) + 0.06
      for (i = 0; i < 5; i++) {
        ang = spin * 3 + (i / 5) * Math.PI * 2
        fxDust(p, sess, el.rgb, tip.x + Math.cos(ang) * r2, tip.y + Math.sin(ang) * r2 * 0.8,
          tip.z + Math.sin(ang) * r2 * 0.5, 1, 0, 0, 0, 0, 0.7 + progress * 0.3, el.fallback)
      }
      fxDust(p, sess, el.rgb2, tip.x, tip.y, tip.z, 1 + Math.floor(progress * 2), 0.02, 0.02, 0.02, 0.005,
        (big ? 1.1 : 1.0) + progress * 0.5, el.fallback)
      fxParticle(p, sess, 'END_ROD', tip.x, tip.y, tip.z, 1, 0.02, 0.02, 0.02, 0)
    }
    // 3) 잔잔한 차징 사운드 — 100ms 간격 호출에서 높아지는 두 음 교대 (큰 캐스팅은 더 빠르게 올라간다)
    var tickIdx = Math.floor((progress * sess.ms) / 100)
    var pitchUp = progress * (big ? 0.95 : 0.55)
    if (tickIdx % 2 === 0) fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', big ? 0.36 : 0.3, 0.9 + pitchUp)
    else fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', big ? 0.22 : 0.16, 1.0 + pitchUp * 1.2)
    if (big && progress >= 0.75) fxSound(p, 'BLOCK_BEACON_POWER_SELECT', 0.25, 0.9 + progress * 0.6)
  }
  // 발사/발동 직전 — 손끝 원소 방출 링 (선택 스킬 캐스팅 완료 순간)
  function fxCastRelease(p, sess) {
    var el = elementOfSess(sess)
    var tip = staffTip(p) || eyePos(p)
    if (!tip) return
    var i, ang
    for (i = 0; i < 14; i++) {
      ang = (i / 14) * Math.PI * 2
      fxDust(p, sess, (i % 2 === 0) ? el.rgb : el.rgb2, tip.x + Math.cos(ang) * 0.45, tip.y + Math.sin(ang) * 0.3,
        tip.z + Math.sin(ang) * 0.45, 1, 0, 0, 0, 0, 1.1, el.fallback)
    }
    fxParticle(p, sess, 'FLASH', tip.x, tip.y, tip.z, 1, 0, 0, 0, 0)
    fxParticle(p, sess, el.fallback, tip.x, tip.y, tip.z, 8, 0.3, 0.3, 0.3, 0.03)
    fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.7, 1.5, tip.x, tip.y, tip.z)
  }
  function fxCastCancel(p, sess) {
    var pos = posOf(p)
    if (!pos) return
    var el = elementOfSess(sess)
    var i, ang
    for (i = 0; i < 8; i++) {
      ang = (i / 8) * Math.PI * 2
      fxDust(p, sess, el.rgb, pos.x + Math.cos(ang) * 1.15, pos.y + 0.08, pos.z + Math.sin(ang) * 1.15,
        1, 0, 0, 0, 0, 0.7, el.fallback)
    }
    fxParticle(p, sess, 'CLOUD', pos.x, pos.y + 0.6, pos.z, 4, 0.5, 0.2, 0.5, 0.01)
    fxSound(p, 'BLOCK_FIRE_EXTINGUISH', 0.4, 1.4)
    if (sess) sess.fxLeft = 0
  }
  // 완료 — 궤적 + 착탄/최대 사거리 원신풍 다층 폭발 (지형 파괴 없음 · 파티클·사운드뿐)
  function fxBolt(p, sess, eye, dir, tImpact, impact, hit) {
    var el = elementOfSess(sess)
    var tip = staffTip(p) || eye
    var ax = impact.x - tip.x, ay = impact.y - tip.y, az = impact.z - tip.z
    var dist = Math.sqrt(ax * ax + ay * ay + az * az)
    var steps = Math.floor(dist / 1.1)
    if (steps < 4) steps = 4
    if (steps > 20) steps = 20
    var i, f, px, py, pz, ang
    // 1) 마법탄 궤적 — 손끝 → 착탄점
    for (i = 1; i <= steps; i++) {
      f = i / steps
      px = tip.x + ax * f
      py = tip.y + ay * f
      pz = tip.z + az * f
      fxDust(p, sess, (i % 2 === 0) ? el.rgb : el.rgb2, px, py, pz, 1, 0, 0, 0, 0, 1.0, el.fallback)
      if (i % 3 === 0) fxParticle(p, sess, 'END_ROD', px, py, pz, 1, 0, 0, 0, 0)
      if (i % 4 === 0) fxParticle(p, sess, el.fallback, px, py, pz, 1, 0.05, 0.05, 0.05, 0.01)
    }
    // 2) 착탄 다층 폭발
    fxParticle(p, sess, 'FLASH', impact.x, impact.y, impact.z, 1, 0, 0, 0, 0)
    fxParticle(p, sess, 'LIGHT', impact.x, impact.y, impact.z, 1, 0, 0, 0, 0)
    fxDust(p, sess, el.rgb2, impact.x, impact.y, impact.z, 8, 0.18, 0.18, 0.18, 0.02, 1.4, el.fallback)
    for (i = 0; i < 12; i++) {
      ang = (i / 12) * Math.PI * 2
      fxDust(p, sess, el.rgb2, impact.x + Math.cos(ang) * 0.75, impact.y + Math.sin(ang) * 0.3,
        impact.z + Math.sin(ang) * 0.75, 1, 0, 0, 0, 0, 1.05, el.fallback)
    }
    for (i = 0; i < 16; i++) {
      ang = (i / 16) * Math.PI * 2 + 0.2
      fxDust(p, sess, el.rgb, impact.x + Math.cos(ang) * 1.75, impact.y + Math.sin(ang) * 0.5,
        impact.z + Math.sin(ang) * 1.75, 1, 0, 0, 0, 0, 1.25, el.fallback)
    }
    for (i = 0; i < 10; i++) {
      ang = (i / 10) * Math.PI * 2 + 0.45
      fxDust(p, sess, el.rgb2, impact.x + Math.cos(ang) * 2.15, impact.y + 0.15,
        impact.z + Math.sin(ang) * 2.15, 1, 0, 0, 0, 0, 0.9, el.fallback)
    }
    for (i = 0; i < 8; i++) {
      ang = (i / 8) * Math.PI * 2
      fxDust(p, sess, el.rgb2, impact.x + Math.cos(ang) * 0.5, impact.y + 0.5 + (i % 3) * 0.35,
        impact.z + Math.sin(ang) * 0.5, 1, 0, 0, 0, 0, 0.8, el.fallback)
    }
    fxParticle(p, sess, el.fallback, impact.x, impact.y, impact.z, 12, 0.9, 0.7, 0.9, 0.05)
    if (hit) fxParticle(p, sess, 'CRIT', impact.x, impact.y, impact.z, 6, 0.35, 0.35, 0.35, 0.05)
    // 3) 사운드
    fxSoundAt(p, 'ENTITY_ILLUSIONER_CAST_SPELL', 0.9, 1.15, tip.x, tip.y, tip.z)
    fxSoundAt(p, el.hitSound || 'ENTITY_ILLUSIONER_CAST_SPELL', 0.75, 1.0, impact.x, impact.y, impact.z)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 0.5, 1.35, impact.x, impact.y, impact.z)
  }

  // ── 블록 통과 판정 (RpgSkill_Server 와 같은 규칙) ─────────────────
  var PASS_THROUGH_IDS = {
    'minecraft:lily_pad': 1, 'minecraft:short_grass': 1, 'minecraft:tall_grass': 1,
    'minecraft:fern': 1, 'minecraft:large_fern': 1, 'minecraft:dead_bush': 1,
    'minecraft:vine': 1, 'minecraft:glow_lichen': 1, 'minecraft:hanging_roots': 1,
    'minecraft:moss_carpet': 1, 'minecraft:pink_petals': 1, 'minecraft:wildflowers': 1,
    'minecraft:leaf_litter': 1, 'minecraft:bush': 1, 'minecraft:firefly_bush': 1,
    'minecraft:seagrass': 1, 'minecraft:tall_seagrass': 1, 'minecraft:kelp': 1,
    'minecraft:sugar_cane': 1, 'minecraft:wheat': 1, 'minecraft:carrots': 1,
    'minecraft:potatoes': 1, 'minecraft:beetroots': 1, 'minecraft:torchflower': 1,
    'minecraft:pitcher_plant': 1, 'minecraft:nether_wart': 1, 'minecraft:sweet_berry_bush': 1,
    'minecraft:brown_mushroom': 1, 'minecraft:red_mushroom': 1, 'minecraft:crimson_fungus': 1,
    'minecraft:warped_fungus': 1, 'minecraft:crimson_roots': 1, 'minecraft:warped_roots': 1,
    'minecraft:spore_blossom': 1, 'minecraft:big_dripleaf_stem': 1, 'minecraft:cocoa': 1
  }
  var PASS_THROUGH_PARTS = ['_leaves', '_sapling', '_flower', '_tulip', '_petals', '_crop',
    '_roots', '_vines', '_plants', '_grass', '_fern', '_mushroom', '_bud', '_blossom']
  function stateBlockId(st) {
    if (!st) return ''
    var id = ''
    try { id = String(st.id || '') } catch (e0) { id = '' }
    if (id && id !== 'undefined' && id.indexOf(':') > 0) return id.toLowerCase()
    try {
      var b = st.getBlock()
      if (b) {
        try { var sk = String(b.kjs$getKey().location()); if (sk && sk.indexOf(':') > 0) return sk.toLowerCase() } catch (eKey) {}
        try { var sd = String(b.kjs$getId()); if (sd && sd.indexOf(':') > 0) return sd.toLowerCase() } catch (eId) {}
        try { var sb = String(b.id || ''); if (sb && sb.indexOf(':') > 0) return sb.toLowerCase() } catch (eBid) {}
      }
    } catch (e2) {}
    return ''
  }
  function isPassThroughId(id) {
    if (!id) return false
    if (PASS_THROUGH_IDS[id]) return true
    for (var i = 0; i < PASS_THROUGH_PARTS.length; i++) {
      if (id.indexOf(PASS_THROUGH_PARTS[i]) >= 0) return true
    }
    return false
  }
  function isSolidBlock(level, x, y, z) {
    if (!level || !BlockPosCls) return false
    try {
      var bp = new BlockPosCls(Math.floor(x), Math.floor(y), Math.floor(z))
      var st = level.getBlockState(bp)
      if (!st) return false
      try { if (st.isAir()) return false } catch (eAir) {}
      if (isPassThroughId(stateBlockId(st))) return false
      try {
        var shape = st.getCollisionShape(level, bp)
        if (shape && shape.isEmpty()) return false
      } catch (eShape) {
        return false
      }
      return true
    } catch (e) { return false }
  }
  // 시선(eye)에서 dir 방향으로 range 까지 처음 만나는 단단한 벽까지의 거리 (없으면 range)
  function rayBlockDistance(level, eye, dir, range) {
    var maxR = Number(range) || 0
    if (!level || !eye || !dir || !(maxR > 0)) return maxR
    var step = 0.25
    var t = 0.3
    while (t <= maxR + 0.001) {
      if (isSolidBlock(level, eye.x + dir.x * t, eye.y + dir.y * t, eye.z + dir.z * t)) {
        var hit = t - step
        return hit > 0 ? hit : 0
      }
      t += step
    }
    return maxR
  }

  // ── 대상 판정 (기존 RRPG 스킬과 동일 규칙) ─────────────────────────
  function isAttackableMob(p, e) {
    if (!e || e === p) return false
    if (isPlayerLike(e)) return false
    try { if (typeof e.isPlayer === 'function' && e.isPlayer()) return false } catch (e0) {}
    try { if (e.player === true) return false } catch (e1) {}
    try { if (typeof e.isSpectator === 'function' && e.isSpectator()) return false } catch (e2) {}
    try { if (typeof e.isAlive === 'function' && !e.isAlive()) return false } catch (e3) {}
    try { if (typeof e.getHealth !== 'function') return false } catch (e4) {}
    try { var hp = Number(e.getHealth()); if (!(hp > 0)) return false } catch (e5) {}
    try { if (typeof e.isTame === 'function' && e.isTame()) return false } catch (e6) {}
    try { if (typeof e.getOwner === 'function') { var ow = e.getOwner(); if (ow) return false } } catch (e7) {}
    try { if (typeof e.isInvulnerable === 'function' && e.isInvulnerable()) return false } catch (e8) {}
    if (!isRrpgEntity(e)) return false
    return true
  }
  function entitiesAround(p) {
    var out = []
    var lv = viewLevel(p)
    if (lv) {
      try { collectInto(lv.getAllEntities(), out) } catch (e1) {}
    }
    if (out.length === 0) {
      try {
        var server = p.server
        var sl = server ? server.getLevel(DIM) : null
        if (sl) collectInto(sl.getAllEntities(), out)
      } catch (e2) {}
    }
    return out
  }
  function entityIdNum(e) {
    try { return Number(e.getId()) } catch (e0) {}
    try { return Number(e.id) } catch (e1) {}
    return -1
  }
  function hurtTarget(p, e, dmg, knock) {
    var d = Number(dmg) || 0
    if (!(d > 0)) return false
    var hit = false
    // 법사 마법탄·원소 캐스팅 피해 — 스킬 피해 표식(RpgJob.beforeHurt 의 스킬 피해 보너스 대상)
    var _j = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    var _marked = false
    if (_j && _j.srv && typeof _j.srv.beginSkillDamage === 'function') {
      try { _j.srv.beginSkillDamage(); _marked = true } catch (eMark) {}
    }
    try { e.invulnerableTime = 0 } catch (e0) {}
    try {
      var src = p.damageSources().playerAttack(p)
      if (e.hurt(src, d)) hit = true
    } catch (e1) {}
    if (!hit) { try { if (e.hurt(d)) hit = true } catch (e2) {} }
    if (!hit) { try { e.attack(d); hit = true } catch (e3) {} }
    if (_marked) { try { _j.srv.endSkillDamage() } catch (eEnd) {} }
    if (hit && knock > 0) knockAway(p, e, knock)
    return hit
  }
  function knockAway(from, e, strength) {
    try {
      var a = posOf(from), b = posOf(e)
      if (!a || !b) return
      var dx = b.x - a.x, dz = b.z - a.z
      var len = Math.sqrt(dx * dx + dz * dz)
      if (len < 0.01) { var h = lookVec(from); dx = h.x; dz = h.z; len = 1 }
      e.knockback(strength, -dx / len, -dz / len)
    } catch (e1) {}
  }
  function rayMobHits(p, eye, dir, limit, list) {
    var hits = []
    var i, e, c, dx, dy, dz, t, px, py, pz, perp
    for (i = 0; i < list.length; i++) {
      e = list[i]
      if (!isAttackableMob(p, e)) continue
      c = bodyCenter(e)
      if (!c) continue
      dx = c.x - eye.x; dy = c.y - eye.y; dz = c.z - eye.z
      t = dx * dir.x + dy * dir.y + dz * dir.z
      if (t < 0.5 || t > limit) continue
      px = dx - dir.x * t; py = dy - dir.y * t; pz = dz - dir.z * t
      perp = Math.sqrt(px * px + py * py + pz * pz)
      if (perp > MC.HIT_RADIUS + 0.35) continue
      hits.push({ ent: e, t: t })
    }
    hits.sort(function (a, b) { return a.t - b.t })
    return hits
  }

  // ── 패킷 (서버 → 클라) ───────────────────────────────────────────
  function sendCast(p, obj) {
    try { if (p && typeof p.sendData === 'function') p.sendData(CH, obj) } catch (e) { warnOnce('send', e) }
  }
  function pushStart(p, sess) {
    sendCast(p, {
      act: 'start', ms: sess.ms, total: sess.ticks, el: sess.elName, elEn: sess.elEn,
      c1: sess.c1, c2: sess.c2, item: sess.itemName,
      skill: sess.skillId || '', skillName: sess.skillName || '', isSkill: sess.isSkill ? 1 : 0, mana: sess.manaCost
    })
  }
  function pushEnd(p, result, reason, skill) {
    sendCast(p, { act: 'end', result: result, reason: String(reason || ''), hit: 0, dmg: 0, skill: String(skill || '') })
  }
  function pushEndHit(p, hit, dmg, skill) {
    sendCast(p, { act: 'end', result: 'fire', reason: hit ? 'hit' : 'miss', hit: hit ? 1 : 0, dmg: Number(dmg) || 0, skill: String(skill || '') })
  }
  function pushFail(p, reason, ms, skill, name, text) {
    sendCast(p, {
      act: 'fail', reason: String(reason || ''), ms: Math.max(1, Math.round(Number(ms) || MC.FAIL_CD_MS)),
      skill: String(skill || ''), name: String(name || ''), text: String(text || '')
    })
  }
  // 스킬 선택(프라이밍) 패킷 — 클라 HUD 슬롯 발광·상단 안내가 읽는다
  function pushPrime(p, pr) {
    var el = MC.skillElementOf(pr.skillId, mainHandId(p))
    var ms = MC.skillCastMsFor(pr.skillId, mainHandId(p), levelOf(p), statOf(p, STAT_AGI))
    sendCast(p, {
      act: 'prime', skill: pr.skillId, name: pr.name, el: el.name, elEn: el.en, c1: el.hex, c2: el.hex2, ms: ms
    })
  }
  function pushUnprime(p, reason) {
    sendCast(p, { act: 'unprime', reason: String(reason || '') })
  }

  // ── RpgSkill_Server 다리 (직업·해금·쿨타임·마나·무기 검사와 실제 발동) ───
  function skillsApi() {
    try {
      var G = (typeof global !== 'undefined' && global) ? global : null
      var S = G ? G.RpgSkill : null
      return (S && S.srv) ? S.srv : null
    } catch (e0) {}
    return null
  }
  function skillDefOf(skillId) {
    try {
      var G = (typeof global !== 'undefined' && global) ? global : null
      var S = G ? G.RpgSkill : null
      if (S && typeof S.byId === 'function') return S.byId(String(skillId || ''))
    } catch (e0) {}
    return null
  }
  // 2026-12-22 법사 지팡이/마도서 분리 — RpgMageStyle_Shared_v1.js 단일 출처로 현재 무기 자세의 스킬 변형을 고른다
  function mageStyleApi() {
    try {
      var G = (typeof global !== 'undefined' && global) ? global : null
      return G ? G.RpgMageStyle : null
    } catch (e0) {}
    return null
  }
  function resolveMageSkill(p, skill) {
    if (!skill) return null
    var MS = mageStyleApi()
    if (MS && typeof MS.resolveSkillForPlayer === 'function') {
      try {
        var r = MS.resolveSkillForPlayer(p, skill)
        if (r) return r
      } catch (e0) {}
    }
    return skill
  }
  function checkSkillOf(p, skillId) {
    var api = skillsApi()
    if (!api || typeof api.checkSkill !== 'function') return 'blocked'
    try { return String(api.checkSkill(p, skillId) || 'blocked') } catch (e1) { return 'blocked' }
  }
  // 캐스팅 바·안내용 짧은 실패 문구
  function failTextFor(skill, reason, p) {
    var name = skill ? skill.name : '스킬'
    var r = String(reason || '')
    if (r === 'locked') return name + ' — Lv.' + (skill ? skill.unlock : 1) + ' 해금'
    if (r === 'cooldown') {
      var rem = 0
      try {
        var api = skillsApi()
        if (api && skill && typeof api.cooldownLeftOf === 'function') rem = Number(api.cooldownLeftOf(p, skill.id)) || 0
      } catch (e0) {}
      var sec = Math.max(0.1, Math.ceil(rem / 100) / 10)
      return name + ' — 쿨타임 ' + sec.toFixed(1) + '초'
    }
    if (r === 'mana') return name + ' — 마나 부족 (' + ((skill && skill.manaCost) || 0) + ')'
    if (r === 'target') return name + ' — 사거리에 대상 없음'
    if (r === 'blocked') return name + ' — 무기 제한'
    if (r === 'busy') return name + ' — 캐스팅 중'
    return name + ' — 시전 불가'
  }

  // ── 메시지 (스팸 방지) ────────────────────────────────────────────
  var MSG_AT = {}
  function sayThrottle(p, key, text, ms) {
    var uid = playerKey(p)
    if (!uid) return
    var k = uid + '|' + key
    var now = Date.now()
    if (MSG_AT[k] && now - MSG_AT[k] < ms) return
    MSG_AT[k] = now
    actionBar(p, text)
  }

  // ── 세션 상태 ────────────────────────────────────────────────────
  var CASTS = {}         // uid → session
  var COOLDOWN = {}      // uid → until ms (시작 거부·발사 후 0.35초 쿨타임)
  var LAST_PASS_BLOCK = {}  // uid → ms (상호작용 블록 우클릭 직후 따라오는 RightClickItem 차단)
  var PRIMED = {}        // uid → { skillId, name, at, key } — 미리 선택된 스킬(프라이밍)

  // ── 스킬 미리 선택 (스킬 키) ────────────────────────────────────
  //   2026-12-22: 법사 스킬 단축키(SkillTab → castByKey)는 즉시 발동하지 않는다.
  //   · 같은 스킬 키를 다시 누르면 선택 해제, 다른 스킬 키는 즉시 교체된다.
  //   · 해금·쿨타임·마나·무기 검사에서 실패하면 짧은 안내만 띄우고 선택 거부.
  //   · 캐스팅 중에는 바꿀 수 없다. 우클릭으로 캐스팅 발동하면 자동 해제된다.
  function clearPrime(p, reason) {
    if (!p || !isPlayerLike(p)) return false
    var uid = playerKey(p)
    if (!uid || !PRIMED[uid]) return false
    delete PRIMED[uid]
    pushUnprime(p, reason)
    return true
  }
  function prime(p, skillId, keyLabel) {
    if (!p || !isPlayerLike(p)) return 'no_player'
    if (entityDimId(p) !== DIM) return 'notrigger'
    if (jobIdOf(p) !== 'mage') return 'notrigger'
    var skill = skillDefOf(skillId)
    if (!skill || skill.job !== 'mage' || !MC.isMageSkillId(skill.id)) return 'no_skill'
    skill = resolveMageSkill(p, skill) || skill
    var uid = playerKey(p)
    if (!uid) return 'no_player'
    if (CASTS[uid]) {
      sayThrottle(p, 'prime_busy', '§e[스킬] 캐스팅 중에는 스킬을 바꿀 수 없어요.', 500)
      pushFail(p, 'busy', MC.FAIL_CD_MS, skill.id, skill.name, failTextFor(skill, 'busy', p))
      return 'busy'
    }
    var itemId = mainHandId(p)
    if (!MC.isMageStaff(itemId)) {
      sayThrottle(p, 'prime_staff', '§c[스킬] 지팡이를 주손에 들어야 스킬을 고를 수 있어요.', 800)
      pushFail(p, 'blocked', MC.FAIL_CD_MS, skill.id, skill.name, failTextFor(skill, 'blocked', p))
      return 'blocked'
    }
    if (restrictionOfHand(p, 'main')) return 'blocked'
    // 같은 스킬 키를 다시 누르면 선택 해제
    if (PRIMED[uid] && PRIMED[uid].skillId === skill.id) {
      delete PRIMED[uid]
      actionBar(p, '§7[스킬] ' + skill.name + ' 선택 해제')
      pushUnprime(p, 'toggle')
      return 'unprimed'
    }
    // 해금 · 쿨타임 · 마나 — 실패하면 짧은 안내만 띄우고 선택 거부
    var chk = checkSkillOf(p, skill.id)
    if (chk !== 'ok') {
      var reason = (chk === 'locked' || chk === 'cooldown' || chk === 'mana' || chk === 'blocked') ? chk : 'blocked'
      pushFail(p, reason, MC.FAIL_CD_MS, skill.id, skill.name, failTextFor(skill, reason, p))
      return reason
    }
    PRIMED[uid] = { skillId: skill.id, name: skill.name, at: Date.now(), key: String(keyLabel || '') }
    actionBar(p, '§b[스킬] ' + skill.name + ' 선택됨 §7— 우클릭으로 캐스팅 발동')
    pushPrime(p, PRIMED[uid])
    return 'primed'
  }

  function startCast(p, now, skillId) {
    if (!p || !isPlayerLike(p)) return 'none'
    if (entityDimId(p) !== DIM) return 'none'
    if (jobIdOf(p) !== 'mage') return 'none'
    var itemId = mainHandId(p)
    var staff = MC.staffOf(itemId)
    if (!staff) return 'none'
    if (restrictionOfHand(p, 'main')) return 'blocked'
    var uid = playerKey(p)
    if (!uid) return 'none'
    if (CASTS[uid]) return 'busy'
    var sid = String(skillId || '')
    var skill = sid ? skillDefOf(sid) : null
    if (sid && (!skill || skill.job !== 'mage' || !MC.isMageSkillId(skill.id))) { sid = ''; skill = null }
    if (skill) {
      skill = resolveMageSkill(p, skill) || skill
      sid = skill.id
    }
    var cdUntil = Number(COOLDOWN[uid]) || 0
    if (cdUntil > now) {
      var leftSec = Math.ceil((cdUntil - now) / 100) / 10
      sayThrottle(p, 'cd', '§e[마법] 쿨타임 ' + leftSec.toFixed(1) + '초 남았어요.', 400)
      pushFail(p, 'cooldown', cdUntil - now, sid, skill ? skill.name : '', skill ? failTextFor(skill, 'cooldown', p) : '')
      return 'cooldown'
    }
    var cost = MC.MANA_COST
    if (skill) {
      // 선택한 스킬 — 해금·쿨타임·마나·무기 재검증 (실패 시 시작 거부 · 마나/쿨 미소모)
      var chk = checkSkillOf(p, skill.id)
      if (chk !== 'ok') {
        var reason = (chk === 'locked' || chk === 'cooldown' || chk === 'mana' || chk === 'blocked') ? chk : 'blocked'
        pushFail(p, reason, MC.FAIL_CD_MS, skill.id, skill.name, failTextFor(skill, reason, p))
        if (reason === 'locked' || reason === 'blocked') clearPrime(p, reason)
        return reason
      }
      cost = Math.max(0, Number(skill.manaCost) || 0)
    } else {
      var cur = manaOf(p)
      if (cur < MC.MANA_COST) {
        sayThrottle(p, 'mana', '§c[마법탄] 마나가 부족해요 — 필요 마나 ' + MC.MANA_COST + ' / 현재 마나 ' + Math.floor(cur), 600)
        COOLDOWN[uid] = now + MC.FAIL_CD_MS
        pushFail(p, 'mana', MC.FAIL_CD_MS)
        return 'mana'
      }
    }
    var lv = levelOf(p)
    var agi = statOf(p, STAT_AGI)
    var luk = statOf(p, STAT_LUK)
    var ms = skill ? MC.skillCastMsFor(skill.id, itemId, lv, agi) : MC.castMsFor(itemId, lv, agi)
    var pos = posOf(p) || { x: 0, y: 64, z: 0 }
    var el = skill ? MC.skillElementOf(skill.id, itemId) : (staff.element || MC.ELEMENTS[MC.DEFAULT_ELEMENT])
    var sess = {
      uid: uid, name: playerName(p), startedAt: now, endAt: now + ms, ms: ms, ticks: MC.castTicksFor(ms),
      itemId: itemId, itemName: staff.name, level: lv, agi: agi, luk: luk,
      elId: el.id, elName: el.name, elEn: el.en, c1: el.hex, c2: el.hex2,
      skillId: skill ? skill.id : '', skillName: skill ? skill.name : '', isSkill: !!skill,
      manaCost: cost, big: !!(skill && MC.isBigCast(skill.id)),
      startX: pos.x, startY: pos.y, startZ: pos.z, lastX: pos.x, lastY: pos.y, lastZ: pos.z,
      lastFxAt: now - 100, released: false, gui: false, fxLeft: 260
    }
    CASTS[uid] = sess
    fxCastStart(p, sess)
    pushStart(p, sess)
    return 'started'
  }
  function cancelCast(p, sess, reason) {
    if (sess && sess.uid) delete CASTS[sess.uid]
    if (!p) return
    try { fxCastCancel(p, sess) } catch (e) {}
    pushEnd(p, 'cancel', reason || 'cancel', sess ? sess.skillId : '')
  }
  // 완료 — 선택 스킬이면 completeSkillCast 로 위임, 아니면 기본 원소 마법탄
  function completeCast(p, sess, now) {
    var uid = sess.uid
    delete CASTS[uid]
    if (entityDimId(p) !== DIM || !isAlivePlayer(p) || jobIdOf(p) !== 'mage' ||
        mainHandId(p) !== sess.itemId || restrictionOfHand(p, 'main')) {
      try { fxCastCancel(p, sess) } catch (e0) {}
      pushEnd(p, 'cancel', 'invalid', sess.skillId)
      return 'cancel'
    }
    if (sess.isSkill) return completeSkillCast(p, sess, now)
    var cur = manaOf(p)
    if (cur < MC.MANA_COST) {
      sayThrottle(p, 'mana', '§c[마법탄] 마나가 부족해요 — 필요 마나 ' + MC.MANA_COST + ' / 현재 마나 ' + Math.floor(cur), 600)
      COOLDOWN[uid] = now + MC.FAIL_CD_MS
      try { fxCastCancel(p, sess) } catch (e1) {}
      pushFail(p, 'mana', MC.FAIL_CD_MS)
      return 'mana'
    }
    // 마나는 완료 시점에만 차감한다(취소 때 미소모)
    setMana(p, Math.max(0, cur - MC.MANA_COST))
    COOLDOWN[uid] = now + MC.FAIL_CD_MS
    var dmg = MC.boltDamageOf(sess.itemId, sess.level, sess.agi, sess.luk)
    var lv = viewLevel(p)
    var eye = eyePos(p)
    if (!eye) { pushEnd(p, 'cancel', 'noeye'); return 'cancel' }
    var dir = lookVec(p)
    var wallT = rayBlockDistance(lv, eye, dir, MC.RANGE)
    var limit = MC.RANGE
    if (wallT < limit) limit = wallT
    var list = entitiesAround(p)
    var hits = rayMobHits(p, eye, dir, limit, list)
    var hitEnt = null
    var impactT = limit
    if (hits.length > 0) { hitEnt = hits[0].ent; impactT = hits[0].t }
    var impact = { x: eye.x + dir.x * impactT, y: eye.y + dir.y * impactT, z: eye.z + dir.z * impactT }
    var dealt = false
    if (hitEnt) dealt = hurtTarget(p, hitEnt, dmg, 0.25)
    fxBolt(p, sess, eye, dir, impactT, impact, dealt)
    pushEndHit(p, dealt, dmg, '')
    return hitEnt ? 'hit' : 'miss'
  }
  // 선택한 스킬 캐스팅 완료 — 서버가 쿨타임·마나·해금·무기를 다시 검증한 뒤 RpgSkill_Server.castDirect 로 실행.
  //   지팡이 공격력 합산·원신풍 이펙트·궁극기 비네트은 모두 기존 RpgSkill_Server / RpgSkillTier_Server 를 그대로 재사용한다.
  function completeSkillCast(p, sess, now) {
    var uid = sess.uid
    var skill = skillDefOf(sess.skillId)
    skill = resolveMageSkill(p, skill) || skill
    var api = skillsApi()
    var chk = checkSkillOf(p, sess.skillId)
    if (chk !== 'ok') {
      COOLDOWN[uid] = now + MC.FAIL_CD_MS
      try { fxCastCancel(p, sess) } catch (e1) {}
      var reason0 = (chk === 'locked' || chk === 'cooldown' || chk === 'mana' || chk === 'blocked') ? chk : 'blocked'
      if (reason0 === 'locked' || reason0 === 'blocked') clearPrime(p, reason0)
      pushFail(p, reason0, MC.FAIL_CD_MS, sess.skillId, sess.skillName, failTextFor(skill, reason0, p))
      return reason0
    }
    if (!api || typeof api.castDirect !== 'function') {
      try { fxCastCancel(p, sess) } catch (e2) {}
      pushFail(p, 'blocked', MC.FAIL_CD_MS, sess.skillId, sess.skillName, failTextFor(skill, 'blocked', p))
      return 'blocked'
    }
    var res = ''
    try { res = String(api.castDirect(p, sess.skillId, '우클릭') || '') } catch (e3) { warnOnce('cast_direct', e3); res = 'fail' }
    if (res !== 'ok') {
      COOLDOWN[uid] = now + MC.FAIL_CD_MS
      try { fxCastCancel(p, sess) } catch (e4) {}
      var reason1 = (res === 'no_target') ? 'target' : ((res === 'locked') ? 'locked' : ((res === 'blocked') ? 'blocked' : (res === 'cooldown' ? 'cooldown' : (res === 'mana' ? 'mana' : 'fail'))))
      if (reason1 === 'locked' || reason1 === 'blocked') clearPrime(p, reason1)
      pushFail(p, reason1, MC.FAIL_CD_MS, sess.skillId, sess.skillName, failTextFor(skill, reason1, p))
      return reason1
    }
    // 발동 성공 — tryCast 가 스킬 쿨타임·마나를 처리했다. 완료 플래시 + 원소 방출 연출, 선택 상태 자동 해제
    COOLDOWN[uid] = now + MC.FAIL_CD_MS
    try { fxCastRelease(p, sess) } catch (e5) {}
    pushEndHit(p, 0, 0, sess.skillId)
    clearPrime(p, 'cast')
    return 'skill'
  }

  // ── 1) 근접 평타 차단 (AttackEntityEvent · LOWEST) ──────────────────
  //   RpgSkill_Server(공중 공격 → 번개) · RpgWeapon_Server(무기 제한)가 먼저 처리한다.
  //   스킬·마법탄의 hurtTarget 피해는 이 이벤트를 거치지 않으므로 막히지 않는다.
  function onAttackEntity(event) {
    if (isCanceledEvent(event)) return false     // 무기 제한 등 앞선 시스템이 이미 취소
    var p = playerOf(event)
    if (!p || !isPlayerLike(p)) return false
    if (entityDimId(p) !== DIM) return false
    if (jobIdOf(p) !== 'mage') return false
    sayThrottle(p, 'no_melee', MC.MSG_NO_MELEE, MC.MELEE_MSG_MS)
    return true
  }

  // ── 2) 우클릭 캐스팅 (RightClickItem · LOWEST) ──────────────────────
  //   RpgSkill_Server 의 화염구(우클릭 스킬)가 먼저 발동해 이벤트를 취소했으면 취소된 이벤트는 무시한다.
  function onRightClickItem(event) {
    if (isCanceledEvent(event)) return { cancel: false, result: 'canceled' }
    var p = playerOf(event)
    if (!p || !isPlayerLike(p)) return { cancel: false, result: 'none' }
    if (entityDimId(p) !== DIM) return { cancel: false, result: 'none' }
    if (jobIdOf(p) !== 'mage') return { cancel: false, result: 'none' }
    if (eventHand(event) === 'off') return { cancel: false, result: 'offhand' }
    var itemId = mainHandId(p)
    if (!MC.isMageStaff(itemId)) return { cancel: false, result: 'not_staff' }
    var uid = playerKey(p)
    var now = Date.now()
    if (uid && LAST_PASS_BLOCK[uid] && now - LAST_PASS_BLOCK[uid] < 200) {
      return { cancel: false, result: 'pass_block' }
    }
    // 타 직업·저레벨 지팡이는 RpgWeapon_Server 가 먼저 막는다(액션바 안내 포함)
    if (restrictionOfHand(p, 'main')) return { cancel: false, result: 'restricted' }
    if (uid && CASTS[uid]) return { cancel: true, result: 'busy' }
    // 2026-12-22: 우클릭 = 선택된 스킬 캐스팅(선택 없으면 기본 원소 마법탄)
    var pr = uid ? PRIMED[uid] : null
    var res = startCast(p, now, pr ? pr.skillId : '')
    if (res === 'none') return { cancel: false, result: 'none' }
    if (res === 'blocked') return { cancel: false, result: 'restricted' }
    return { cancel: true, result: res }
  }

  // 상호작용 블록(상자·문 등) 우클릭 직후 따라오는 RightClickItem 은 캐스팅을 시작하지 않는다
  var PASS_BLOCK_PARTS = [
    'chest', 'barrel', 'shulker_box', 'door', 'trapdoor', 'fence_gate', 'gate', 'button', 'lever',
    'crafting_table', 'table', 'furnace', 'smelter', 'anvil', 'grindstone', 'smithing', 'enchant',
    'stonecutter', 'loom', 'cartography', 'lectern', 'sign', 'bed', 'campfire', 'bell', 'jukebox',
    'note_block', 'cake', 'candle', 'composter', 'beehive', 'bee_nest', 'cauldron', 'respawn_anchor',
    'chiseled_stone_bricks', 'portal'
  ]
  function isPassBlockId(blockId) {
    var id = String(blockId || '').toLowerCase()
    if (!id) return false
    var path = id.indexOf(':') >= 0 ? id.substring(id.indexOf(':') + 1) : id
    for (var i = 0; i < PASS_BLOCK_PARTS.length; i++) {
      if (path.indexOf(PASS_BLOCK_PARTS[i]) >= 0) return true
    }
    return false
  }
  function blockIdAt(event) {
    try {
      var lv = event.getLevel()
      var lb = lv.kjs$getBlock(event.getPos())
      if (lb) {
        var a = String(typeof lb.kjs$getId === 'function' ? lb.kjs$getId() : lb.id)
        if (a && a.indexOf(':') > 0) return a
      }
    } catch (e0) {}
    try {
      var st = event.getLevel().getBlockState(event.getPos())
      var k = String(st.getBlock().kjs$getKey().location())
      if (k && k.indexOf(':') > 0) return k
    } catch (e1) {}
    return ''
  }
  function onRightClickBlock(event) {
    var p = playerOf(event)
    if (!p || !isPlayerLike(p)) return
    if (entityDimId(p) !== DIM) return
    if (jobIdOf(p) !== 'mage') return
    if (!MC.isMageStaff(mainHandId(p))) return
    if (isCrouch(p)) return
    if (!isPassBlockId(blockIdAt(event))) return
    var uid = playerKey(p)
    if (uid) LAST_PASS_BLOCK[uid] = Date.now()
  }

  // ── 3) 캐스팅 진행 (PlayerEvents.tick) ─────────────────────────────
  //   같은 틱에서 선택(PRIMED) 상태도 검증한다 — 무기 교체·사망·차원 이동·직업 변경이면 선택 해제.
  function onPlayerTick(event) {
    var p = null
    try { p = event.player } catch (e0) {}
    if (!p || !isPlayerLike(p)) return
    var uid = playerKey(p)
    if (!uid) return
    // 선택 상태 검증(캐스팅 중이 아니어도 매 틱)
    if (PRIMED[uid]) {
      var MSg = mageStyleApi()
      if (entityDimId(p) !== DIM) clearPrime(p, 'dim')
      else if (!isAlivePlayer(p)) clearPrime(p, 'dead')
      else if (jobIdOf(p) !== 'mage') clearPrime(p, 'job')
      else if (!MC.isMageStaff(mainHandId(p)) || restrictionOfHand(p, 'main')) clearPrime(p, 'weapon')
      else if (MSg && typeof MSg.styleOfId === 'function' && MSg.styleOfId(PRIMED[uid].skillId) !== MSg.styleOfPlayer(p)) clearPrime(p, 'weapon')
    }
    var sess = CASTS[uid]
    if (!sess) return
    var now = Date.now()
    // 안전 취소
    if (entityDimId(p) !== DIM) { cancelCast(p, sess, 'dim'); return }
    if (!isAlivePlayer(p)) { cancelCast(p, sess, 'dead'); return }
    if (jobIdOf(p) !== 'mage') { cancelCast(p, sess, 'job'); return }
    if (mainHandId(p) !== sess.itemId) { cancelCast(p, sess, 'weapon'); return }
    if (restrictionOfHand(p, 'main')) { cancelCast(p, sess, 'weapon'); return }
    if (sess.released) { cancelCast(p, sess, 'release'); return }
    if (sess.gui) { cancelCast(p, sess, 'gui'); return }
    var pos = posOf(p)
    if (pos) {
      var sx = pos.x - sess.lastX, sy = pos.y - sess.lastY, sz = pos.z - sess.lastZ
      var step = Math.sqrt(sx * sx + sy * sy + sz * sz)
      sess.lastX = pos.x; sess.lastY = pos.y; sess.lastZ = pos.z
      var dx = pos.x - sess.startX, dy = pos.y - sess.startY, dz = pos.z - sess.startZ
      var fromStart = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (step > MC.MAX_TICK_MOVE || fromStart > MC.MAX_CAST_MOVE) { cancelCast(p, sess, 'move'); return }
    }
    if (now >= sess.endAt) { completeCast(p, sess, now); return }
    if (now - sess.lastFxAt >= 100) {
      var progress = (now - sess.startedAt) / sess.ms
      if (progress < 0) progress = 0
      if (progress > 1) progress = 1
      fxCastTick(p, sess, progress)
      sess.lastFxAt = now
    }
  }

  // ── 4) 클라 → 서버 동기화 패킷 (우클릭 해제 · GUI 열림) ──────────────
  function onCastPacket(event) {
    var p = null
    try { p = event.player } catch (e0) {}
    if (!p || !isPlayerLike(p)) return
    var uid = playerKey(p)
    if (!uid) return
    var data = null
    try { data = event.data } catch (e1) { return }
    var act = nbtStr(data, 'act')
    var sess = CASTS[uid]
    if (act === 'release') {
      if (sess) sess.released = true   // 우클릭 뗌 — 캐스팅만 취소, 스킬 선택은 유지
      return
    }
    if (act === 'gui') {
      if (sess) sess.gui = true
      if (PRIMED[uid]) { delete PRIMED[uid]; pushUnprime(p, 'gui') }   // GUI 열림 — 캐스팅·선택 모두 해제
      return
    }
  }

  // ── 법사 스킬 5종 지팡이 공격력 합산 (RpgSkill_Server.powerOf 가 호출) ──
  function staffAttackOfPlayer(p) {
    if (!p || !isPlayerLike(p)) return 0
    var itemId = mainHandId(p)
    if (!MC.isMageStaff(itemId)) return 0
    return MC.staffAttackOf(itemId, levelOf(p))
  }
  function staffSkillBonusOfPlayer(p, skill) {
    if (!p || !isPlayerLike(p)) return 0
    var itemId = mainHandId(p)
    if (!MC.isMageStaff(itemId)) return 0
    if (!skill || skill.job !== 'mage') return 0
    return MC.skillStaffBonusOf(itemId, levelOf(p), skill)
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  var EVENT_ATTACK = 'net.neoforged.neoforge.event.entity.player.AttackEntityEvent'
  var EVENT_RC_ITEM = 'net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickItem'
  var EVENT_RC_BLOCK = 'net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickBlock'

  var attackHandler = function (event) {
    var cancel = false
    safe('attack', function () { cancel = onAttackEntity(event) })
    if (cancel) event.setCanceled(true)
  }
  try {
    // LOWEST — RpgSkill_Server(번개) · RpgWeapon_Server 가 먼저 처리한 뒤 마지막에 법사 평타를 막는다
    NativeEvents.onEvent('LOWEST', EVENT_ATTACK, attackHandler)
  } catch (eReg1) {
    try {
      NativeEvents.onEvent(EVENT_ATTACK, attackHandler)
    } catch (eReg1b) { console.error(TAG + ' AttackEntityEvent 등록 실패: ' + eReg1b) }
  }

  var rcItemHandler = function (event) {
    var res = null
    safe('rc_item', function () { res = onRightClickItem(event) })
    if (res && res.cancel) event.setCanceled(true)
  }
  try {
    // LOWEST — 화염구 스킬(RpgSkill_Server · NORMAL)이 먼저 발동하면 취소된 이벤트를 그대로 둔다
    NativeEvents.onEvent('LOWEST', EVENT_RC_ITEM, rcItemHandler)
  } catch (eReg2) {
    try {
      NativeEvents.onEvent(EVENT_RC_ITEM, rcItemHandler)
    } catch (eReg2b) { console.error(TAG + ' RightClickItem 등록 실패: ' + eReg2b) }
  }

  try {
    NativeEvents.onEvent('LOWEST', EVENT_RC_BLOCK, function (event) {
      safe('rc_block', function () { onRightClickBlock(event) })
    })
  } catch (eReg3) {
    try {
      NativeEvents.onEvent(EVENT_RC_BLOCK, function (event) {
        safe('rc_block', function () { onRightClickBlock(event) })
      })
    } catch (eReg3b) { console.error(TAG + ' RightClickBlock 등록 실패: ' + eReg3b) }
  }

  try {
    NetworkEvents.dataReceived(CH, function (event) {
      safe('cast_packet', function () { onCastPacket(event) })
    })
  } catch (eReg4) { console.error(TAG + ' ' + CH + ' 등록 실패: ' + eReg4) }

  try {
    PlayerEvents.tick(function (event) {
      safe('tick', function () { onPlayerTick(event) })
    })
  } catch (eReg5) { console.error(TAG + ' PlayerEvents.tick 등록 실패: ' + eReg5) }

  try {
    PlayerEvents.loggedOut(function (event) {
      safe('logout', function () {
        var p = null
        try { p = event.player } catch (e0) {}
        var uid = p ? playerKey(p) : ''
        if (!uid) return
        delete CASTS[uid]
        delete COOLDOWN[uid]
        delete LAST_PASS_BLOCK[uid]
        delete PRIMED[uid]
      })
    })
  } catch (eReg6) { console.error(TAG + ' PlayerEvents.loggedOut 등록 실패: ' + eReg6) }

  // ── QA · 다른 스크립트용 다리 (새 global 키 없이 기존 MC.srv 속성만 채운다) ──
  try {
    MC.srv = {
      CH: CH,
      startCast: startCast,
      completeCast: completeCast,
      cancelCast: cancelCast,
      onAttackEntity: onAttackEntity,
      onRightClickItem: onRightClickItem,
      onRightClickBlock: onRightClickBlock,
      onPlayerTick: onPlayerTick,
      onCastPacket: onCastPacket,
      staffAttackOf: staffAttackOfPlayer,
      staffSkillBonus: staffSkillBonusOfPlayer,
      prime: prime,
      clearPrime: clearPrime,
      PRIMED: PRIMED,
      boltDamageOf: function (p) {
        if (!p || !isPlayerLike(p)) return 0
        return MC.boltDamageOf(mainHandId(p), levelOf(p), statOf(p, STAT_AGI), statOf(p, STAT_LUK))
      },
      fxCastStart: fxCastStart,
      fxCastTick: fxCastTick,
      fxCastRelease: fxCastRelease,
      fxBolt: fxBolt,
      fxCastCancel: fxCastCancel,
      rayBlockDistance: rayBlockDistance,
      isAttackableMob: isAttackableMob,
      CASTS: CASTS,
      COOLDOWN: COOLDOWN,
      LAST_PASS_BLOCK: LAST_PASS_BLOCK
    }
  } catch (eSrv) {}

  console.info(TAG + ' 로드 완료 — RRPG 법사 평타 차단 · 스킬 선택→우클릭 캐스팅(스킬 5종 600~1200ms · 기본 마법탄 ' +
    MC.CAST_MS + 'ms) · 마나 ' + MC.MANA_COST + ' · ' + MC.RANGE + '블록 마법탄 · 지팡이 ' + MC.STAFF_IDS.length + '종 원소 · 지팡이 스킬 딜 합산')
})()
