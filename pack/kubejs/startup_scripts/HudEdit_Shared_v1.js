// kubejs/startup_scripts/HudEdit_Shared_v1.js
// 🎛️ HUD 편집 모드 공통 그릇 — **startup 전용** (v1 · 2026-12-30)
//
// KubeJS 1.21 규칙: `global` 의 '키' 는 startup 스크립트에서만 만들 수 있다.
//   클라이언트 스크립트(HudEdit_Client_v1.js)가 `global.HudEdit = {...}` 로 키를 새로 넣으면
//   "'global' cannot be assigned to in client or server scripts" 로 그 파일 로드가 실패한다.
//   그래서 그릇만 여기서 만들고, HudEdit_Client_v1.js 가 이 객체의 '속성'만 채운다.
//
// 값은 모두 클라이언트 기본값이며 HudEdit_Client_v1.js 가 같은 값으로 맞춰 쓴다.
//
// 로드 순서 무관 등록: 클라이언트 스크립트는 파일 이름 순(또는 폴더 순)으로 로드되는데
//   HudEdit_Client_v1.js 보다 먼저 로드된 HUD 스크립트(예: Chat_Client · Fishing_Client)가
//   global.HudEdit.register(...) 를 부르면 그 시점엔 실제 register 가 아직 없다.
//   그래서 여기서 임시 register(대기열 _pending 에 쌓기만 함)를 미리 만들어 두고,
//   HudEdit_Client_v1.js 가 로드되자마자 대기열을 실제 register 로 옮긴다.
(() => {
  if (typeof global === 'undefined' || !global) return
  global.HudEdit = {
    VERSION: 1,
    CFG_FILE: 'raks_hud_layout.json',
    MIN_SCALE: 0.6,
    MAX_SCALE: 1.6,
    SCALE_STEP: 0.05,
    SNAP_PX: 6,
    _pending: [],
    register: function (id, meta) {
      try { global.HudEdit._pending.push({ id: id, meta: meta }); return true } catch (e) { return false }
    }
  }
})()
