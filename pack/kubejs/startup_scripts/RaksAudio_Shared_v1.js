// kubejs/startup_scripts/RaksAudio_Shared_v1.js
// 🔊 18번 — 사운드 개별 볼륨 설정 공통 그릇 (v1 · 2026-12-30 · main only)
//
// KubeJS 1.21 규칙: `global` 의 '키' 는 startup 스크립트에서만 만들 수 있다.
//   그래서 그릇(global.RaksAudio)만 여기서 만들고,
//     · 클라이언트 스크립트(RaksAudio_Client_v1.js)가 `global.RaksAudio.cli = {...}` 로 mixer·저장·재생을 채우고
//     · 서버 스크립트(RaksAudio_Server_v1.js)가 `global.RaksAudio.srv = {...}` 로 수신·플레이어별 배율을 채운다.
//
// 카테고리 (실제 우리 서버·클라이언트 스크립트가 내는 소리만 — 합성음 없음 · 바닐라/기존 녹음 원본만):
//   master  전체          모든 카테고리에 곱하는 마스터
//   ui      UI / 메뉴     클라이언트 UI 버튼·탭·창 열기 클릭음 (UI_BUTTON_CLICK 등, 20개 클라 스크립트)
//   notify  알림 / 시스템 칭호 해금음(Profile_Server) · 바닥 청소 카운트다운(ItemCleanup_Server)
//   fishing 낚시          입질·포획·전설/신화 알림(Fishing_Server) · 미니게임 시작/릴 감기 녹음(Fishing_Client)
//   boss    보스 / 전투   보스 경고·공격 연출(RpgBossSpore · RpgBossVoid) · 전투 스킬 소리(MageCast · FastBow · Potion)
//   life    생활 / 제작   농사·채집(Life_Server) · 강화 연출(Forge_Server)

(() => {
  if (typeof global === 'undefined' || !global) return

  var CATS = [
    { id: 'master', label: '전체', desc: '모든 카테고리 볼륨에 함께 곱해져요', icon: 'ic_master', preview: '', pitch: 1.0, vol: 0 },
    { id: 'ui', label: 'UI / 메뉴', desc: '버튼 · 탭 · 창 열기 클릭음', icon: 'ic_ui', preview: 'UI_BUTTON_CLICK', pitch: 1.0, vol: 0.6 },
    { id: 'notify', label: '알림 / 시스템', desc: '칭호 해금음 · 바닥 청소 카운트다운', icon: 'ic_notify', preview: 'UI_TOAST_CHALLENGE_COMPLETE', pitch: 1.15, vol: 0.55 },
    { id: 'fishing', label: '낚시', desc: '입질 · 포획 알림 · 릴 감기 소리', icon: 'ic_fishing', preview: 'kubejs:fishing.reel_in', pitch: 1.0, vol: 0.8 },
    { id: 'boss', label: '보스 / 전투', desc: '보스 경고 · 공격 연출 · 전투 스킬', icon: 'ic_boss', preview: 'WARDEN_ROAR', pitch: 1.25, vol: 0.4 },
    { id: 'life', label: '생활 / 제작', desc: '농사 · 채집 · 강화 연출', icon: 'ic_life', preview: 'PLAYER_LEVELUP', pitch: 1.3, vol: 0.5 }
  ]
  // 마스터를 뺀 세부 카테고리 id (저장 파일의 vol/muted 키와 같은 순서)
  var IDS = ['ui', 'notify', 'fishing', 'boss', 'life']

  function hasId(id) {
    for (var i = 0; i < IDS.length; i++) if (IDS[i] === id) return true
    return false
  }

  function clampPct(v) {
    var n = Number(v)
    if (!isFinite(n)) return 100
    n = Math.round(n)
    if (n < 0) n = 0
    if (n > 100) n = 100
    return n
  }

  function defaults() {
    return {
      version: 1,
      vol: { master: 100, ui: 100, notify: 100, fishing: 100, boss: 100, life: 100 },
      muted: { master: false, ui: false, notify: false, fishing: false, boss: false, life: false },
      updatedAt: 0
    }
  }

  // 깨진 파일·옛 값·문자열 숫자도 전부 안전한 기본값으로 정리한다 (모르는 키는 버린다)
  function sanitize(raw) {
    var out = defaults()
    if (!raw || typeof raw !== 'object') return out
    var sv = raw.vol
    var sm = raw.muted
    var src = (sv && typeof sv === 'object') ? sv : raw
    var m = (sm && typeof sm === 'object') ? sm : {}
    var i, id, v, mu
    out.vol.master = clampPct(src.master === undefined ? 100 : src.master)
    out.muted.master = m.master === true || m.master === 1 || m.master === 'true'
    for (i = 0; i < IDS.length; i++) {
      id = IDS[i]
      v = src[id] === undefined ? 100 : src[id]
      out.vol[id] = clampPct(v)
      mu = m[id]
      out.muted[id] = mu === true || mu === 1 || mu === 'true'
    }
    var u = Number(raw.updatedAt)
    out.updatedAt = (isFinite(u) && u > 0) ? Math.floor(u) : 0
    return out
  }

  // 최종 배율(0~1) — 카테고리 음소거 또는 마스터 음소거면 0, 아니면 (마스터/100) × (카테고리/100)
  function eff(prefs, cat) {
    var p = prefs && typeof prefs === 'object' ? prefs : null
    if (!p || !p.vol || !p.muted) return 1
    if (cat === 'master' || !cat) {
      if (p.muted.master) return 0
      return clampPct(p.vol.master) / 100
    }
    if (!hasId(cat)) return 1
    if (p.muted.master || p.muted[cat]) return 0
    return (clampPct(p.vol.master) / 100) * (clampPct(p.vol[cat]) / 100)
  }

  // 클라이언트 → 서버 패킷 (flat · 숫자만 — CompoundTag 로 읽기 쉽게)
  function toWire(prefs) {
    var p = sanitize(prefs)
    return {
      v: 1,
      vm: p.vol.master, vu: p.vol.ui, vn: p.vol.notify, vf: p.vol.fishing, vb: p.vol.boss, vl: p.vol.life,
      mm: p.muted.master ? 1 : 0, mu: p.muted.ui ? 1 : 0, mn: p.muted.notify ? 1 : 0,
      mf: p.muted.fishing ? 1 : 0, mb: p.muted.boss ? 1 : 0, ml: p.muted.life ? 1 : 0
    }
  }

  // 서버 수신 payload(CompoundTag 또는 평범한 객체) → prefs
  //   · 키가 없으면 기본값(100% · 음소거 아님) — CompoundTag.getDouble 은 없는 키도 0 이라 contains 로 구분한다.
  function fromWire(data) {
    var out = defaults()
    if (!data) return out
    function has(k) {
      try { if (typeof data.contains === 'function') return !!data.contains(k) } catch (e0) {}
      try { return Object.prototype.hasOwnProperty.call(data, k) } catch (e1) {}
      return false
    }
    function num(k) {
      if (!has(k)) return 100
      try { if (typeof data.getDouble === 'function') return Number(data.getDouble(k)) } catch (e0) {}
      try { return Number(data[k]) } catch (e1) {}
      return 100
    }
    function flag(k) {
      if (!has(k)) return false
      try { if (typeof data.getDouble === 'function') return Number(data.getDouble(k)) !== 0 } catch (e0) {}
      try { return !!data[k] && Number(data[k]) !== 0 } catch (e1) {}
      return false
    }
    out.vol.master = clampPct(num('vm'))
    out.vol.ui = clampPct(num('vu'))
    out.vol.notify = clampPct(num('vn'))
    out.vol.fishing = clampPct(num('vf'))
    out.vol.boss = clampPct(num('vb'))
    out.vol.life = clampPct(num('vl'))
    out.muted.master = flag('mm')
    out.muted.ui = flag('mu')
    out.muted.notify = flag('mn')
    out.muted.fishing = flag('mf')
    out.muted.boss = flag('mb')
    out.muted.life = flag('ml')
    out.updatedAt = Date.now()
    return out
  }

  global.RaksAudio = {
    VERSION: 1,
    CFG_FILE: 'raks_audio_prefs.json',
    CHANNEL: 'raks_audio:prefs',
    CATS: CATS,
    IDS: IDS,
    defaults: defaults,
    sanitize: sanitize,
    eff: eff,
    toWire: toWire,
    fromWire: fromWire,
    clampPct: clampPct,
    cli: null,
    srv: null
  }
})()
