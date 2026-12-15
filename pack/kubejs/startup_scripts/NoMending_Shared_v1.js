// kubejs/startup_scripts/NoMending_Shared_v1.js
// 수선(mending) 정리 스크립트의 공유 그릇 — **startup 전용**
//
// KubeJS 1.21 규칙: `global` 의 '키' 는 startup 스크립트에서만 만들 수 있다.
//   서버/클라 스크립트가 `global.X = ...` 로 키를 새로 넣으면
//   "'global' cannot be assigned to in client or server scripts" 로 **그 파일 로드가 실패**한다.
//   (2026-12-15: Forge_Server_v8.js 의 `global.ForgeCore = {...}` 때문에 모루·각인·감정이 전부 안 열렸다)
//
// 그래서 그릇만 여기서 만들고, NoMending_v1.js(서버)는 이 객체의 '속성'만 채운다.
(() => {
  global.NoMending = {}
})()
