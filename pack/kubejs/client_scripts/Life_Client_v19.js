// kubejs/client_scripts/Life_Client_v19.js
// 생활 수첩 + 인벤토리 확장 창 + 왼쪽 사이드 독 + 장신구(Curios) 칸 + 위치 공유 HUD
// 필요: kubejs/startup_scripts/Life_Shared_v4.js + kubejs/server_scripts/Life_Server_v6.js
//
// v20.5 (2027-01-02) — 인벤토리 «SET B · 판타지 컬러» 외부 무료 에셋 적용 (형락님 선택 · 그림만, 좌표·기능 100% 그대로)
//   · 확정 시안 inv_ext_B.png 의 실제 외부 원본 파일만 사용(코드로 그린 아이콘 0):
//     - Shikashi's Fantasy Icons Pack v2 — Matt Firth (shikashipx), CC BY 4.0 (일부 game-icons.net CC BY 3.0)
//       : 코인(coin_crown) · 빈 갑옷 5종(투구 helm_barbute · 갑옷 armor_steel · 바지 pants_trousers ·
//         신발 boots_steeltoe · 방패 shield_checkered) · 빈 장신구 10종 · 합치기 버튼(auto_refresh)
//       : 빈 칸(갑옷·장신구)은 절제된 어두운 실루엣 톤(dim) · 착용 중 장신구 칸은 골드 테두리로 컬러 강조
//     - Lucide (ISC) : 정렬 3종 글리프 (이름순 arrow-down-a-z 골드 · 등급순 arrow-down-wide-narrow ·
//       레벨순 arrow-down-0-1 베이지) — 아틀라스에 흰 글리프로 넣고 런타임 색 틴트
//     - Kenney Fantasy UI Borders (CC0) : win9·panel panel-border-003 골드 프레임 · slot/slotHot panel-border-011 골드 테두리
//   · 바뀐 그림은 life_glass/icons.png(칸 10 · 15~19 · 20~29 · 30~33) · win9.png · panel.png · slot.png · slotHot.png · credits.txt 뿐
//     (25장 · 34칸 · 9조각 규격·알파·크기 그대로 · 새 파일 0 · 코드로 그린 아이콘 0)
//   · v20.4 유지: coverVanillaPreview 불투명 스모크 지우개 + Depth Test off · 캡슐 세그먼트 없음 ·
//     [이름순] [등급순] [레벨순] [합치기] 16×16 4버튼 · 다크 툴팁 카드(노란 제목 + 구분선 + 설명 2줄, z=500)
//
// v20.4 (2027-01-02) — 인벤토리 캐릭터 2겹 표시 완전 수정 + 정렬 UI 통합
//   · [버그] 캐릭터가 2개로 보임 (형락님 제보 "그리고 캐릭터 두개보이고" · 1.5.83) —
//     원인: v20.3(G1 · 932ae96)의 drawCharPreview «7겹 페더 스모크 커버» 가 Post z=120 에서
//     최대 알파 0xCC(80%) · 범위 x 35..81 · y 6..93 뿐이라, 바닐라 InventoryScreen.renderBg 가
//     먼저 그린 작은 3D 캐릭터(미리보기 박스 x 26..75 · y 8..78 + EpicFight 단검 끝은 x≈31 까지 ·
//     깊이 버퍼 z≈50~90)가 커버의 반투명한 부분·바깥으로 그대로 비쳤다 (v20 의 불투명 덮개를
//     G1 에서 걷어낸 것이 원인). cardHi 유리 알파와는 무관 — cardHi 는 Background z=0 이라
//     바닐라 깊이에 져 원래부터 바닐라 실루엣을 덮지 못한다.
//     수정: Background(drawInvWindow)에서 창을 그리는 동안 Depth Test 를 끄고, cardHi 유리 아래에
//     «불투명 스모크 판»(coverVanillaPreview — 바닐라 캐릭터 자리 x 25..108 · y 4..101 · 가운데 완전 불투명
//     + 가장자리 페더)을 먼저 깔아 바닐라 캐릭터의 색을 덮는다. 그 위에 cardHi 유리·Post 페더가
//     그대로 그려져 G1 «유리 속 유리» 톤은 유지되고, 그리는 캐릭터는 우리 것(Post z=150) 하나뿐이다.
//   · [정렬 UI] 형락님 "기본정렬 등급순 레벨순 저거 지워버리고 내꺼 따로 정렬만들어져있는 이름순하고
//     거기에 추가를해" · "개수랑 종류 빼버리고" —
//     · 소지품 카드 안의 [기본정렬 | 등급순 | 레벨순] 캡슐 세그먼트 줄을 통째로 삭제 (레이아웃 공간도 회수:
//       슬롯 내림 16px(INV_SHIFT) 제거 → 메인 136/154/172 · 핫바 192 · 아래 띠 67 → 53 · 프레임 188×259).
//     · 돈 명판 오른쪽 정사각형 정렬 버튼 4개 = [이름순 name] [등급순 grade] [레벨순 level] [합치기 merge]
//       (개수 count · 종류 type 버튼 제거 · 서버 life:sort_inv 모드·기존 동작은 그대로).
//     · 아이콘 아틀라스 31·32칸을 sort_grade(메달) · sort_level(상승 화살표)로 교체.
//     · 버튼 툴팁은 형락님 레퍼런스 사진처럼 다크 카드 — 노란 제목 + 구분선 + 짧은 설명 2줄 (z=500).
//
// v20.3 (2027-01-02) — G1 «스모크 프로스트 다크 글래스» 적용 (형락님 선택 시안 G1 · 그림만 · 좌표·기능 100% 그대로)
//   · life_glass/ 25장 재제작: 매트한 옵시디언 유리(0.81+) → 진짜 반투명 스모크 유리(알파 0.50~0.62 ·
//     미세 프로스트 그레인 · 상단/좌상단 화이트 1px 림 + 내부 이너 글로우 · 얇은 대각 스펙큘러 2줄 · 상단 광택/하단 반사).
//   · 캐릭터 미리보기 = 유리 속 유리(cardHi 알파 0.30~0.44 · 1px 저대비 헤어라인). 슬롯(갑옷 5·장신구 12·
//     인벤토리 36·제작 5)은 한 단계 더 얇은 유리(알파 0.34~0.38) + 상단 반사선 + 헤어라인.
//   · 활성 「캐릭터」 탭: 민트 외곽선 테두리 대신 좌측 3px 민트 강조 바 + 11% 민트 틴트 유리(cardSel · 외곽선 없음).
//     나머지 탭(tabOff/tabHov)은 무테두리 스모크 유리.
//   · 장신구 12칸 빈 칸 글리프를 샛노란 골드 → 실버/프로스티드 화이트(#D6DEEA · TH.frost)로 통일(갑옷 5칸과 일관).
//   · 바닐라 미리보기 가림은 Post 의 z=120 커버가 맡는다 — 카드 전체가 아니라 바닐라 모델 자리만
//     3겹 페더로 부드럽게 덮어 카드 나머지의 유리 투과를 살린다.
//   · 정렬 3종 세그먼트(기본정렬/등급순/레벨순)·지갑·정렬 4아이콘은 v20.2 그대로 소지품 카드 안(9×3 격자 바로 위) 툴바.
//
// v20.2 (2027-01-02) — 인벤토리 위쪽 정렬 버튼 완전 제거 · 정렬 세그먼트를 소지품 카드 안으로 (형락님 "아니 위에 저런버튼있으면안된다고")
//   · v19.2 칩 3개 → v20.1 캡슐 세그먼트(기본정렬 | 등급순 | 레벨순)가 머리띠와 캐릭터 카드 «사이 위쪽»에 남아 있던 것을
//     통째로 없앴다. 이제 헤더(문장·이름·프로필 > / 생활 Lv·게이지) 바로 아래에 갑옷·캐릭터·장신구 카드가 붙는다.
//   · 위 띠(INV_TOP) 54 → 40 px (v19.2 이전의 자연스러운 머리띠-카드 간격 · 머리띠는 위 띠 가운데 · 카드 위 7px).
//     프레임 높이 273 은 그대로 — 위에서 14px 줄인 만큼 아래 띠(INV_BOT)를 53 → 67 로 늘렸다.
//   · 세그먼트는 «소지품 카드 안 · 돈 명판/정렬 4버튼 행(118..133) 바로 아래 · 메인 격자 바로 위» 한 줄:
//     바닐라 좌표 x 19..157 (138×14 · 가로 가운데) · y 136..149. 메인 9×3·핫바 슬롯을 16px 내려 자리를 만들고
//     (메인 152/170/188 · 핫바 208 · 소지품 카드 133..229), 기능·클릭(life:sort_inv)·툴팁 문구는 100% 그대로.
//     툴팁은 캡슐 바로 아래(첫 슬롯 줄 위)에 뜬다 — 돈 명판·정렬 4버튼을 가리지 않는다.
//   · 작은 화면: 화면 높이가 270px 미만(427×240 등)이면 슬롯을 내리지 않고(예전 136/192) 세그먼트를 숨긴다.
//     480×270 은 프레임이 그대로 들어가도록 shiftInvUpIfNeeded 가 패널을 16px 위로 당긴다(위 띠 34 · 아래 띠 66).
//   · 진행 게이지 좁은 채움(barNarrow) · 지갑 명판 · 정렬 4버튼 · 제작 패널 · 장신구 칸은 그대로.
//
// v20.1 (2027-01-02) — 인벤토리 머리띠 · 장비 정렬 세그먼트 정리 (인게임 제보 "인벤토리열면 UI 이상함")
//   · v19.2 정렬 칩 3개(기본정렬/등급순/레벨순)가 머리띠와 캐릭터 카드 사이에 16px 버튼 3개로 떠 있어
//     헤더를 가르던 문제 → 머리띠 아래 한 줄짜리 «옵시디언 유리 세그먼트» 하나(138×14)로 합쳤다.
//     왼쪽 원색 세로 띠(브론즈/골드/스카이)와 밝은 테두리는 없애고, 1px 구분선 + 글자(inkSoft)만.
//     호버한 칸만 옅은 에메랄드 유리 + 아래 1px 에메랄드 선 + 글자 emeraldHi.
//   · 위 띠(topPad) 67 → 54 px — 머리띠(hy 2 · 28px) 아래 3px 간격으로 세그먼트(36..50)가 바로 붙고
//     카드 위 4px. 프레임 높이 286 → 273 (아래끝은 그대로 geo.top+219 — 제작 패널·돈 명판·슬롯 불변).
//     작은 화면에서 위 띠가 50px 까지 줄면 머리띠를 0~1px 로 올리고 세그먼트를 2px 간격으로 붙인다
//     (480×270 에서도 보인다 — 예전 56px 문턱에서는 숨었다). 50px 미만이면 세그먼트를 숨긴다.
//   · 진행 게이지 — 채움이 캡슐 모서리(2×3px)보다 좁을 때 텍스처를 통째로 줄여 «동그란 점»처럼
//     보이던 것(생활 Lv 25 = 5% 에서 노란 동그라미) → 왼쪽 캡 + 가운데 조각을 잘라 그려
//     «왼쪽부터 차오르는 막대»로 보이게 drawBar 를 고쳤다 (생활 수첩 게이지에도 같이 적용).
//   · 정렬 기능(칸 클릭 → life:sort_inv { mode } · 툴팁 문구 · 기존 정렬 4버튼)은 100% 그대로.
//
// v20 (2027-01-02) — 모노 다크 글래스 리뉴얼 (RS-A · PF-C · AT-B v2 / party_glass · invsee_glass 디자인 언어)
//   · 남은 양피지(life_parchment)를 버리고 assets/kubejs/textures/gui/life_glass/ 로 전면 교체
//     (win9 · panel · card/cardHi/cardSel/cardHov · slot/slotHot · chipDark/chipMint ·
//      barTrack/barGold/barMint/barRed · tabOff/tabHov · nodeOff/nodeOn/nodeDone ·
//      closeC/closeCHov · tipBg · moneyPlate · glow · icons Phosphor 34칸 — 2배 밀도 PNG)
//   · 반투명 옵시디언 유리 rgb(14,18,25) + 1px 흰색 하이라이트 보더 + 상단 광택 / 하단 반사
//     에메랄드 = 선택/활성/완료 · 골드 = 생활·수련·돈 · 레드 = 위험/닫기 호버 · 스카이 = 레벨순
//   · 모든 blit 은 rawBlit 하나를 거친다 — RenderSystem.enableBlend / defaultBlendFunc /
//     setShaderColor(1,1,1,1) → 틴트 → g.blit(11인자) → finally 복원. 텍스처가 없거나 실패하면
//     그 조각만 fill 그리기로 폴백한다 (검정 뭉개짐 방지)
//   · 아이콘은 흰색 Phosphor 글리프를 셰이더 색으로 틴트, 왼쪽 독은 Party 와 같은 다크 글래스 알약
//     (선택 탭 = 에메랄드 유리 카드 + 글로우, 바깥으로 4px 튀어나옴 — 좌표는 v19.2 그대로)
//   · 생활 수첩 = 옵시디언 유리 창 + 에메랄드 선택 카드/글로우 + 골드 등급 노선 · 진행 게이지
//   · 좌표·클릭 판정·패킷·기능(정렬·장신구·제작·위치 공유·생활 10종)은 v19.2 와 100% 같다 (그림만)
//
// v19.2 — 인벤토리 장비 등급·레벨순 원클릭 정렬 바 (2027-01-01 · 17번)
//   · 인벤토리 위 띠(머리띠 아래·소지품 판 위)에 정렬 칩 3개 — [기본정렬] [등급순] [레벨순] 원클릭.
//     클릭하면 life:sort_inv { mode: 'default' | 'grade' | 'level' } 를 보내 메인 가방(9~35)만 정렬한다.
//     (서버: 등급순 = 실제 등급·강화 → 종류 → 레벨, 레벨순 = 필요 레벨 → 등급·강화 → 종류, 기본정렬 = 종류·이름 기본)
//   · 칩은 왼쪽 색 띠(기본=브론즈 · 등급=골드 · 레벨=블루) + 이름, 호버 시 민트 칩 + 양피지 툴팁(기존 정렬 툴팁과 같은 최상단 z=500).
//   · 프레임 위 띠를 49 → 67 px 로 18px 늘려 정렬 바 한 줄을 넣는다 (프레임 아래끝·제작 패널·돈 명판·기존 정렬 아이콘 4버튼은 그대로).
//   · 작은 화면에서 위 띠가 56px 미만으로 줄면 정렬 바는 숨긴다 (기존 UI 와 겹치지 않게).
//
// v19.1 — 승급 심사 제거 · 분야별 획득량 밸런스 (2026-12-29 형락님 "생활 승급심사 지워버려" · "광질·낚시가 안 오른다")
//   · 카드 오른쪽의 '심사' 표시 · 등급 노선의 심사 루비 표식 · 오른쪽 상세의 납품 재료 목록과
//     [승급 심사] 버튼 · 툴팁 · life:promote 패킷 전송을 모두 없앴다.
//   · 오른쪽 상세의 '승급 순서' 칸은 '숙련 진행' 으로 바꿔 현재 숙련치/필요 숙련치 · 게이지 ·
//     다음 단계까지 남은 숙련치를 보여 준다. 숙련치를 다 채우면 막힘 없이 바로 오른다.
//   · NEED 곡선은 그대로, 획득량·탐험 32블록은 Life_Shared/Life_Server 에서 조정 (화면 변경 없음).
//
// v19 — 생활 10종 화면 재설계 (형락님 지시 "3개 더 추가하면서 자리가 없어지니까 UI 좀 너가 수정해보고")
//   · 생활이 10종(채광·벌목·농사·축산·요리·낚시·건축·사냥·탐험·대장장이)이 되면서 왼쪽 면이 좁아진 문제
//     → 카드를 3×2(72×44)에서 **2열×5행 컴팩트 카드(115×40)**로 바꿔 왼쪽 면 전체에 균형 있게 채운다
//     · 카드 안: 아이콘 16 + 이름 + 오른쪽 진행%/MAX · 아래 줄 Lv.N 등급 · 맨 아래 게이지
//     · 선택 카드는 밝은 올리브-골드 테두리 + 왼쪽 강조 막대, 호버 카드는 브론즈 테두리
//     · 카드 배경은 frame.png 의 9조각 N9.card/N9.cardHi 를 늘려 그려 크기가 달라도 모서리가 맑다
//   · 왼쪽 면 아래 10등급 원형 다이얼 → **가로 10등급 노선**으로 바꿔 카드 아래에 깔끔하게 넣는다
//     (노드 10개 · 지금 등급 하이라이트 · 선택 스킬의 등급 진행)
//   · 오른쪽 상세는 위쪽부터 25px 로 당기고, 첫 줄에 선택한 생활 아이콘 + 이름 + Lv.N / 50 등급을 둔다
//   · 벌목·건축·탐험·대장장이의 해금/기본 특전 줄은 Shared.perkBadge 가 그대로 그려 준다
//     (찹트리 Lv.20 · 이동 속도 +X% · 수리비 할인 -X%)
//
// v18.6 — 정렬·장신구 커스텀 툴팁이 3D 캐릭터 모델 뒤로 가려지던 문제 수정 (모양·위치·문구 그대로)
//   · 원인: 정렬 버튼 툴팁(drawSortTooltip)이 z=0 그대로 ScreenEvent$Render$Post 에서 그려져,
//     InventoryScreen 이 그리는 3D 캐릭터 미리보기(깊이 버퍼 z≈100~150 + Depth Test)와 겹치는
//     부분이 깊이 테스트에 져 잘렸다. drawTooltip(z=500)도 Depth Test 를 끄지 않았다.
//   · Life 가 직접 그리는 커스텀 툴팁(정렬·장신구 칸)은 pendingTip 대기열에 요청만 담아 두고,
//     화면이 모두 끝난 ScreenEvent$Render$Post 끝(flushPendingTip)에서 z=500 + Depth Test 끔
//     (finally 에서 복구)으로 한 번에 그린다.
//   · pendingTip 은 매 프레임 처음(Background)과 끝(Post)에서 비우고, 인벤토리 화면이 아니면
//     비우기만 한다 — 화면을 닫거나 다른 화면으로 가도 툴팁이 남지 않는다.
//   · ContainerScreenEvent$Render$Background 는 배경·패널·버튼·슬롯만 그린다 (툴팁 없음).
//   · 갑옷·보조손 빈 칸 아이콘 — 바닐라 empty_armor_slot_* 스프라이트는 투명 16x16 으로 덮어
//     바닐라 기본 아이콘이 커스텀 실루엣과 겹치지 않게 했다. Life 쪽 실루엣은 전용 글리프
//     (armor_helmet·armor_chest·armor_leggings·armor_boots·armor_shield — 연한 웜 올리브 톤)로
//     바꿔 깔끔하게 한 겹만 보이게 했다. 슬롯이 실제로 비어 있을 때(!slot.hasItem())만 그린다.
//
// v18.5 — 슬롯 홈 밝기 & 고퀄리티 컬러 아이콘 리뉴얼 (좌표·배치·기능 그대로, 그림만)
//   · 슬롯 홈(frame.png well · wellHot): 어둡고 칙칙하던 홈을 환하고 깔끔한 웜 베이지-샌드 톤으로
//     (#BDB29B~#C4B9A2 · 위쪽 얇은 그림자 #9C9079 · 아래쪽 은은한 빛 #D9D0BD · 핫바만 한 톤 구분).
//   · icons.png 를 16x16 단색 도트(128x64) → 48x48 컬러 RPG 아이콘 33종(384x240 · 8열x5행)으로
//     전면 교체. TEX_SIZE.icons 와 IC 좌표·txIcon 소스 UV(48)를 새 아틀라스에 맞춘다.
//     화면에 그려지는 크기(16 · 12)와 위치는 그대로 — 텍스처 밀도만 올려 선명하게.
//   · 사이드 9탭 · 머리 문장 · 동전 · 정렬 4버튼 · 제작 화살표까지 전부 컬러 아이콘 텍스처로
//     (은전·정렬·제작 화살표는 코드 픽셀 drawCoinIcon/drawSortIcon/제작 화살표를 텍스처 우선으로
//      바꾸고, 텍스처가 없을 때만 예전 코드 픽셀로 폴백).
//   · 빈 칸 실루엣(갑옷 투구·갑옷·바지·부츠·방패, 장신구 12칸)은 은은한 실버-브론즈 톤으로 절제.
//     캐릭터 탭만 컬러 기사 투구(knight) 글리프로 분리, 갑옷 3칸은 바지(leggings) · 보조손은 방패(shield).
//
// v18.4 — 돈 명판 잘 보이게 + 장신구 칸 '제작법 보기' 툴팁 제거
//   · 돈 명판: 밝은 양피지 위에서 chip 텍스처가 배경에 묻혀 안 보였다. 텍스처 대신
//     진한 양피지 그라데이션 + 진갈색 이중 테두리로 직접 그리고, 금액 글자를 조금 키운다.
//   · 레시피북 버튼 숨기기가 위치(left+104, top+61 ±4) 조건에 걸려 있었다. 작은 화면에서
//     shiftInvUpIfNeeded 가 topPos 를 밀면 버튼 실제 좌표와 어긋나 숨기기가 빗나갔고,
//     장신구(팔찌) 칸 위에 '제작법 보기' 툴팁이 남았다. 위치 조건을 없애고 인벤토리
//     화면의 20x18 위젯(레시피북 버튼)을 전부 숨긴다 (조합대 쪽 RecipeBookHide 와 같은 방식).
//
// v18.3 — 사망/리스폰 후 인벤토리 위로 올라감 수정
//   · 슬롯 이동(applyInvLayout)을 게임 시작 후 딱 한 번만 적용하고 있었다. 사망하면
//     플레이어 엔티티와 함께 인벤토리 메뉴(InventoryMenu)가 새로 만들어져 슬롯 좌표가
//     바닐라 위치로 돌아가는데, 적용 완료 플래그(invLayoutTried)가 남아 다시 옮기지
//     않았다 → 슬롯이 위로 올라가 돈/정렬 행을 덮고 아래가 비었다.
//   · 적용한 메뉴를 기억해 두고, 메뉴가 바뀌었거나(리스폰·차원 이동 등) 슬롯 좌표가
//     되돌아가 있으면 다시 적용한다. 같은 메뉴에서 실패한 경우엔 매 프레임 재시도하지 않는다.
//
// v18.2 — 캐릭터 이중 표시 근본 수정
//   · 바닐라 미리보기는 엔티티 렌더라 깊이 버퍼에 z≈50+모델 깊이로 기록된다. Post 에서
//     z=0 으로 양피지를 덮으면 그 실루엣에서 깊이 테스트에 져서 바닐라 캐릭터가 그대로
//     비쳤다 (v18.1 덮기 실패 원인). 덮개를 pose z=120 으로 올려 바닐라 캐릭터보다
//     앞에 그리고, 다시 그린 캐릭터는 pose z=100 을 더해 덮개 위에 올린다.
//   · 덮개 범위도 카드(x=34..118)만이 아니라 바닐라 미리보기 경계(x=26..75) 왼쪽
//     띠까지 x=25 부터 덮는다 (갑옷 슬롯 x=8..24 는 건드리지 않는다).
//   · 제작 패널은 아래선(219) 맞춤을 유지한 채 높이를 84→78 로 줄이고 재료·결과
//     슬롯을 10px 내려 내용이 위로 몰리지 않게 한다. 슬롯 홈은 밝은 양피지 위에서
//     희미하던 텍스처 대신 명시 색+테두리로 그린다.
//
// v18.1 — 오래된 양피지 외곽 + 밝은 양피지 내부 (우편/거래소 스타일) (레이아웃·기능은 v17.13 그대로, 그림만 전면 교체)
//   · 텍스처를 assets/kubejs/textures/gui/life_parchment/ 로 새로 만든다
//     (frame·widgets·icons·book — 4배 슈퍼샘플로 그려 1:1 픽셀로 굽는다)
//   · 인벤토리 창을 ScreenEvent$Render$Post 가 아니라 ContainerScreenEvent$Render$Background 에서
//     그린다. 이 이벤트는 바닐라 판(renderBg) 뒤·슬롯 아이템 앞에서 불리므로, 슬롯 홈과 카드가
//     아이템 '아래'에 깔린다. (Post 에서 채우면 아이템과 아이템 툴팁을 덮는다 — v17 의 숙제)
//   · 슬롯 홈은 SLOT_MOVES 가 아니라 메뉴의 실제 슬롯 x/y 를 읽어 그린다 — 이동이 실패해도
//     홈과 아이템이 어긋나지 않는다. (v17 은 옛 텍스처의 홈이 남아 격자가 두 번 보였다)
//   · 바닐라 inventory.png 는 완전 투명으로 바꾼다 (우리가 창을 직접 그린다)
//   · 양피지 위에서 읽히도록 글자를 딥 슬레이트, 포인트를 골드/에메랄드로 바꾼다
//   · 바닐라가 그리는 '제작' 이름표는 titleLabelX 를 화면 밖으로 밀어 숨긴다 (직접 '제작' 을 쓴다)
//   · 왼쪽 9탭 독은 양피지 카드 탭, 선택 탭은 골드 카드로 바깥으로 4px 튀어나온다
//   · 생활 수첩도 같은 톤 (양피지 창 + 안쪽 카드 + 골드 다이얼)
//
// v17.13 — 정렬 버튼을 돈 명판 오른쪽(같은 행)으로 이동
//   · 인벤토리 위 행: 돈 명판 왼쪽(x 8..96), 정렬 버튼 4개 오른쪽(x 100..170), 같은 y 118.
//   · 캐릭터 상자 아래 띠는 비우고, 캐릭터 미리보기는 원래 크기(y 8..104, 크기 34)로 복원한다.
//
// v17.11 — 제작 패널 아래선 맞춤
//   · 제작 패널 y 115 → 135 로 내려 아래선(y 135+84=219)을 인벤토리 프레임
//     아래선(위 -49 + 높이 268 = 219)과 정확히 맞춘다. 재료·결과 슬롯과 홈도 함께 20px 내린다.
//
// v17.10 — 참고 사진처럼 좌우 열 배치
//   · 캐릭터 가운데, 갑옷+보조손 왼쪽 세로 열, 장신구 12칸 오른쪽 2열x6줄.
//   · 캐릭터 미리보기는 가운데 상자에 다시 그린다 (실패하면 바닐라 미리보기 유지).
//   · 돈/정렬 행 y 118, 메인 y 136, 핫바 y 192 로 내린다.
//
// v17.9 — 장신구 가로 3칸 x 세로 4줄
//   · 장신구 12칸을 4열x3줄 → 3열x4줄로 바꾼다 (캐릭터 오른쪽 위치·패널 크기 그대로).
//     셀 20 유지, 가로 간격 24·세로 간격 21 로 가운데 정렬.
//
// v17.8 — 캐릭터 영역 세로 확장 + 갑옷 아래 보조손 칸
//   · 갑옷 4칸 간격을 18 → 20 으로 벌리고 그 아래(y 88)에 보조손(방패) 칸을 둔다.
//     하단 띠에 있던 보조손은 여기로 이동 (하단 띠는 빈 여백).
//   · 캐릭터 영역 테두리를 y 5..107 로 늘리고, 미리보기 아래 띠에 '보조손' 표식을 단다.
//   · 장신구는 4열x3줄 유지하되 패널 높이를 78 → 100 으로 늘려 캐릭터 영역과 맞춘다.
//   · 돈/정렬 행 y 88 → 112, 메인 y 106 → 130, 핫바 y 164 → 186 으로 내린다.
//
// v17.7 — 프레임 세로 확장 (사이드 바와 높이 맞춤)
//   · 프레임 246 → 268 로 위(+11)·아래(+11) 늘려 큰 사이드 탭 줄(268)과 높이를 정확히 맞춘다.
//     사이드 바가 위아래로 튀어나오지 않는다.
//   · 늘어난 만큼 내부 재배치 — 돈/정렬 행·메인·핫바·보조손 슬롯을 6px, 제작 패널을 11px 내려
//     빈 공간이 한쪽에 몰리지 않게 한다. 머리띠 내용은 topPad 가운데 정렬이라 자동 중앙.
//
// v17.6 — 참고 이미지 스타일 (큰 사이드 탭 · 돈/정렬 행 · 제작 패널 아래쪽)
//   · 왼쪽 사이드: 아이콘 위·글자 아래 큰 탭 (48x28, 선택 탭은 바깥으로 살짝 튀어나온다)
//   · 인벤토리 위 행: 왼쪽 돈, 오른쪽 정렬 버튼 4개 (이름/개수/종류/합치기 → life:sort_inv)
//     행 공간은 메인·핫바 슬롯을 22px 내려 만든다 (프레임 높이 268, v17.7)
//   · 제작 패널: 오른쪽 바깥 아래쪽, 2x2 → 화살표 → 결과 가로 배치
//
// v17.5 — 조합대 오른쪽 바깥 패널
//   · 장신구 12칸은 캐릭터 오른쪽(옛 제작칸 자리) 4열x3줄 유지.
//   · 조합대(2x2+결과)는 하단이 아니라 인벤토리 프레임 오른쪽 바깥 세로 패널로 이동.
//     (Slot x/y 직접 대입으로 실제 슬롯 좌표를 옮긴다 — 클릭·툴팁·드래그가 그대로 동작.
//      실패하면 옛 배치(오른쪽 바깥 장신구 2x6 패널 + 바닐라 제작칸)로 폴백)
//   · 보조손은 하단 띠 왼쪽, 금액 명판은 그 오른쪽을 넓게 채운다.
//     프레임 아래 띠 26 (전체 높이 230)
//
// v17.3 — 사이드 독 탭 순서 변경 (자주 쓰는 순)
//   · 캐릭터 · 상점 · 거래소 · 우편함 · 생활 · 지도 · 파티 · 출석 · 랭킹
//
// v17.2 — 사이드 독 9탭 축소 + 우편함 탭
//   · 탭 56x29 → 56x22 (간격 2 유지) — 9탭 전체 높이 214 로 인벤토리 프레임(218) 안에 들어간다.
//     예전 8탭 246 은 프레임보다 길어 위아래로 튀어나왔다.
//   · 우편함 탭 추가 — 클릭 시 /우편함 명령으로 기존 우편 화면을 연다.
//     아이콘은 icons.png 빈 칸(0,48)에 봉투를 새로 그렸다.
//
// v17.1 — 제련 제거로 6종(3×2) 카드 복원
//   · Life_Shared_v3 의 SKILLS 가 6종이 되면서 카드를 3×2 대칭 그리드로 되돌렸다
//     (v17 의 4×2 · 폭 61 은 7종용이었다). 카드 72×44 · 아이콘 + 이름 / 퍼센트 / 단계 + 등급 / 게이지
//   · 단계 합 · 최고 단계는 S.SKILLS.length 로 계산하므로 6종·300 이 자동 반영된다
//
// v17 — 생활 7종(사냥 추가) 카드 배치
//   · 카드 6장(3×2) → 7장(4×2 · 마지막 줄 3장은 가운데 정렬). 카드 72×44 → 61×44
//     · 카드 안: 아이콘 + 이름 / 단계 숫자 + 퍼센트 / 게이지 — 좁아져 'Lv.' 접두를 떼고 숫자만 적는다
//       (단계는 고리·오른쪽 상세에 'Lv.N / 50' 으로 그대로 보인다)
//     · 카드 줄 오른끝 274 < 상세 시작 276 — 겹치지 않는다. 카드 아래끝 py+118 < 고리 위끝 py+147
//   · '해금 특전' 줄이 요리·사냥에도 생긴다 (수치형: 'Lv.10+ 포만감 +2' · 'Lv.10+ 최대 체력 +8')
//   · 단계 합 / 최고 단계는 S.SKILLS.length 로 계산하므로 7종·350 이 자동 반영된다
//
// v16 — 사이드 독 8탭 (1열 · 가로 한 줄)
//   · 8탭을 세로 한 줄로 — 캐릭터 · 생활 · 상점 · 지도 · 파티 · 출석 · 랭킹 · 거래소
//       출석 → /출석 · 랭킹 → /랭킹 · 거래소 → /경매 (상점 탭과 같은 runCommand 경로)
//   · 탭 한 칸 56 x 29 (간격 2) — 아이콘 16 을 왼쪽에, 이름을 오른쪽에 가로로 놓는다.
//     독 전체 폭 56 (기존 5탭과 같다) · 높이 8*29 + 7*2 = 246.
//     예전 2열(폭 116)처럼 왼쪽으로 튀어나오지 않는다.
//     탭 판은 widgets.png 의 tab2_off / tab2_on (아이콘 홈이 없는 납작한 판).
//   · 아이콘은 life_glass/icons.png 아틀라스의 빈 칸 3개를 쓴다 (달력+도장 · 왕관 · 저울).
//   · 화면이 세로로 짧으면(270 아래) 간격·높이를 줄여 8탭이 화면 안에 들어오게 한다.
//   · 생활 수첩 왼쪽 독도 같은 1열 — 수첩+독 전체 폭이 줄어든 만큼 lifeLayout 이 자동 확대.
//
// v15 — 오래된 양피지 RPG 리스타일 (밝은 크림 종이 + 탄색 슬롯 + 갈색 테두리)
//   · 텍스처를 assets/kubejs/textures/gui/life_glass/ 로 교체 (아틀라스 좌표는 v12 와 동일).
//     거의 불투명한 크림 패널에 은은한 얼룩·섬유 노이즈와 가장자리 비네트를 넣었다.
//     9조각 노이즈는 타일 주기로 반복돼 이음새가 드러나지 않는다.
//   · TH 팔레트를 양피지 의미로 재매핑 — 글자(ink 계열)는 진한 갈색, 배경(paper/wood 계열)은
//     크림/베이지, 강조(brass 계열)는 절제된 골드/갈색으로.
//   · JEI 켜고 끄기는 별도 스크립트 JeiToggle_Client_v1.js 가 맡는다
//     (월드 입장 시 기본 숨김 + [검색] 버튼). 이 파일에는 JEI 단추가 없다.
//   · 가운데 바닐라 인벤토리 패널도 양피지로 교체 — 텍스처 오버라이드
//     assets/minecraft/textures/gui/container/inventory.png (슬롯 좌표는 바닐라와 동일).
//     밝은 패널이라 바닐라 라벨('제작'/'인벤토리')은 그대로 읽힌다.
//   · 레이아웃 확대 — 탭 56x46(간격 2), 프레임 좌우 +18·위 +36·아래 +16,
//     장신구 패널 64x140(셀 22), 금액은 제작칸 아래 75x20 명판 + 코드 픽셀 동전(그림자 없음).
//     아틀라스에서 탭/장신구 스프라이트 위치가 바뀌었다 (W.tab_*, REG.jewel).
//   · 그 외 동작은 v14 와 같다.
//   · 해금 특전 줄은 Shared 의 perkBadge 를 쓴다 — 농사는 'Lv.10 우클릭 수확·재식재',
//     채광은 지금 수치까지 'Lv.10+ 채굴 속도 +10%' 처럼. 칸을 넘지 않게 fitText 로 자른다.
//
// v14 — 장기 성장 구조(10 → 50단계) 화면
//   · 단계 합 X / 300 · Lv.N / 50 표시, 5단계짜리 10등급 링
//   · 지금 적용 중인 소소한 생활 패시브(광석 +1 6% 등)와 다음 단계를 한 줄로 안내
//   · v13 의 스팀펑크 픽셀 UI·장신구·JEI·탭 호버·돈 표시는 그대로
//
// v13 — 인게임 사진에서 나온 5가지 손질
//   · 크리에이티브 인벤토리(CreativeModeInventoryScreen)에는 아무것도 그리지 않는다 (겹침 제거)
//   · '제작' 글씨 두 번 그려 뭉개지던 것 — 바닐라가 그리는 이름표만 남기고 우리 것은 뺐다
//   · 장신구 칸: 누르면 실제로 Curios 슬롯에 끼우고 뺀다 (life:curio_click → 서버가 처리)
//       손에 아이템을 들고 누르면 그 칸에 장착, 빈 손으로 누르면 회수. 낄 수 없는 칸이면 안내.
//       커서에 장신구를 들면 낄 수 있는 칸이 은은하게 빛난다.
//   · 보유 금액: 서버가 -1(모름)을 보내도 마지막으로 확인된 금액은 그대로 둔다 (깜빡임 방지)
//   · 오른쪽 JEI 재료 목록 접기/펴기는 별도 스크립트 JeiToggle_Client_v1.js 담당
//   · 사이드 탭: 호버 텍스처가 256px 밖으로 잘려 세로 줄무늬가 보이던 것 수정 + 호버 확대 효과
//
// v12 — 선명한 픽셀 베벨 스팀펑크 (참고 사진의 1px 베벨 · 정돈된 배치 · 16x16 픽셀 아이콘)
//   · 텍스처는 assets/kubejs/textures/gui/life_v12/ (frame.png · widgets.png · icons.png · book.png).
//     모든 조각을 1:1 픽셀로 찍고, 9조각은 늘리지 않고 1:1 타일로 이어 붙인다 — 뭉개짐이 없다.
//     텍스처가 없거나 blit 이 실패하면 그 부분만 fill 그리기로 폴백한다.
//   · 인벤토리: 바닐라 176x166 슬롯은 1px 도 가리지 않고 바깥 4면만 감싼다 (좌우 +14 · 위 +32 · 아래 +14).
//     머리띠 — ① 문장 아이콘 · 이름 · 프로필 > ② 생활 Lv N · 진행 게이지.
//     보유 금액(동전 + N원)은 제작칸 아래 빈 공간에 작은 명판으로 붙인다.
//   · 장신구 칸: 인벤토리 오른쪽에 장신구 전용 패널. Curios API 로 장착된 장신구 슬롯/아이템을
//     읽어 표시하고, 누르면 Curios 장신구 화면을 연다. 모드가 없어도 빈 칸이 예쁘게 그려진다.
//   · 생활 수첩: 가죽 표지 + 황동 모서리 + 펼친 양피지. 위 6장 카드 · 왼쪽 10단계 링과 다이얼 ·
//     오른쪽 팔 때 받는 값 / 지금 할 일 / 숙련 진행 / 단계 보상.
//     보유 금액(동전 + N원)은 책 바깥 오른쪽 아래에 붙인다.
//   · 배경: 창 바깥에 불투명 판을 깔지 않는다. 바닐라 인벤토리처럼 게임 화면이 비쳐 보인다.
//
// 유지되는 동작 (v1~v10 과 같다)
//   인벤토리 왼쪽 세로 탭 9개(1열) — 캐릭터 · 상점 · 거래소 · 우편함 · 생활 · 지도 · 파티 · 출석 · 랭킹
//   캐릭터: 인벤토리 화면 그대로 / 생활: life:request_open / 상점: shop:refresh
//   출석: /출석 / 랭킹: /랭킹 / 거래소: /경매
//   지도: Xaero 월드맵 → FTB Chunks → 키바인딩 / 파티: 커스텀 파티 화면(/파티)
//   위치 공유 HUD — /위치 켜기 로 켜면 파티가 아니어도 공유 중인 사람의 거리·방향이 보인다
(() => {
  var S = global.LifeShared
  if (!S) {
    console.error('[Life] kubejs/startup_scripts/Life_Shared_v4.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McInventoryScreen = null
  try { McInventoryScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen') } catch (e0) {
    McInventoryScreen = null
  }
  // Curios 는 없을 수 있다 — 항상 try/catch
  var CuriosScreenCls = null
  try { CuriosScreenCls = Java.loadClass('top.theillusivec4.curios.client.gui.CuriosScreen') } catch (eCur) {
    CuriosScreenCls = null
  }
  // 플레이어 인벤토리 옆에 Curios 가 붙이는 작은 단추 — 우리 패널이 그 역할을 하므로 숨긴다
  var CuriosButtonCls = null
  try { CuriosButtonCls = Java.loadClass('top.theillusivec4.curios.client.gui.CuriosButton') } catch (eCB) {
    CuriosButtonCls = null
  }
  // 크리에이티브 인벤토리는 우리 창을 그리지 않는다 (블록 목록 위에 겹쳐 보였다)
  var McCreativeScreen = null
  try { McCreativeScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.CreativeModeInventoryScreen') } catch (eCr) {
    McCreativeScreen = null
  }
  // 최상단 툴팁 — 그리는 동안 Depth Test 를 끄고, 끝나면 finally 에서 복구한다
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) {
    RenderSysCls = null
  }

  var mc = McMinecraft.getInstance()
  var logTag = '[Life] '

  var __safeLogged = {}
  function safe(label, fn) {
    try { return fn() } catch (e) { if (!__safeLogged[label]) { __safeLogged[label] = true; console.error(logTag + label + ': ' + e) } }
    return undefined
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  function clampNum(v, lo, hi) {
    var n = Number(v)
    if (isNaN(n)) n = lo
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  // NBT StringTag 는 앞뒤에 " 가 붙어 올 수 있다
  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e) {}
    var s = String(data[key] || '')
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') {
      s = s.substring(1, s.length - 1)
    }
    return s
  }

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try {
      if (typeof data.contains === 'function' && data.contains(key)) return Number(data.getDouble(key))
    } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  // ══════════════════════════════════════════════
  // 팔레트 — «모노 다크 글래스» (RS-A · PF-C · AT-B v2 · party_glass · invsee_glass 와 같은 값)
  //   반투명 옵시디언 유리 rgb(14,18,25) 위에 읽히는 밝은 글자 + 에메랄드/골드/레드 포인트
  //   이름은 v14 그대로 두고 의미만 바꾼다 (fill 폴백 색으로도 쓴다).
  // ══════════════════════════════════════════════
  var TH = {
    // 창 바탕 (옵시디언 유리)
    woodDk: (0xFF080A0E | 0),
    wood: (0xFF0E1118 | 0),
    woodHi: (0xFF161B24 | 0),
    // 골드 포인트 (생활·수련)
    brass: (0xFFF0C878 | 0),
    brassHi: (0xFFFFE4A5 | 0),
    brassMd: (0xFFD9B25F | 0),
    brassDk: (0xFF8A7438 | 0),
    brassDeep: (0xFF3A3220 | 0),
    copper: (0xFFB98A54 | 0),
    copperHi: (0xFFE3C48E | 0),
    // 카드 · 홈 (옵시디언 유리)
    paper: (0xCC0E1118 | 0),
    paperHi: (0xE6161B25 | 0),
    paper2: (0xCC12151C | 0),
    paperDk: (0xE60A0C11 | 0),
    paperEdge: (0x40FFFFFF | 0),
    slot: (0xCC0A0B0F | 0),
    slotS: (0x66FFFFFF | 0),
    // 글자 — 어두운 유리 위 밝은 글자 (#F2F5FA / #AEB8C6 / #7C8796 / 골드 #F0C878)
    ink: (0xFFF2F5FA | 0),
    inkSoft: (0xFFAEB8C6 | 0),
    inkFaint: (0xFF7C8796 | 0),
    inkGold: (0xFFF0C878 | 0),
    cream: (0xFFF2F5FA | 0),
    creamDim: (0xFFAEB8C6 | 0),
    gold: (0xFFF0C878 | 0),
    // G1 실버/프로스티드 화이트 — 장신구 12칸·갑옷 5칸 빈 칸 글리프 (샛노란 골드 대체)
    frost: (0xFFD6DEEA | 0),
    // 상태
    emerald: (0xFF34D399 | 0),
    emeraldHi: (0xFF6EE7B7 | 0),
    emeraldDk: (0xFF34D399 | 0),
    ruby: (0xFFFF7A70 | 0),
    rubyHi: (0xFFFFB0A8 | 0),
    // 반투명
    shade: (0x66040608 | 0),
    shade2: (0x33040608 | 0),
    glow: (0x4034D399 | 0),
    hi: (0x14FFFFFF | 0),
  }
  TH.text = TH.ink
  TH.dim = TH.inkSoft
  TH.faint = TH.inkFaint
  TH.faint = TH.inkFaint


  // ══════════════════════════════════════════════════════════════
  // 텍스처 — assets/kubejs/textures/gui/life_glass/ (v20 모노 다크 글래스 · 논리 px ×2 PNG)
  //   · TEXDEF = { path, size:[w,h], corner } — 9-slice 한 변 = 4×corner px (= 2×corner 논리)
  //   · 모든 blit 은 rawBlit 하나를 거친다 — RenderSystem.enableBlend / defaultBlendFunc /
  //     setShaderColor(1,1,1,1) → 틴트 → g.blit(11인자) → finally 복원 (RS-A · PF-C 와 같은 규칙)
  //   · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백 (검정 뭉개짐 방지)
  // ══════════════════════════════════════════════════════════════
  var LG = 'textures/gui/life_glass/'
  var TEXDEF = {
    win9:       { path: LG + 'win9.png', size: [112, 112], corner: 28 },
    panel:      { path: LG + 'panel.png', size: [80, 80], corner: 20 },
    card:       { path: LG + 'card.png', size: [40, 40], corner: 10 },
    cardHi:     { path: LG + 'cardhi.png', size: [40, 40], corner: 10 },
    cardSel:    { path: LG + 'cardsel.png', size: [28, 28], corner: 7 },
    cardHov:    { path: LG + 'cardhov.png', size: [28, 28], corner: 7 },
    slot:       { path: LG + 'slot.png', size: [20, 20], corner: 5 },
    slotHot:    { path: LG + 'slothot.png', size: [20, 20], corner: 5 },
    chipDark:   { path: LG + 'chipdark.png', size: [20, 20], corner: 5 },
    chipMint:   { path: LG + 'chipmint.png', size: [20, 20], corner: 5 },
    barTrack:   { path: LG + 'bartrack.png', size: [12, 12], corner: 3 },
    barGold:    { path: LG + 'bargold.png', size: [12, 12], corner: 3 },
    barMint:    { path: LG + 'barmint.png', size: [12, 12], corner: 3 },
    barRed:     { path: LG + 'barred.png', size: [12, 12], corner: 3 },
    tabOff:     { path: LG + 'taboff.png', size: [28, 28], corner: 7 },
    tabHov:     { path: LG + 'tabhov.png', size: [28, 28], corner: 7 },
    nodeOff:    { path: LG + 'nodeoff.png', size: [36, 36], corner: 0 },
    nodeOn:     { path: LG + 'nodeon.png', size: [36, 36], corner: 0 },
    nodeDone:   { path: LG + 'nodedone.png', size: [36, 36], corner: 0 },
    closeC:     { path: LG + 'closec.png', size: [16, 16], corner: 4 },
    closeCHov:  { path: LG + 'closechov.png', size: [16, 16], corner: 4 },
    tipBg:      { path: LG + 'tipbg.png', size: [32, 32], corner: 8 },
    moneyPlate: { path: LG + 'moneyplate.png', size: [20, 20], corner: 5 },
    glow:       { path: LG + 'glow.png', size: [128, 128], corner: 0 },
    icons:      { path: LG + 'icons.png', size: [2176, 64], corner: 0 }
  }
  // icons.png 칸 순서 — life_glass_art/build_textures.py 의 ICONS 와 같아야 한다 (34칸 × 64px · 흰색 → 셰이더 색 틴트)
  var ICON_IDX = {
    user: 0, chart: 1, sparkle: 2, plant: 3, storefront: 4, fish: 5,
    users: 6, book: 7, grid: 8,
    crest: 9, coin: 10, map: 11, gear: 12, arrow: 13, close: 14,
    armor_helmet: 15, armor_chest: 16, armor_leggings: 17, armor_boots: 18, armor_shield: 19,
    necklace: 20, ring: 21, belt: 22, charm: 23, back: 24, head: 25,
    hands: 26, feet: 27, trinket: 28, coinbag: 29,
    sort_name: 30, sort_grade: 31, sort_level: 32, sort_merge: 33
  }
  var ICON_CELL = 64
  var ICON_N = 34
  // 왼쪽 독 글리프 — MenuCore 탭 id → icons.png 이름 (Party_Client_v2 · PF-C · RS-A 와 같은 배정)
  var DOCK_ICON = {
    character: 'user', stats: 'chart', skill: 'sparkle', life: 'plant',
    shop: 'storefront', adventureshop: 'storefront', fishing: 'fish',
    party: 'users', codex: 'book', menu: 'grid'
  }

  var TX = { tried: false, map: {}, n: 0, fail: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.fromNamespaceAndPath === 'function') return RL.fromNamespaceAndPath('kubejs', path) } catch (e0) {}
      try { return RL.parse('kubejs:' + path) } catch (e1) {}
      return null
    } catch (e2) { return null }
  }

  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) { TX.tried = false; return }
      for (var k in TEXDEF) {
        if (!Object.prototype.hasOwnProperty.call(TEXDEF, k)) continue
        try {
          var p = String(TEXDEF[k].path)
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) TX.map[k] = rl
        } catch (e1) {}
      }
    } catch (e2) {}
  }

  // ── 블렌드 가드 — 모든 blit 은 rawBlit 하나로 ─────────────────
  var blendLogged = {}
  function logOnce(what, err) {
    var k = what + ':' + String(err)
    if (blendLogged[k]) return
    blendLogged[k] = true
    try { console.error(logTag + what + ': ' + err) } catch (e0) {}
  }
  function blendBegin() {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (eC) { prev = null }
    try { RenderSysCls.enableBlend() } catch (eB) { logOnce('blend', eB) }
    try { RenderSysCls.defaultBlendFunc() } catch (eF) {}
    try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (eS) {}
    return prev
  }
  function blendEnd(prev) {
    if (!RenderSysCls) return
    try {
      if (prev && prev.length >= 4) RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3])
      else RenderSysCls.setShaderColor(1, 1, 1, 1)
    } catch (e0) {}
    try { RenderSysCls.enableBlend() } catch (e1) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e2) {}
  }

  // 11인자 blit + 틴트(셰이더 색 배율) — 전후 블렌드·셰이더 색을 강제하고 finally 로 되돌린다
  function rawBlit(g, rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx, tr, tg, tb, ta) {
    if (!rl) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || !(uw > 0) || !(vh > 0)) return true
    var prev = blendBegin()
    try {
      if (RenderSysCls && (tr !== 1 || tg !== 1 || tb !== 1 || ta !== 1)) {
        RenderSysCls.setShaderColor(tr, tg, tb, ta)
      }
      g.blit(rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx)
      TX.n++
      return true
    } catch (e) {
      TX.fail++
      logOnce('blit', e)
      return false
    } finally {
      blendEnd(prev)
    }
  }

  // 파일 전체 blit (틴트 = 0..1 배율) — key 의 실제 PNG 크기를 그대로 쓴다
  function txFull(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    return rawBlit(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1],
      tr === undefined ? 1 : tr, tg === undefined ? 1 : tg, tb === undefined ? 1 : tb, ta === undefined ? 1 : ta)
  }

  // 9조각 — 모서리 C 논리 px 고정 · 가운데는 텍스처 중심 2px 를 늘린다
  function txNine(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def || !def.corner) return false
    var r2 = tr === undefined ? 1 : tr
    var g2 = tg === undefined ? 1 : tg
    var b2 = tb === undefined ? 1 : tb
    var a2 = ta === undefined ? 1 : ta
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var twx = def.size[0]
    var thx = def.size[1]
    var C = def.corner
    var cs = Math.round(twx / 2)
    var mx0 = Math.round(twx / 2) - 1
    var my0 = Math.round(thx / 2) - 1
    if (w <= C * 2 && h <= C * 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, r2, g2, b2, a2)
    }
    if (h <= C * 2) {
      var midW1 = w - C * 2
      if (!rawBlit(g, rl, x, y, C, h, 0, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x + w - C, y, C, h, twx - cs, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (midW1 > 0) {
        if (!rawBlit(g, rl, x + C, y, midW1, h, mx0, 0, 2, thx, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    if (w <= C * 2) {
      var midH1 = h - C * 2
      if (!rawBlit(g, rl, x, y, w, C, 0, 0, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x, y + h - C, w, C, 0, thx - cs, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (midH1 > 0) {
        if (!rawBlit(g, rl, x, y + C, w, midH1, 0, my0, twx, 2, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    var midW = w - C * 2
    var midH = h - C * 2
    if (!rawBlit(g, rl, x, y, C, C, 0, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y, C, C, twx - cs, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + h - C, C, C, 0, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y + h - C, C, C, twx - cs, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + C, y, midW, C, mx0, 0, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + C, y + h - C, midW, C, mx0, thx - cs, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + C, C, midH, 0, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y + C, C, midH, twx - cs, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    return rawBlit(g, rl, x + C, y + C, midW, midH, mx0, my0, 2, 2, twx, thx, r2, g2, b2, a2)
  }

  // 0xAARRGGBB 색 → 셰이더 색 배율 성분
  function alphaCol(col) {
    var c = (col | 0)
    return { r: ((c >> 16) & 0xFF), g: ((c >> 8) & 0xFF), b: (c & 0xFF), a: (((c >>> 24) & 0xFF) / 255) }
  }

  // 색 틴트 9조각 — col 은 0xAARRGGBB, am 은 추가 알파 배율
  function txNineTint(g, key, x, y, w, h, col, am) {
    var p = alphaCol(col)
    return txNine(g, key, x, y, w, h, p.r / 255, p.g / 255, p.b / 255, p.a * (am === undefined ? 1 : am))
  }

  // 고정 스프라이트(등급 노드) — 파일 전체를 목적 크기로 (col 틴트 선택)
  function txSprite(g, key, x, y, w, h, col, am) {
    if (col === undefined || col === null) return txFull(g, key, x, y, w, h)
    var p = alphaCol(col)
    return txFull(g, key, x, y, w, h, p.r / 255, p.g / 255, p.b / 255, p.a * (am === undefined ? 1 : am))
  }

  // 아이콘 아틀라스 — 가운데(cx,cy) 기준 size 정사각형 · col 은 0xAARRGGBB (기본 흰색)
  function txIcon(g, name, cx, cy, size, col, am) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    if (!rl) return false
    var p = alphaCol(col === undefined || col === null ? (0xFFF2F5FA | 0) : col)
    var a = p.a * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ICON_CELL, 0,
      ICON_CELL, ICON_CELL, ICON_CELL * ICON_N, ICON_CELL, p.r / 255, p.g / 255, p.b / 255, a)
  }

  // 방사형 글로우 — 가운데(cx,cy) 기준 size 정사각형
  function txGlow(g, cx, cy, size, r, gg, b, am) {
    return txFull(g, 'glow', cx - size / 2, cy - size / 2, size, size, r / 255, gg / 255, b / 255, am === undefined ? 1 : am)
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 기본 — g.fill 은 끝점 좌표라 w/h 를 넘기면 뒤집힌다. 항상 fillRect 로.  // ══════════════════════════════════════════════
  // 그리기 기본 — g.fill 은 끝점 좌표라 w/h 를 넘기면 뒤집힌다. 항상 fillRect 로.
  // ══════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), topCol | 0, botCol | 0)
        return
      } catch (e) {
        GRAD_OK = false
        console.error(logTag + 'fillGradient 를 쓸 수 없어 단색으로 그립니다: ' + e)
      }
    }
    fillRect(g, x, y, w, h, topCol)
  }

  function boxBorder(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

  function fillCircle(g, cx, cy, r, col, step) {
    var st = step || 1
    if (r <= 0) return
    for (var dy = -r; dy <= r; dy += st) {
      var dx = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)))
      fillRect(g, cx - dx, cy + dy, dx * 2 + 1, st, col)
    }
  }

  function drawLine(g, x1, y1, x2, y2, col, thick) {
    var t = thick || 2
    var dx = x2 - x1
    var dy = y2 - y1
    var steps = Math.max(Math.abs(dx), Math.abs(dy))
    if (steps < 1) {
      fillRect(g, x1, y1, t, t, col)
      return
    }
    for (var s = 0; s <= steps; s += 2) {
      var x = Math.round(x1 + dx * s / steps)
      var y = Math.round(y1 + dy * s / steps)
      fillRect(g, x, y, t, t, col)
    }
  }

  // ══════════════════════════════════════════════
  // 글자 — Rhino 에서 6인자 drawString 은 int/float 오버로드가 겹쳐 터진다. 시그니처를 명시한다.
  // ══════════════════════════════════════════════
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var c = (color | 0)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, x0, y0, c, sh)
        return
      }
    } catch (e1) {}
    try {
      g.drawString(font, s, x0, y0, c, sh)
      return
    } catch (e2) {}
    try { g.drawString(font, s, x0, y0, c) } catch (e3) {}
  }

  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, cx - font.width(s) / 2, y, color, shadow)
  }

  function drawRightStr(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, right - font.width(s), y, color, shadow)
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    if (font.width(s) <= maxW) return s
    var out = ''
    for (var i = 0; i < s.length; i++) {
      if (font.width(out + s.charAt(i) + '..') > maxW) break
      out += s.charAt(i)
    }
    return out.length > 0 ? (out + '..') : ''
  }

  function wrapText(font, text, maxW) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    var words = s.split(' ')
    var line = ''
    for (var i = 0; i < words.length; i++) {
      var w = words[i]
      var test = line ? (line + ' ' + w) : w
      if (font.width(test) <= maxW) {
        line = test
        continue
      }
      if (line) out.push(line)
      while (font.width(w) > maxW) {
        var cut = 1
        while (cut < w.length && font.width(w.substring(0, cut + 1)) <= maxW) cut++
        out.push(w.substring(0, cut))
        w = w.substring(cut)
      }
      line = w
    }
    if (line) out.push(line)
    return out
  }

  // ══════════════════════════════════════════════
  // 아이템
  // ══════════════════════════════════════════════
  var stackCache = {}
  function safeItem(itemId) {
    var key = String(itemId === undefined || itemId === null ? '' : itemId)
    if (!key) return null
    if (stackCache[key] !== undefined) return stackCache[key]
    var st = null
    // ⚠ Item.of 직접 호출 금지 — 없는 ID 는 잡히지 않는 예외를 던진다.
    //   존재 검사를 거치는 표시용 메이커만 쓴다(실패 null 도 캐시에 남아 재시도 없음).
    var TA = null
    try { TA = global.TradeAuction } catch (eTA) { TA = null }
    try { st = (TA && TA.makeDisplayStack) ? TA.makeDisplayStack(key, 1, '', null) : null } catch (e) { st = null }
    if (st && typeof st.isEmpty === 'function' && st.isEmpty()) st = null
    stackCache[key] = st
    return st
  }

  function drawItemAt(g, itemId, x, y) {
    var st = safeItem(itemId)
    if (!st) return false
    try { g.renderItem(st, Math.round(x), Math.round(y)); return true } catch (e) {}
    return false
  }

  function drawStackAt(g, stack, x, y) {
    if (!stack) return false
    try {
      if (typeof stack.isEmpty === 'function' && stack.isEmpty()) return false
    } catch (e0) {}
    try { g.renderItem(stack, Math.round(x), Math.round(y)); return true } catch (e) {}
    return false
  }

  function drawItemScaled(g, itemId, cx, cy, scale) {
    var st = safeItem(itemId)
    if (!st) return
    var half = 8 * scale
    try {
      g.pose().pushPose()
      g.pose().translate(cx - half, cy - half, 0)
      g.pose().scale(scale, scale, 1)
      g.renderItem(st, 0, 0)
      g.pose().popPose()
    } catch (e) {}
  }

  function drawTextScaled(g, font, text, x, y, scale, color) {
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(scale, scale, 1)
      drawStr(g, font, text, 0, 0, color, false)
      g.pose().popPose()
    } catch (e) {}
  }

  // ══════════════════════════════════════════════
  // 공용 부품 — 모노 다크 글래스 (텍스처 우선 · 실패하면 fill 폴백)
  // ══════════════════════════════════════════════

  // 게이지 — 어두운 유리 트랙 + 골드(수련)/에메랄드(완료)/레드 채움 (9조각)
  //   v20.1 — 채움이 캡슐 모서리(2×C)보다 좁으면 9조각이 텍스처를 통째로 줄여 «동그란 점»(슬라이더 손잡이)처럼
  //     보였다(생활 Lv 25 = 5% → 5px). 그 좁은 구간은 왼쪽 캡 + 가운데 조각을 잘라 그린다 — 왼쪽부터 차오르는 막대.
  function drawBar(g, x, y, w, h, pct, kind) {
    var p = clampNum(pct, 0, 100)
    if (w <= 0 || h <= 0) return
    if (!txNine(g, 'barTrack', x, y, w, h)) {
      fillRect(g, x, y, w, h, (0xB808090C | 0))
      boxBorder(g, x, y, w, h, (0x1FFFFFFF | 0))
    }
    var fw = Math.round(w * p / 100)
    if (fw <= 2) return
    var key = (kind === 'red') ? 'barRed' : (kind === 'gold' ? 'barGold' : 'barMint')
    var corner = TEXDEF[key] ? TEXDEF[key].corner : 0
    var drawn = false
    if (corner > 0 && fw <= corner * 2) drawn = barNarrow(g, key, x, y, fw, h)
    else drawn = txNine(g, key, x, y, fw, h)
    if (!drawn) {
      var col = kind === 'red' ? TH.ruby : (kind === 'gold' ? TH.gold : TH.emerald)
      fillRect(g, x + 1, y + 1, fw - 2, h - 2, col)
    }
  }

  // 좁은 채움 — 왼쪽 둥근 캡(C) + 가운데 2px 조각을 늘려 fw 만큼만 채운다 (오른쪽은 잘린 평면)
  function barNarrow(g, key, x, y, fw, h) {
    var def = TEXDEF[key]
    if (!def || !def.corner) return false
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    if (!rl) return false
    var tw = def.size[0]
    var th = def.size[1]
    var cs = Math.round(tw / 2)
    var cap = Math.min(def.corner, fw)
    if (!rawBlit(g, rl, x, y, cap, h, 0, 0, cs, th, tw, th, 1, 1, 1, 1)) return false
    if (fw > cap) {
      if (!rawBlit(g, rl, x + cap, y, fw - cap, h, cs - 1, 0, 2, th, tw, th, 1, 1, 1, 1)) return false
    }
    return true
  }

  // 가는 구분선 — 옅은 흰 선 + 가운데 골드 다이아몬드
  function drawDivider(g, x, y, w) {
    if (w <= 0) return
    fillRect(g, x, y, w, 1, (0x24FFFFFF | 0))
    var cx = Math.round(x + w / 2)
    fillRect(g, cx - 1, y - 1, 3, 3, TH.gold)
    fillRect(g, cx, y - 2, 1, 5, TH.gold)
    fillRect(g, cx, y - 1, 1, 1, (0xFFFFE4A5 | 0))
  }

  // 닫기 단추 (14x14) — 옵시디언 유리 + x 글리프 · 호버 레드
  function drawCloseButton(g, font, x, y, hovered) {
    if (!txNine(g, hovered ? 'closeCHov' : 'closeC', x, y, 14, 14)) {
      fillRect(g, x, y, 14, 14, hovered ? (0x38FF7A70 | 0) : (0xB80E1014 | 0))
      boxBorder(g, x, y, 14, 14, hovered ? TH.ruby : (0x57FFFFFF | 0))
    }
    txIcon(g, 'close', x + 7, y + 7, 9, hovered ? TH.rubyHi : TH.ink, 1)
    return true
  }

  // 툴팁 — 짙은 옵시디언 유리 카드 · 밝은 글자 (z·Depth Test 는 부르는 쪽에서 잡는다)
  //   z=500 — 장신구·생활 패널은 아이콘(z=150)을 먼저 그리고, 툴팁은 패널 그리는 중간에
  //   호출된다. z 를 올리지 않으면 뒤에 그리는 패널/아이콘이 툴팁을 덮는다.
  //   v18.6 — InventoryScreen 의 3D 캐릭터 미리보기는 깊이 버퍼에 z≈100~150 을 남긴다.
  //   그래서 툴팁은 z=500 으로 올리고 Depth Test 도 끈다 (beginTopTip/endTopTip).
  var TOOLTIP_Z = 500

  // 툴팁 상단 렌더 상태 — pose z=TOOLTIP_Z + Depth Test 끔. 끝나면 endTopTip 으로 복구한다.
  function beginTopTip(g) {
    var st = { pushed: false, depthOff: false }
    if (RenderSysCls) {
      try { RenderSysCls.disableDepthTest(); st.depthOff = true } catch (eD) {}
    }
    try {
      g.pose().pushPose()
      st.pushed = true
      g.pose().translate(0, 0, TOOLTIP_Z)
    } catch (eZ) {
      if (st.pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      st.pushed = false
    }
    return st
  }

  function endTopTip(g, st) {
    if (!st) return
    if (st.pushed) { try { g.pose().popPose() } catch (eP) {} }
    if (st.depthOff && RenderSysCls) { try { RenderSysCls.enableDepthTest() } catch (eE) {} }
  }

  // 실제 툴팁 — 위치·모양은 그대로. 렌더 상태(z · Depth Test)는 부르는 쪽에서 잡는다.
  //   v20 — lx, ly: 화면을 축소 배율(k<1)로 그리는 수첩 안에서 툴팁을 화면 안에 맞추기 위한
  //   좌표 원점 보정 (경계 계산은 0..sw-4 기준, 그리기는 +lx,+ly — 기본값 0 이면 예전과 같다)
  function drawTooltipBox(g, font, mx, my, sw, sh, lines, lx, ly) {
    var maxW = 0
    var i
    // v20.4 — { divider: true } 줄은 제목과 설명 사이의 가는 구분선(4px 줄)으로 그린다 (레퍼런스 툴팁 카드)
    var divN = 0
    for (i = 0; i < lines.length; i++) {
      if (lines[i].divider) { divN++; continue }
      var tw = font.width(String(lines[i].text))
      if (tw > maxW) maxW = tw
    }
    var boxW = maxW + 14
    var boxH = lines.length * 9 + divN * 4 + 8
    var tx = mx + 10
    var ty = my - 8
    if (tx + boxW > sw - 4) tx = mx - boxW - 10
    if (tx < 4) tx = 4
    if (ty + boxH > sh - 4) ty = sh - boxH - 6
    if (ty < 4) ty = 4
    if (lx) tx += lx
    if (ly) ty += ly
    fillRect(g, tx + 2, ty + 3, boxW, boxH, (0x66040608 | 0))
    if (!txNine(g, 'tipBg', tx, ty, boxW, boxH)) {
      fillRect(g, tx, ty, boxW, boxH, (0xF70A0B0F | 0))
      boxBorder(g, tx, ty, boxW, boxH, (0x47FFFFFF | 0))
    }
    var yy = ty + 5
    for (i = 0; i < lines.length; i++) {
      if (lines[i].divider) {
        drawDivider(g, tx + 7, yy + 2, boxW - 14)
        yy += 4
        continue
      }
      drawStr(g, font, String(lines[i].text), tx + 7, yy, (lines[i].color | 0), false)
      yy += 9
    }
  }

  // 생활 수첩 화면 등에서 바로 부르는 툴팁 — 최상단 렌더 상태로 감싼다
  function drawTooltip(g, font, mx, my, sw, sh, lines, lx, ly) {
    var st = beginTopTip(g)
    try {
      drawTooltipBox(g, font, mx, my, sw, sh, lines, lx, ly)
    } finally {
      endTopTip(g, st)
    }
  }

  // ══════════════════════════════════════════════
  // 보유 금액 — 서버(life:bar_info / life:open)가 보내 준 자체 '원' 지갑 잔액
  // ══════════════════════════════════════════════
  var money = { value: 0, known: false, at: 0 }

  // 확인된 잔액은 잠깐(15초)만 유지한다 — 서버가 계속 "모름(-1)" 을 보내면
  // 옛 잔액을 영원히 보여 주지 않고 '확인 중' 으로 돌아간다.
  var MONEY_STALE_MS = 15000

  function setMoney(raw) {
    var n = Number(raw)
    if (isNaN(n) || n < 0) {
      // 서버가 "모름(-1)" 을 보내도 방금 확인된 금액은 지우지 않는다 — 4초마다 깜빡이던 원인.
      // 다만 오래된 값이면 지운다 (옛 잔액 영구 표시 방지).
      if (money.at === 0 || Date.now() - money.at > MONEY_STALE_MS) money.known = false
      return
    }
    money.value = Math.floor(n)
    money.known = true
    money.at = Date.now()
  }

  function moneyText() {
    if (!money.known) return '확인 중'
    if (money.at > 0 && Date.now() - money.at > MONEY_STALE_MS * 2) return '확인 중'
    return S.fmt(money.value) + '원'
  }

  // 새 동전 아이콘 — v18.5 부터 icons.png 의 입체 금화('coin')를 쓰고,
  //   텍스처가 없을 때만 아래 16x16 픽셀맵(황동 동전 + 안쪽 링 + ₩)으로 폴백한다.
  //   money_won.png 는 상점 스크립트도 쓰므로 파일 자체는 그대로 둔다.
  var COIN_MAP = [
    '......dddd......',
    '....ddlllldd....',
    '...dlhhhhggbd...',
    '..dlhhggggggbd..',
    '.dlhggggggggbbd.',
    '.dlgwwggggwwgbd.',
    'dlhewweeeewwebd.',
    'dlhggwggggwggbd.',
    'dlheewewweweebd.',
    'dlhggwgwwgwggbd.',
    '.dlgggwwwwgggbd.',
    '.dlgggwggwgggbd.',
    '..dlggggggggbd..',
    '...dlggggggbd...',
    '....ddbbbbdd....',
    '......dddd......'
  ]
  var COIN_PAL = {
    d: (0xFF4A3E2C | 0), // 테두리
    b: (0xFF6E5329 | 0), // 그늘진 황동
    e: (0xFF96743A | 0), // ₩ 가로줄
    g: (0xFFA8905C | 0), // 황동
    l: (0xFFC6B384 | 0), // 밝은 황동
    h: (0xFFF3E6BC | 0), // 광택
    w: (0xFF4F3412 | 0)  // ₩ 표식
  }

  //   shadow 를 false 로 주면 동전 아래 그림자를 그리지 않는다
  //   (인벤토리 금액 명판 — 명판 아래로 회색 그림자가 삐져나와서 뺐다).
  function drawCoinIcon(g, x, y, shadow) {
    x = Math.round(x)
    y = Math.round(y)
    // v20 — 옵시디언 유리 위 금화 글리프 (icons.png · 골드 틴트). 텍스처가 없을 때만 아래 코드 픽셀로 폴백
    // v20.5 SET B — Shikashi 코인(crown coin) 컬러 아이콘 그대로 (틴트 없음)
    if (txIcon(g, 'coin', x + 8, y + 8, 16, (0xFFFFFFFF | 0), 1)) return
    for (var row = 0; row < COIN_MAP.length; row++) {
      var line = COIN_MAP[row]
      for (var col = 0; col < line.length; col++) {
        var colr = COIN_PAL[line.charAt(col)]
        if (colr !== undefined) fillRect(g, x + col, y + row, 1, 1, colr)
      }
    }
  }

  // 동전 아이콘 + 금액 판 — 생활 수첩 아래에 붙는 작은 명판
  //   right, y = 판의 오른쪽 위. 반환값 = 판 폭
  var MONEY_H = 22

  function drawMoneyPlate(g, font, right, y, forceW) {
    var text = moneyText()
    var tw = font.width(text)
    var icon = 16
    var w = tw + icon + 20
    if (forceW && forceW > w) w = forceW
    var h = MONEY_H
    var x = Math.round(right - w)
    y = Math.round(y)
    if (!txNine(g, 'moneyPlate', x, y, w, h)) {
      fillRect(g, x, y, w, h, (0xDC0C0D12 | 0))
      boxBorder(g, x, y, w, h, (0x73F0C878 | 0))
    }
    drawCoinIcon(g, x + 5, y + Math.round((h - 16) / 2))
    drawStr(g, font, text, x + icon + 9, y + Math.round((h - 8) / 2), TH.inkGold, false)
    return w
  }

  // 인벤토리 금액 명판 — 인벤토리 위 행 왼쪽 (v17.13: 정렬 버튼은 명판 오른쪽 같은 행).
  //   바닐라 좌표 기준 x 8..96, y 118..134 (88x16). 정렬 버튼 x 100..170. 메인 슬롯은 y 136 부터.
  var INV_MONEY_X = 8
  var INV_MONEY_Y = 118
  var INV_MONEY_W = 88
  var INV_MONEY_H = 16

  function drawInventoryMoney(g, font, geo) {
    var x = Math.round(geo.left + INV_MONEY_X)
    var y = Math.round(geo.top + INV_MONEY_Y)
    var w = INV_MONEY_W
    var h = INV_MONEY_H
    var text = moneyText()
    var tw = Math.max(1, font.width(text))
    // 옵시디언 유리 돈 명판 + 골드 보더 (life_glass/moneyPlate) — 인벤토리 위 행 왼쪽
    if (!txNine(g, 'moneyPlate', x, y, w, h)) {
      fillRect(g, x, y, w, h, (0xDC0C0D12 | 0))
      boxBorder(g, x, y, w, h, (0x73F0C878 | 0))
    }
    drawCoinIcon(g, x + 4, y + Math.round((h - 16) / 2), false)
    // 금액은 조금 키워서(최대 1.15배) 잘 보이게, 큰 금액은 명판을 넘지 않게 비례 축소
    var maxTextW = w - 28
    var scale = Math.min(1.15, maxTextW / tw)
    var textX = x + w - 6 - tw * scale
    var textY = y + (h - 8 * scale) / 2
    if (scale >= 0.999 && scale <= 1.001) {
      drawStr(g, font, text, textX, textY, TH.inkGold, false)
    } else {
      drawTextScaled(g, font, text, textX, textY, scale, TH.inkGold)
    }
    return { x: x, y: y, w: w, h: h, scale: scale }
  }

  // ══════════════════════════════════════════════
  // 장신구 (Curios) — 모드가 없어도 안전하게
  //   · CuriosApi.getCuriosInventory(player) → LazyOptional<ICuriosItemHandler>
  //   · handler.getCurios() → Map<슬롯이름, ICurioStacksHandler>
  //   · stacksHandler.getStacks().getSlots() / getStackInSlot(i)
  //   전부 리플렉션 + try/catch 로 감싼다. 하나라도 실패하면 빈 칸으로 그린다.
  // ══════════════════════════════════════════════
  var CUR = {
    tried: false, tries: 0, api: null, ok: false,
    slots: [], at: 0, fail: 0, err: ''
  }

  var CURIO_ORDER = ['necklace', 'ring', 'bracelet', 'belt', 'charm', 'back', 'head', 'body', 'hands', 'curio', 'bank_meter', 'card']
  var CURIO_NAME = {
    necklace: '목걸이', ring: '반지', belt: '허리띠', charm: '부적', back: '등',
    head: '머리', hands: '손', feet: '발', curio: '장신구', body: '몸', bracelet: '팔찌', bank_meter: '은행계량기', card: '카드'
  }
  var CURIO_GLYPH = {
    necklace: 'necklace', ring: 'ring', belt: 'belt', charm: 'charm', back: 'back',
    head: 'head', hands: 'hands', feet: 'feet', curio: 'trinket', trinket: 'trinket',
    bracelet: 'hands', 'body': 'back', 'token': 'charm', bank_meter: 'coinbag', card: 'trinket'
  }

  function curioGlyph(type) {
    var key = String(type || '').toLowerCase()
    return CURIO_GLYPH[key] || 'trinket'
  }

  function curioLabel(type) {
    var key = String(type || '').toLowerCase()
    return CURIO_NAME[key] || key
  }

  function curioLoad() {
    if (CUR.tried) return CUR.ok
    CUR.tried = true
    try {
      CUR.api = Java.loadClass('top.theillusivec4.curios.api.CuriosApi')
      CUR.ok = !!CUR.api
    } catch (e) {
      CUR.api = null
      CUR.ok = false
      CUR.err = String(e)
    }
    // 모드 클래스가 스크립트보다 늦게 준비될 수 있다 — 몇 번만 다시 본다
    if (!CUR.ok) {
      CUR.tries++
      if (CUR.tries < 5) CUR.tried = false
    }
    return CUR.ok
  }

  // LazyOptional → 실제 handler (1.21 은 Optional/LazyOptional 두 갈래)
  function curioHandler(player) {
    if (!curioLoad()) return null
    var lazy = null
    try { lazy = CUR.api.getCuriosInventory(player) } catch (e1) {
      CUR.fail++
      return null
    }
    if (!lazy) return null
    var h = null
    try { h = lazy.resolve().orElse(null) } catch (e2) {}
    if (!h) { try { h = lazy.orElse(null) } catch (e3) {} }
    if (!h) { try { h = lazy.get() } catch (e4) {} }
    return h || null
  }

  function refreshCurios(force) {
    var now = Date.now()
    if (!force && (now - CUR.at) < 900) return CUR.slots
    CUR.at = now
    if (!curioLoad()) {
      CUR.slots = []
      return CUR.slots
    }
    var player = null
    try { player = mc.player } catch (e0) {}
    if (!player) return CUR.slots
    var handler = curioHandler(player)
    if (!handler) return CUR.slots
    var out = []
    try {
      var map = handler.getCurios()
      if (!map) return CUR.slots
      var it = null
      try { it = map.entrySet().iterator() } catch (e1) { it = null }
      if (it) {
        while (it.hasNext()) {
          var entry = it.next()
          var type = ''
          var sh = null
          try { type = String(entry.getKey()) } catch (e2) { type = '' }
          try { sh = entry.getValue() } catch (e3) { sh = null }
          if (!sh) continue
          var stacks = null
          try { stacks = sh.getStacks() } catch (e4) { stacks = null }
          if (!stacks) continue
          var n = 0
          try { n = Number(stacks.getSlots()) } catch (e5) { n = 0 }
          if (!(n > 0)) continue
          for (var i = 0; i < n; i++) {
            var st = null
            try { st = stacks.getStackInSlot(i) } catch (e6) { st = null }
            var empty = true
            try { empty = !st || (typeof st.isEmpty === 'function' ? st.isEmpty() : false) } catch (e7) { empty = true }
            out.push({ type: type, idx: i, stack: empty ? null : st })
          }
        }
      }
    } catch (eMap) {
      CUR.fail++
    }
    // 슬롯 이름 순서를 보기 좋게 정렬 (목걸이 → 반지 → 허리띠 → …)
    out.sort(function (a, b) {
      var ia = CURIO_ORDER.indexOf(a.type)
      var ib = CURIO_ORDER.indexOf(b.type)
      if (ia < 0) ia = 90
      if (ib < 0) ib = 90
      if (ia !== ib) return ia - ib
      if (a.type !== b.type) return a.type < b.type ? -1 : 1
      return a.idx - b.idx
    })
    CUR.slots = out
    return out
  }

  // Curios 화면 열기 — 키바인딩('curios')을 누르는 방식이 가장 안전하다
  function openCuriosScreen() {
    if (!curioLoad()) {
      chat('[장신구] Curios API 모드가 없습니다. mods 폴더에 curios 를 넣어 주세요.')
      return false
    }
    try { mc.setScreen(null) } catch (e0) {}
    if (pressKeyByName(['curios'])) return true
    if (pressKeyByName(['curio'])) return true
    chat('[장신구] 장신구 화면을 열지 못했습니다. Curios 단축키(기본 C)를 확인해 주세요.')
    return false
  }

  // 클릭 콜백 (Rhino: for/if 안에서 함수 표현식을 즉시 호출하면 ASI 에 걸린다 — 밖에 둔다)
  var curioOpenClick = function () { openCuriosScreen() }
  var profileClick = function () { openProfile() }

  function makeCurioClick(item) {
    return function () { curioClickCell(item) }
  }

  function makeTabClick(id) {
    return function () { tapTab(id) }
  }

  // ── 인벤토리 레이아웃 이동 (v17.5) ───────────────────────────────────
  //   조합대(결과 0 · 재료 1~4)는 프레임 오른쪽 바깥 패널로, 갑옷(5~8)은 간격을 벌리고
  //   보조손(45)은 갑옷 아래 칸으로 옮긴다 (v17.8).
  //   Slot.x/y 는 final 이지만 Rhino 직접 대입이 통한다 (프로브 실측). 한 번이라도 실패하면 전부 되돌리고
  //   옛 배치로 폴백한다 (invLayoutOk=false → 장신구 바깥 패널 + 금액 명판 옛 자리).
  //   좌표는 바닐라 패널(176x166) 기준 상대값. 프레임 오른쪽 끝은 x=182, 제작 패널은 x 185..241.
  var invLayoutOk = false
  var invLayoutTried = false
  var invLayoutMenu = null // 슬롯 이동을 적용(시도)한 메뉴 — 리스폰하면 메뉴가 새로 생긴다
  // v20.4 — 정렬 캡슐 세그먼트 줄 제거로 슬롯 내림(INV_SHIFT 16)도 없앴다 → 메인 9×3 은 136/154/172 ·
  //   핫바 192 (v19.x 자리 그대로). 아래 띠도 53 으로 돌아와 프레임은 188×259.
  var CRAFT_PANEL = { x: 185, y: 141, w: 96, h: 78 } // 아래선 219 — 바닐라 패널 기준(프레임 아래끝과 무관)
  var SLOT_MOVES = [
    { idx: 1, x: 193, y: 169 }, { idx: 2, x: 211, y: 169 },
    { idx: 3, x: 193, y: 187 }, { idx: 4, x: 211, y: 187 },
    { idx: 0, x: 253, y: 178 },
    { idx: 5, x: 8, y: 6 }, { idx: 6, x: 8, y: 28 },
    { idx: 7, x: 8, y: 50 }, { idx: 8, x: 8, y: 72 },
    { idx: 45, x: 8, y: 94 }
  ]
  // 메인(9~35)·핫바(36~44) 슬롯을 내려 캐릭터 확장 + 돈/정렬 행(y 112..128) 공간을 만든다 (v17.8)
  for (var smi = 9; smi <= 35; smi++) {
    SLOT_MOVES.push({ idx: smi, x: 8 + ((smi - 9) % 9) * 18, y: 136 + Math.floor((smi - 9) / 9) * 18 })
  }
  for (var shi = 36; shi <= 44; shi++) {
    SLOT_MOVES.push({ idx: shi, x: 8 + (shi - 36) * 18, y: 192 })
  }
  var slotOrig = null
  var SlotCls = null
  try { SlotCls = Java.loadClass('net.minecraft.world.inventory.Slot') } catch (eSlot) { SlotCls = null }

  function setSlotXY(slot, x, y) {
    // Slot.x/y 는 final 이지만 Rhino 직접 대입이 통한다 (서버 부팅 프로브 실측)
    slot.x = x
    slot.y = y
    return Number(slot.x) === x && Number(slot.y) === y
  }

  function applyInvLayout(scr) {
    if (!SlotCls || !scr) return false
    var menu = null
    try { menu = scr.getMenu() } catch (e0) { menu = null }
    if (!menu || !menu.slots) return false
    if (invLayoutTried && menu === invLayoutMenu) {
      if (!invLayoutOk) return false // 같은 메뉴에서 실패했으면 매 프레임 재시도하지 않는다
      // 같은 메뉴라도 슬롯 좌표가 되돌아갔으면(다른 모드·리스폰 등) 다시 적용한다
      try {
        var chk9 = menu.slots.get(9)
        var chk36 = menu.slots.get(36)
        var chk0 = menu.slots.get(0)
        if (Number(chk9.x) === 8 && Number(chk9.y) === 136 &&
            Number(chk36.x) === 8 && Number(chk36.y) === 192 &&
            Number(chk0.x) === 253 && Number(chk0.y) === 178) return true
      } catch (eChk) { return invLayoutOk }
    }
    // 메뉴가 바뀌었다(사망/리스폰·차원 이동으로 InventoryMenu 재생성) → 새 메뉴에 다시 적용
    invLayoutMenu = menu
    invLayoutTried = true
    invLayoutOk = false
    try {
      var slots = menu.slots
      if (Number(slots.size()) <= 45) return false
      if (!slotOrig) {
        // 되돌릴 바닐라 좌표는 처음 한 번만 기록한다 (재적용 때 이동된 좌표를 원본으로 잡지 않게)
        slotOrig = []
        for (var oi = 0; oi < SLOT_MOVES.length; oi++) {
          var sl = slots.get(SLOT_MOVES[oi].idx)
          slotOrig.push({ idx: SLOT_MOVES[oi].idx, x: Number(sl.x), y: Number(sl.y) })
        }
      }
      var i
      for (i = 0; i < SLOT_MOVES.length; i++) {
        var mv = SLOT_MOVES[i]
        if (!setSlotXY(slots.get(mv.idx), mv.x, mv.y)) {
          throw new Error('slot move verify failed')
        }
      }
      invLayoutOk = true
      console.info(logTag + '인벤토리 레이아웃 이동 적용 (제작 오른쪽 아래 · 돈 왼쪽/정렬 오른쪽 · 보조손 갑옷 아래 · 메인 136/핫바 192)')
    } catch (e) {
      console.error(logTag + '인벤토리 레이아웃 이동 실패, 옛 배치 유지: ' + e)
      invLayoutOk = false
      // 부분 적용됐으면 원래 좌표로 되돌린다
      try {
        if (slotOrig) {
          for (var j = 0; j < slotOrig.length; j++) {
            setSlotXY(menu.slots.get(slotOrig[j].idx), slotOrig[j].x, slotOrig[j].y)
          }
        }
      } catch (e2) {}
    }
    return invLayoutOk
  }

  // 작은 화면 — 프레임이 화면을 넘으면 패널 자체를 위로 당긴다 (topPos 직접 대입, 실패 시 무시).
  //   화면 인스턴스마다 한 번만. 실패하면 그대로 둔다 (아래 띠가 조금 잘릴 뿐).
  //   v20.2 — 고정 276 대신 «지금 레이아웃이 필요한 높이»로 판단한다(위 띠 40 · 아래 띠 67/53).
  //   프레임 위끝이 2 이상이 되는 최소 topPos(INV_TOP-4=36)까지만 당긴다 — 480×270 이면 52→36.
  var lastShiftedScreen = null
  function shiftInvUpIfNeeded(scr) {
    if (!invLayoutOk || !scr || scr === lastShiftedScreen) return
    lastShiftedScreen = scr
    try {
      var sh = Number(scr.height)
      if (!(sh > 0)) return
      var top = Number(scr.getGuiTop())
      var needH = invNeedH()
      // 프레임 위끝(top-INV_TOP)이 2 이상, 아래끝(top-INV_TOP+needH)이 sh-2 이하가 되게
      var want = Math.min(top, sh - 2 - needH + INV_TOP)
      var minTop = INV_TOP - 4
      if (minTop < 2) minTop = 2
      if (want < minTop) want = minTop
      if (want >= top) return
      scr.topPos = want
    } catch (e) {}
  }

  // 실제 슬롯 좌표 — 메뉴에서 읽는다. 이동(applyInvLayout)이 실패해도 홈이 아이템과 어긋나지 않는다.
  function slotCells(scr) {
    var out = []
    var menu = null
    try { menu = scr.getMenu() } catch (e0) { menu = null }
    if (menu && menu.slots) {
      try {
        var size = Number(menu.slots.size())
        if (size >= 46) {
          for (var i = 0; i < 46; i++) {
            var sl = menu.slots.get(i)
            out.push({ idx: i, x: Number(sl.x), y: Number(sl.y) })
          }
          return out
        }
      } catch (e1) { out = [] }
    }
    for (var j = 0; j < SLOT_MOVES.length; j++) out.push(SLOT_MOVES[j])
    return out
  }

  // 제작 날개 (v18) — 창 오른쪽 바깥 아래. 양피지 카드 + 2x2 → 화살표 → 결과.
  //   배경 이벤트에서 그리므로 홈이 아이템 아래에 깔린다.
  function drawCraftPanel(g, font, geo, cells) {
    var lx = Math.round(geo.left)
    var ty = Math.round(geo.top)
    var px = lx + CRAFT_PANEL.x
    var py = ty + CRAFT_PANEL.y
    var pw = CRAFT_PANEL.w
    var ph = CRAFT_PANEL.h
    // v20 — 옵시디언 유리 패널 (life_glass/panel) + 안쪽 카드 트레이
    if (!txNine(g, 'panel', px, py, pw, ph)) {
      fillRect(g, px, py, pw, ph, TH.wood)
      boxBorder(g, px, py, pw, ph, TH.paperEdge)
    }
    // 제목 + 골드 밑줄
    drawStr(g, font, '제작', px + 9, py + 8, TH.ink, false)
    fillRect(g, px + 9, py + 19, 15, 2, TH.gold)
    // 재료·결과 자리 트레이 — 패널 아래쪽에 맞춰 내용이 위로 몰리지 않게 한다
    if (!txNine(g, 'card', px + 4, py + 24, pw - 8, ph - 30)) {
      fillRect(g, px + 4, py + 24, pw - 8, ph - 30, TH.paper)
      boxBorder(g, px + 4, py + 24, pw - 8, ph - 30, TH.paperEdge)
    }
    var i
    for (i = 0; i < cells.length; i++) {
      // v20 — 제작 칸도 같은 옵시디언 슬롯 홈 (실패할 때만 폴백 색)
      var wx = lx + cells[i].x - 1
      var wy = ty + cells[i].y - 1
      if (!txNine(g, 'slot', wx, wy, 18, 18)) {
        fillRect(g, wx, wy, 18, 18, TH.slot)
        fillRect(g, wx, wy, 18, 1, TH.slotS)
        fillRect(g, wx, wy, 1, 18, TH.slotS)
        boxBorder(g, wx, wy, 18, 18, TH.paperEdge)
      }
    }
    // 화살표 — 골드 글리프 (실패할 때만 예전 코드 픽셀 화살)
    var ax = px + 48
    var ay = py + 44
    if (!txIcon(g, 'arrow', ax + 8, ay, 16, TH.gold, 1)) {
      fillRect(g, ax, ay - 1, 12, 2, TH.gold)
      fillRect(g, ax + 1, ay - 2, 10, 4, TH.gold)
      fillRect(g, ax + 12, ay - 4, 2, 8, TH.gold)
      fillRect(g, ax + 14, ay - 3, 1, 6, TH.gold)
      fillRect(g, ax + 15, ay - 2, 1, 4, TH.gold)
      fillRect(g, ax + 16, ay - 1, 1, 2, TH.gold)
      fillRect(g, ax, ay - 1, 12, 1, TH.brassHi)
    }
  }

  // 캐릭터 카드 안쪽 — 바닐라 미리보기를 가리는 자리. 미리보기 자체는 Post 에서 그린다.
  // v18.6 — 갑옷·보조손 빈 칸은 전용 연한 웜 올리브 실루엣 글리프 (장신구 칸 글리프와 분리)
  var ARMOR_COL = [
    { idx: 5, y: 6, glyph: 'armor_helmet' }, { idx: 6, y: 28, glyph: 'armor_chest' },
    { idx: 7, y: 50, glyph: 'armor_leggings' }, { idx: 8, y: 72, glyph: 'armor_boots' },
    { idx: 45, y: 94, glyph: 'armor_shield' }
  ]
  var InvScreenCls = null
  try { InvScreenCls = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen') } catch (eInv) { InvScreenCls = null }

  // 카드 배치 (패널 좌표) — 슬롯 좌표와 겹치지 않게 v17.10 배치를 그대로 따른다
  var CARD_ARMOR = { x: 1, y: 1, w: 30, h: 116 }
  var CARD_CHAR = { x: 34, y: 1, w: 84, h: 116 }
  var CARD_JEWEL = { x: 122, y: 1, w: 51, h: 116 }

  // 장신구 패널 (v17.10) — 참고 사진처럼 캐릭터 오른쪽 세로 열, 2열x6줄로 12칸 전부 표시.
  //   바닐라 좌표 기준 x 124..172, y 2..116 (48x114). 갑옷 열(x 8..26)과 좌우 대칭.
  //   셀 18 (아이콘 16 은 셀 가운데), 가로 간격 22, 세로 간격 18. 좁은 열이라 제목 띠는 없다.
  //   슬롯 이동(아래 applyInvLayout)이 실패하면 옛 배치인 오른쪽 바깥 2열x6줄 패널로 폴백한다.
  var JCELLS = 12
  var JIN = { x: 124, y: 2, w: 48, h: 114, cols: 2, rows: 6, cell: 18, step: 22, stepY: 18, padX: 4, padY: 4 }
  var JOUT = { w: 64, h: 188, cols: 2, rows: 6, cell: 22, stepX: 28, stepY: 24, padX: 8, padY: 28 }

  function jewelLayout(f, geo, dockRight) {
    if (invLayoutOk) {
      return { x: geo.left + JIN.x, y: geo.top + JIN.y, w: JIN.w, h: JIN.h,
               cols: JIN.cols, rows: JIN.rows, cell: JIN.cell,
               stepX: JIN.step, stepY: JIN.stepY, padX: JIN.padX, padY: JIN.padY,
               visible: true, side: 'inside' }
    }
    var JW = JOUT.w
    var JH = JOUT.h
    var x = f.x + f.w + 3
    var y = f.y + Math.round((f.h - JH) / 2)
    if (y < 2) y = 2
    if (y + JH > geo.sh - 2) y = geo.sh - 2 - JH
    if (!dockRight && x + JW <= geo.sw - 2 && y >= 2 && y + JH <= geo.sh - 2) {
      return { x: x, y: y, w: JW, h: JH, cols: JOUT.cols, rows: JOUT.rows, cell: JOUT.cell,
               stepX: JOUT.stepX, stepY: JOUT.stepY, padX: JOUT.padX, padY: JOUT.padY,
               visible: true, side: 'right' }
    }
    if (f.y + f.h + 4 + JH <= geo.sh - 2) {
      return { x: Math.max(2, Math.min(f.x + Math.round((f.w - JW) / 2), geo.sw - 2 - JW)), y: f.y + f.h + 4, w: JW, h: JH,
               cols: JOUT.cols, rows: JOUT.rows, cell: JOUT.cell,
               stepX: JOUT.stepX, stepY: JOUT.stepY, padX: JOUT.padX, padY: JOUT.padY,
               visible: true, side: 'below' }
    }
    if (f.y - 4 - JH >= 2) {
      return { x: Math.max(2, Math.min(f.x + Math.round((f.w - JW) / 2), geo.sw - 2 - JW)), y: f.y - 4 - JH, w: JW, h: JH,
               cols: JOUT.cols, rows: JOUT.rows, cell: JOUT.cell,
               stepX: JOUT.stepX, stepY: JOUT.stepY, padX: JOUT.padX, padY: JOUT.padY,
               visible: true, side: 'above' }
    }
    return { x: 0, y: 0, w: JW, h: JH, cols: JOUT.cols, rows: JOUT.rows, cell: JOUT.cell,
             stepX: JOUT.stepX, stepY: JOUT.stepY, padX: JOUT.padX, padY: JOUT.padY,
             visible: false, side: 'none' }
  }

  // 칸 위치 — 그리기와 클릭 판정이 같은 값을 쓴다
  function jewelCellX(jl, col) { return jl.x + jl.padX + col * jl.stepX }
  function jewelCellY(jl, row) { return jl.y + jl.padY + row * jl.stepY }

  // ── 패널에 그릴 칸 목록 ─────────────────────────────────────────────
  //   실제 Curios 슬롯을 순서대로 담는다. 슬롯을 못 읽으면(모드 없음) 빈 칸 6개를 보여 준다.
  var CURIO_PLACEHOLDER = ['necklace', 'ring', 'ring', 'belt', 'charm', 'curio']

  function curioCellList() {
    refreshCurios(false)
    var out = []
    var slots = CUR.slots
    var i
    for (i = 0; i < slots.length && i < JCELLS; i++) {
      out.push({ type: slots[i].type, idx: slots[i].idx, stack: slots[i].stack, locked: false })
    }
    // 실제 슬롯이 12개보다 적으면(서버 데이터팩 미적용 등) 없는 종류를 잠긴 칸으로 채워
    // 12칸 전부 아이콘이 보이게 한다
    if (out.length < JCELLS) {
      var have = {}
      for (i = 0; i < out.length; i++) have[out[i].type] = true
      for (i = 0; i < CURIO_ORDER.length && out.length < JCELLS; i++) {
        if (!have[CURIO_ORDER[i]]) {
          out.push({ type: CURIO_ORDER[i], idx: 0, stack: null, locked: true })
        }
      }
    }
    return out
  }

  // 커서에 든 아이템 — 낄 수 있는 칸을 비춰 주는 데 쓴다
  function carriedStack() {
    try {
      var menu = mc.player.containerMenu
      if (menu) return menu.getCarried()
    } catch (e) {}
    return null
  }

  function stackIsEmpty(stack) {
    if (!stack) return true
    try { return (typeof stack.isEmpty === 'function') ? stack.isEmpty() : false } catch (e) {}
    return true
  }

  // 이 아이템이 그 칸에 들어갈 수 있는가 (Curios 가 아이템의 슬롯 태그로 판정한다)
  function curioAccepts(type, stack) {
    if (stackIsEmpty(stack)) return false
    if (!curioLoad()) return false
    try {
      var map = CUR.api.getItemStackSlots(stack, true)
      if (map && typeof map.containsKey === 'function') return !!map.containsKey(String(type))
    } catch (e) {}
    return false
  }

  // 칸 클릭 — 서버가 커서/슬롯을 옮긴다 (빈 손이면 회수, 아이템을 들었으면 장착)
  function curioClickCell(item) {
    if (!item) return
    if (item.locked) { openCuriosScreen(); return }
    try {
      mc.player.sendData('life:curio_click', { type: String(item.type), index: Number(item.idx) })
    } catch (e) {
      chat('[장신구] 서버로 보내지 못했습니다: ' + e)
      return
    }
    CUR.at = 0   // 다음 프레임에 장착 상태를 다시 읽는다
  }

  function drawJewelPanel(g, font, jl, mx, my, areas) {
    if (!jl || !jl.visible) return
    var r0
    var c0
    if (jl.side !== 'inside') {
      // 폴백 배치 — 창 밖에 붙는 카드 (레이아웃 이동이 실패했을 때만)
      if (!txNine(g, 'card', jl.x, jl.y, jl.w, jl.h)) {
        fillRect(g, jl.x, jl.y, jl.w, jl.h, TH.paper)
        boxBorder(g, jl.x, jl.y, jl.w, jl.h, TH.paperEdge)
      }
      txIcon(g, 'gear', jl.x + 14, jl.y + 13, 16, TH.frost, 1)
      drawStr(g, font, '장신구', jl.x + 26, jl.y + 9, TH.ink, false)
    }
    for (r0 = 0; r0 < jl.rows; r0++) {
      for (c0 = 0; c0 < jl.cols; c0++) {
        txNine(g, 'slot', jewelCellX(jl, c0) - 1, jewelCellY(jl, r0) - 1, jl.cell + 2, jl.cell + 2)
      }
    }
    var list = curioCellList()
    var held = carriedStack()
    var iconOff = Math.round((jl.cell - 16) / 2)
    var i
    for (i = 0; i < list.length; i++) {
      var col = i % jl.cols
      var row = Math.floor(i / jl.cols)
      var sx = jewelCellX(jl, col)
      var sy = jewelCellY(jl, row)
      var hov = hit(mx, my, sx, sy, jl.cell, jl.cell)
      var item = list[i]
      var has = !!item.stack
      if (has) {
        // v20.5 SET B — 착용 중 장신구 칸만 골드 테두리 + 옅은 골드 틴트로 컬러 강조 (빈 칸은 어두운 실루엣)
        fillRect(g, sx, sy, jl.cell, jl.cell, (0x14F2C14E | 0))
        boxBorder(g, sx, sy, jl.cell, jl.cell, (0x8CF2C14E | 0))
        drawStackAt(g, item.stack, sx + iconOff, sy + iconOff)
      } else {
        // v20.5 SET B — 빈 장신구 칸 글리프는 Shikashi 어두운 실루엣 톤 (icons.png 20~29칸 · 틴트 없음)
        txIcon(g, curioGlyph(item.type), sx + jl.cell / 2, sy + jl.cell / 2, 15, (0xFFFFFFFF | 0), 1)
      }
      // 커서에 맞는 장신구를 들었으면 그 칸이 은은하게 빛난다 (에메랄드)
      if (!item.locked && curioAccepts(item.type, held)) {
        fillRect(g, sx, sy, jl.cell, jl.cell, (0x3334D399 | 0))
        boxBorder(g, sx, sy, jl.cell, jl.cell, (0x9934D399 | 0))
      }
      if (item.locked) {
        fillRect(g, sx, sy, jl.cell, jl.cell, (0x66040608 | 0))
      }
      if (hov) {
        boxBorder(g, sx - 1, sy - 1, jl.cell + 2, jl.cell + 2, TH.frost)
        fillRect(g, sx, sy, jl.cell, 1, (0x33FFFFFF | 0))
      }
      if (areas) {
        areas.push({ x: sx, y: sy, w: jl.cell, h: jl.cell, fn: makeCurioClick(item), tip: item })
      }
    }
    // 칸이 12개보다 적으면 남는 홈은 잠근 것처럼 어둡게
    for (i = list.length; i < JCELLS; i++) {
      var ex = jewelCellX(jl, i % jl.cols)
      var ey = jewelCellY(jl, Math.floor(i / jl.cols))
      fillRect(g, ex, ey, jl.cell, jl.cell, (0x40040608 | 0))
    }
  }

  // 툴팁용 — 마우스가 올라간 장신구 칸
  function jewelHovered(areas, mx, my) {
    if (!areas) return null
    for (var i = 0; i < areas.length; i++) {
      var a = areas[i]
      if (a.tip && hit(mx, my, a.x, a.y, a.w, a.h)) return a.tip
    }
    return null
  }

  // ══════════════════════════════════════════════
  // 사이드 독 (7탭 · 1열 · 2026-12-20 개편)
  //   위에서 아래로 한 줄 — 캐릭터 · 능력치 · 생활 · 상점 · 파티 · 도감 · 메뉴
  //   출석 · 랭킹 · 거래소 · 우편함 · 지도 는 새 '메뉴' 화면 안으로 옮겼다.
  //   탭 한 칸 48 x 28 (간격 2) · 독 전체 48 x 208 — 아이콘 위·글자 아래 큰 탭.
  //   화면이 세로로 짧으면 간격·높이를 줄여(compact) 7탭이 화면 안에 들어오게 한다.
  // ══════════════════════════════════════════════
  var ALL_TABS = [
    { id: 'character', label: '캐릭터', glyph: 'knight' },
    { id: 'stats', label: '능력치', glyph: 'crest' },
    { id: 'skill', label: '스킬', glyph: 'skill' },
    { id: 'life', label: '생활', glyph: 'sprout' },
    { id: 'adventureshop', label: '모험상점', glyph: 'coinbag' },
    { id: 'shop', label: '상점', glyph: 'coinbag' },
    { id: 'fishing', label: '낚시', glyph: 'fishing' },
    { id: 'party', label: '파티', glyph: 'party' },
    { id: 'codex', label: '도감', glyph: 'book' },
    { id: 'menu', label: '메뉴', glyph: 'gear' }
  ]
  // 2026-12-29 — 모험 월드에서도 생활 탭(캐릭터·생활·상점·낚시…)이 뜨던 문제 수정 (3중 안전화).
  //   · 예전 2번째 경로는 mc.player.level.dimension() — level 은 필드가 아니라 메서드 level() 이라 늘 건너뛰었다.
  //     이제 차원을 읽는 세 경로 모두 'namespace:path' 로 정규화하고, 하나라도 읽히면 그 값을 쓴다.
  //   · ① mc.level.dimension().location()  ② mc.player.level().dimension().location()  (level() 메서드/필드 둘 다)
  //     ③ Client.level 폴백 — 모든 결과에서 'namespace:path' 만 뽑아 'ResourceKey[minecraft:dimension / kubejs:rrpg]'
  //        같은 표기나 ResourceLocation 문자열도 kubejs:rrpg 로 정규화한다. 캐시하지 않는다(차원 이동 즉시 반영).
  function normDim(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var m = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    if (m && m.length > 0) return m[m.length - 1]
    return ''
  }
  function readDimOf(lv) {
    if (!lv) return ''
    var out = ''
    try {
      var d = lv.dimension
      if (typeof d === 'function') {
        try { var k = d(); if (k) { try { out = normDim(k.location()) } catch (eL) { out = '' } if (!out) out = normDim(k) } } catch (eD0) {}
      } else if (d) {
        try { out = normDim(d.location()) } catch (eL2) { out = '' }
        if (!out) out = normDim(d)
      }
    } catch (e1) { out = '' }
    if (!out) { try { out = normDim(lv.dimension().location()) } catch (e2) {} }
    if (!out) { try { out = normDim(lv.dimension()) } catch (e3) {} }
    return out
  }
  function dimIdNow() {
    var out = ''
    try { out = readDimOf(mc ? mc.level : null) } catch (eA) { out = '' }
    if (out) return out
    try {
      var pl0 = mc ? mc.player : null
      if (pl0) {
        var lv1 = null
        try { lv1 = (typeof pl0.level === 'function') ? pl0.level() : pl0.level } catch (eP0) { lv1 = null }
        out = readDimOf(lv1)
        if (out) return out
      }
    } catch (eB) {}
    try {
      if (typeof Client !== 'undefined' && Client) {
        var clv = Client.level
        if (typeof clv === 'function') clv = clv()
        out = readDimOf(clv)
      }
    } catch (eC) { out = '' }
    return out || ''
  }
  function isAdvDimNow() {
    var d = dimIdNow()
    return d === 'kubejs:rrpg' || d === 'kubejs:rrpg_boss'
  }
  function tabsNow() {
    try {
      var mc0 = global.MenuCore
      if (mc0 && typeof mc0.tabsForDim === 'function') {
        var t0 = mc0.tabsForDim(dimIdNow())
        if (t0 && t0.length) return t0
      }
    } catch (eT0) {}
    var adv0 = isAdvDimNow()
    var out0 = []
    for (var ti = 0; ti < ALL_TABS.length; ti++) {
      var tb = ALL_TABS[ti]
      if (adv0 && (tb.id === 'shop' || tb.id === 'fishing')) continue
      if (!adv0 && (tb.id === 'stats' || tb.id === 'skill' || tb.id === 'adventureshop')) continue
      out0.push(tb)
    }
    return out0
  }
  function isTabHiddenNow(id) {
    var advH = isAdvDimNow()
    if (advH) return id === 'shop' || id === 'fishing'
    return id === 'stats' || id === 'skill' || id === 'adventureshop'
  }
  var TAB_W = 48
  var TAB_H = 28
  // 탭 사이 간격 — 9탭이 한 줄로 붙어 보이지 않을 만큼만
  var TAB_GAP = 2
  var TAB_STEP = TAB_H + TAB_GAP
  var TAB_ROWS = ALL_TABS.length   // 최대 탭 수(9) — 실제 행 수는 dockMetrics 안에서 tabsNow().length 로 계산
  // 독 전체 폭 = 탭 폭 (1열)
  var TAB_STRIP_W = TAB_W
  // 독 전체 높이 — 7탭: 6*30 + 28 = 208
  var TAB_STRIP_H = (TAB_ROWS - 1) * TAB_STEP + TAB_H
  // 2026-12-20 형락님: 위 6탭은 창 맨 위에서 시작 · '메뉴' 탭 1개만 창 맨 아래 고정
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
  // 아이콘 — 16 은 1:1 픽셀이라 선명하다. 탭이 아주 낮아지면 12 로 줄인다.
  var TAB_ICON = 16
  var TAB_ICON_SMALL = 12

  // 독 하나의 모양 — 그리기와 클릭 판정이 같은 값을 쓴다
  //   { x, y, dir, compact, step, tabH, menuY }  (x 는 독의 왼쪽 끝 · y 는 첫 탭 위끝)
  //   menuY 가 있으면 마지막 '메뉴' 탭만 그 세로 위치(창 맨 아래 고정)에 그린다.
  function sideDock(x, y, dir, tabH, menuY) {
    var th = (tabH && tabH > 0) ? Math.min(TAB_H, tabH) : TAB_H
    return { x: x, y: y, dir: (dir === 'right' ? 'right' : 'left'),
             compact: th < TAB_H, step: th + TAB_GAP, tabH: th,
             menuY: (menuY === undefined || menuY === null) ? null : menuY }
  }

  function tabRectAt(dock, idx, tabs) {
    var arr = (tabs && tabs.length) ? tabs : tabsNow()
    var y = dock.y + idx * dock.step
    if (dock.menuY !== null && dock.menuY !== undefined && idx === arr.length - 1) y = dock.menuY
    return { x: dock.x, y: y, w: TAB_W, h: dock.tabH }
  }

  // 큰 탭 한 칸 (v20) — 모노 다크 글래스 알약 (Party 와 같은 모양) 위에 Phosphor 글리프 + 이름.
  //   선택된 탭은 에메랄드 유리 카드 + 글로우로 바깥쪽으로 4px 튀어나온다 (좌표는 v18 그대로).
  function drawSideTab(g, font, x, y, tab, sel, hov, dir, tabH) {
    var th = tabH || TAB_H
    var ox = sel ? (dir === 'right' ? 0 : -4) : 0
    var ow = sel ? TAB_W + 4 : TAB_W
    var bx = x + ox
    var cx = bx + ow / 2
    var glyph = DOCK_ICON[String(tab.id)] || 'grid'
    var isz = th >= 26 ? 14 : (th >= 22 ? 12 : 10)
    var icy = y + (th >= 26 ? 9 : Math.max(5, Math.round(th / 2) - 4))
    var label = fitText(font, tab.label, ow - 4)
    if (sel) {
      // v20.3 G1 — 민트 외곽선 테두리 없이 좌측 3px 민트 강조 바 + 11% 민트 틴트 유리(cardSel)
      txGlow(g, bx + 3, y + th / 2, 20, 150, 240, 212, 0.24)
      if (!txNine(g, 'cardSel', bx, y, ow, th)) {
        fillRect(g, bx, y, ow, th, (0xCC17261F | 0))
      }
      fillRect(g, bx + 2, y + 5, 3, th - 10, TH.emeraldHi)
      fillRect(g, bx + 2, y + 5, 1, th - 10, (0x66FFFFFF | 0))
      txIcon(g, glyph, cx, icy, isz, TH.emeraldHi, 1)
      drawCenterStr(g, font, label, cx, y + th - 10, TH.ink, false)
      return
    }
    if (!txNine(g, hov ? 'tabHov' : 'tabOff', bx, y, ow, th)) {
      fillRect(g, bx, y, ow, th, hov ? (0x18FFFFFF | 0) : (0x0DFFFFFF | 0))
      boxBorder(g, bx, y, ow, th, hov ? (0x47FFFFFF | 0) : (0x1AFFFFFF | 0))
    }
    txIcon(g, glyph, cx, icy, isz, TH.ink, hov ? 0.95 : 0.62)
    drawCenterStr(g, font, label, cx, y + th - 10, hov ? TH.ink : TH.inkSoft, false)
  }

  function drawTabStrip(g, font, dock, activeId, mx, my, areas) {
    var i
    var tabs = tabsNow()
    var n = tabs.length
    var hovIdx = -1
    var rects = []
    // 먼저 호버 아닌 탭을 그리고, 호버된 탭은 맨 나중에 — 커진 판이 옆 탭 위에 온다
    for (i = 0; i < n; i++) {
      var r = tabRectAt(dock, i, tabs)
      rects.push(r)
      var sel = (tabs[i].id === activeId)
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, tabs[i], sel, false, dock.dir, dock.tabH)
    }
    if (hovIdx >= 0) {
      var hr = rects[hovIdx]
      drawSideTab(g, font, hr.x, hr.y, tabs[hovIdx], false, true, dock.dir, dock.tabH)
    }
    if (areas) {
      for (i = 0; i < n; i++) {
        if (tabs[i].id === activeId) continue
        var ar = rects[i]
        areas.push({ x: ar.x, y: ar.y, w: ar.w, h: ar.h, fn: makeTabClick(tabs[i].id) })
      }
    }
  }

  // ══════════════════════════════════════════════
  // 화면 전환 (v10 과 동일)
  // ══════════════════════════════════════════════
  function chat(text) {
    try {
      mc.player.displayClientMessage(Text.of(String(text)), false)
      return
    } catch (e) {}
    try { mc.gui.getChat().addMessage(Text.of(String(text))) } catch (e2) {}
  }

  function runCommand(cmd) {
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    try { if (global.UiLoading) global.UiLoading.beforeCommand(c) } catch (eUL) {}
    try { mc.player.connection.sendCommand(c); return true } catch (e) {}
    try { mc.player.connection.sendUnsignedCommand(c); return true } catch (e2) {}
    chat('[안내] /' + c + ' 명령을 실행하지 못했습니다.')
    return false
  }

  function openCharacterTab() {
    try {
      if (McInventoryScreen) {
        mc.setScreen(new McInventoryScreen(mc.player))
        return true
      }
    } catch (e) {}
    try { mc.setScreen(null) } catch (e2) {}
    return false
  }

  function openLifeTab() {
    try {
      try { if (global.UiLoading) global.UiLoading.beforeChannel('life:request_open') } catch (eUL) {}; mc.player.sendData('life:request_open', {})
      return true
    } catch (e) {}
    chat('[생활] 생활 화면을 열지 못했습니다. /생활 을 입력해 보세요.')
    return false
  }

  function openShopTab() {
    try {
      try { if (global.UiLoading) global.UiLoading.beforeChannel('shop:refresh') } catch (eUL) {}; mc.player.sendData('shop:refresh', {})
      return true
    } catch (e) {}
    return runCommand('상점')
  }

  // 새 탭 3개 — 상점 탭과 같은 runCommand 경로로 서버 명령을 실행한다
  function openAttendanceTab() {
    return runCommand('출석')
  }

  function openRankingTab() {
    return runCommand('랭킹')
  }

  function openTradeTab() {
    return runCommand('경매')
  }

  function openMailTab() {
    return runCommand('우편함')
  }

  function pressKeyByName(parts) {
    try {
      var KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping')
      var maps = mc.options.keyMappings
      var n = maps.length
      for (var i = 0; i < n; i++) {
        var k = maps[i]
        var nm = String(k.getName()).toLowerCase()
        var all = true
        for (var j = 0; j < parts.length; j++) {
          if (nm.indexOf(parts[j]) < 0) all = false
        }
        if (!all) continue
        var key = k.getKey()
        try {
          KeyMapping.click(key)
          return true
        } catch (e1) {
          try {
            KeyMapping.set(key, true)
            KeyMapping.set(key, false)
            return true
          } catch (e2) {}
        }
      }
    } catch (e) {}
    return false
  }

  // 지도는 이제 RRPG 대륙지도 하나로 통일 (2026-12-20 형락님 — "지도는 키면 대륙지도로 아예 바꿔버리고")
  //   RRPG_Map_Client_v1 이 채운 global.RRPGWorld.cli.open() 을 먼저 부르고, 없으면 /대륙지도 명령.
  function openMapTab() {
    try {
      var rw = global.RRPGWorld
      if (rw && rw.cli && typeof rw.cli.open === 'function') {
        if (rw.cli.open()) return true
      }
    } catch (eRW) {}
    return runCommand('대륙지도')
  }

  // 새 화면(능력치 · 도감 · 메뉴) — Menu_Client_v1 이 채운 global.MenuCore.cli.openTab
  function openMenuCoreTab(id) {
    try {
      var menuCore = global.MenuCore
      if (menuCore && menuCore.cli && typeof menuCore.cli.openTab === 'function') {
        if (menuCore.cli.openTab(id)) return true
      }
    } catch (eMC) {}
    if (id === 'menu') return runCommand('메뉴')
    return false
  }

  // 파티 탭 — 커스텀 파티 화면(Party_Client_v2)이 있으면 그것부터 연다.
  //   없을 때만 예전처럼 FTB Teams 기본 창(OpenGUIMessage)으로 물러난다.
  //   ⚠ client 스크립트는 global 에 새 키를 만들 수 없어서, startup 의 Party_Shared_v2 가
  //      담아 둔 global.PartyShared 의 cli 그릇을 본다(Party_Client_v2 가 거기에 넣는다).
  function openPartyTab() {
    try {
      var partyShared = global.PartyShared
      var pc = partyShared ? partyShared.cli : null
      if (pc && typeof pc.requestOpen === 'function') {
        if (pc.requestOpen()) return true
      }
    } catch (eP) {}
    try {
      var OpenGUIMessage = Java.loadClass('dev.ftb.mods.ftbteams.net.OpenGUIMessage')
      OpenGUIMessage.sendToServer()
      return true
    } catch (e) {}
    try { mc.setScreen(null) } catch (e2) {}
    if (pressKeyByName(['ftbteams'])) return true
    chat('[파티] 파티 화면을 열지 못했습니다. /파티 를 입력해 보세요.')
    return false
  }

  var returnWatch = { active: false, seenSub: false, ticks: 0 }

  function armReturnToChar() {
    returnWatch.active = true
    returnWatch.seenSub = false
    returnWatch.ticks = 0
  }

  function disarmReturnToChar() {
    returnWatch.active = false
    returnWatch.seenSub = false
    returnWatch.ticks = 0
  }

  // 전용 지도 창(Map_Client_v1)의 왼쪽 9탭이 이 파일의 탭 전환을 그대로 쓴다
  //   → startup Map_Shared_v1 이 담아 둔 global.MapCore.cli 그릇에 넣는다.
  try {
    var mapCoreBridge = global.MapCore
    if (mapCoreBridge && mapCoreBridge.cli) {
      mapCoreBridge.cli.tapTab = function (id) { return tapTab(id) }
    }
  } catch (eMapBridge) {
    console.error(logTag + '지도 탭 다리 연결 실패: ' + eMapBridge)
  }

  // 2026-12-28 — '낚시' 탭: 낚시 허브(판매·강화·파츠·도감 4탭)를 연다.
  //   Fishing_Client 가 채운 global.FishingCore.cli.openSell() 우선, 없으면 /물고기판매 명령 폴백.
  function openFishingTab() {
    try {
      var fc = global.FishingCore
      if (fc && fc.cli && typeof fc.cli.openSell === 'function') {
        if (fc.cli.openSell()) return true
      }
    } catch (eF0) {}
    return runCommand('물고기판매')
  }

  function tapTab(id) {
    // 월드별로 숨긴 탭은 클릭·외부 경로로도 열지 않는다(생활: 능력치·스킬 / 모험·보스: 상점)
    if (isTabHiddenNow(String(id || ''))) return false
    if (id === 'character') { disarmReturnToChar(); return openCharacterTab() }
    if (id === 'stats') { armReturnToChar(); return openMenuCoreTab('stats') }
    if (id === 'skill') { armReturnToChar(); return openMenuCoreTab('skill') }
    if (id === 'life') { armReturnToChar(); return openLifeTab() }
    if (id === 'adventureshop') { armReturnToChar(); return openMenuCoreTab('adventureshop') }
    if (id === 'shop') { armReturnToChar(); return openShopTab() }
    if (id === 'fishing') { armReturnToChar(); return openFishingTab() }
    if (id === 'party') { armReturnToChar(); return openPartyTab() }
    if (id === 'codex') { armReturnToChar(); return openMenuCoreTab('codex') }
    if (id === 'menu') { armReturnToChar(); return openMenuCoreTab('menu') }
    if (id === 'map') { armReturnToChar(); return openMapTab() }
    if (id === 'attendance') { armReturnToChar(); return openAttendanceTab() }
    if (id === 'ranking') { armReturnToChar(); return openRankingTab() }
    if (id === 'trade') { armReturnToChar(); return openTradeTab() }
    if (id === 'mail') { armReturnToChar(); return openMailTab() }
    return false
  }

  // ══════════════════════════════════════════════
  // 화면 판별
  // ══════════════════════════════════════════════
  var loggedInitOnce = false
  var loggedRenderOnce = false
  var loggedBgOnce = false
  var loggedScreens = {}

  // 로그 중복 제거용 키 — 화면 문자열에는 @해시·마우스 좌표가 붙어 매 틱 달라진다
  //   (2026-12-15: 이 줄이 틱마다 찍혀 client.log 를 덮어 [Chat] 진단이 묻혔다)
  function screenLogKey(cn) {
    var s = String(cn || '')
    var k = s.indexOf('ScreenWrapper(')
    if (k >= 0) {
      var j = s.indexOf('screen=')
      if (j >= 0) s = s.substring(j + 7)
    }
    var at = s.indexOf('@')
    if (at > 0) s = s.substring(0, at)
    var comma = s.indexOf(',')
    if (comma > 0) s = s.substring(0, comma)
    return s.replace(/\)$/, '')
  }

  function screenClassName(scr) {
    if (!scr) return ''
    try { return String(scr.getClass().getName()) } catch (e) {}
    try { return String(scr) } catch (e2) {}
    return ''
  }

  function isCuriosScreen(scr) {
    if (!scr) return false
    try { if (CuriosScreenCls && (scr instanceof CuriosScreenCls)) return true } catch (e1) {}
    return screenClassName(scr).indexOf('CuriosScreen') >= 0
  }

  // 크리에이티브 인벤토리 — 클래스 이름에도 'InventoryScreen' 이 들어 있어서 먼저 걸러야 한다
  function isCreativeScreen(scr) {
    if (!scr) return false
    try { if (McCreativeScreen && (scr instanceof McCreativeScreen)) return true } catch (e1) {}
    return screenClassName(scr).indexOf('CreativeModeInventoryScreen') >= 0
  }

  function isInventoryScreen(scr) {
    if (!scr) return false
    if (isCreativeScreen(scr)) return false
    try { if (McInventoryScreen && (scr instanceof McInventoryScreen)) return true } catch (e1) {}
    if (isCuriosScreen(scr)) return true
    var n = screenClassName(scr)
    if (n.indexOf('CreativeModeInventoryScreen') >= 0) return false
    return n.indexOf('InventoryScreen') >= 0 || n.indexOf('CuriosScreen') >= 0
  }

  function evScreen(event) {
    try { if (event && event.screen) return event.screen } catch (e) {}
    try { if (event && event.getScreen) return event.getScreen() } catch (e2) {}
    return (mc && mc.screen) ? mc.screen : null
  }

  function evGui(event) {
    try { if (event && event.guiGraphics) return event.guiGraphics } catch (e) {}
    try { if (event && event.getGuiGraphics) return event.getGuiGraphics() } catch (e2) {}
    return null
  }

  function evMouseX(event) {
    try { if (event && event.getMouseX) return Number(event.getMouseX()) } catch (e) {}
    try { return Number(event.mouseX) || 0 } catch (e2) {}
    return 0
  }

  function evMouseY(event) {
    try { if (event && event.getMouseY) return Number(event.getMouseY()) } catch (e) {}
    try { return Number(event.mouseY) || 0 } catch (e2) {}
    return 0
  }

  function invGeom(scr) {
    var w = 176
    var h = 166
    var left = 0
    var top = 0
    var sw = 0
    var sh = 0
    try { sw = Number(scr.width) } catch (e0) { sw = 0 }
    try { sh = Number(scr.height) } catch (e1) { sh = 0 }
    var got = false
    try {
      w = Number(scr.getXSize()) || 176
      h = Number(scr.getYSize()) || 166
      left = Number(scr.getGuiLeft())
      top = Number(scr.getGuiTop())
      got = !isNaN(left) && !isNaN(top)
    } catch (e2) { got = false }
    if (!got) {
      left = Math.floor((sw - w) / 2)
      top = Math.floor((sh - h) / 2)
    }
    return { left: left, top: top, w: w, h: h, sw: sw, sh: sh }
  }

  function playerName() {
    try { return String(mc.player.getName().getString()) } catch (e) {}
    try { return String(mc.player.username) } catch (e2) {}
    return ''
  }

  // ══════════════════════════════════════════════
  // 인벤토리 확장 창 — 바닐라 176x166 슬롯은 바깥 4면만 감싼다.
  //   v20.4 — 좌우 +6 · 위 +40 (머리띠 28 만) · 아래 +53 → 창 188 x 259 (정렬 캡슐 줄 제거로 v19.x 높이 회귀)
  //     · 위 띠 40: 머리띠 hy 2 → 6..33 · 카드(41) 위 7px.
  //     · 슬롯은 내리지 않는다 — 메인 9×3 136/154/172 · 핫바 192 · 소지품 카드 133..215.
  //   슬롯 이동이 실패한 폴백에서는 옛 위 +38 · 아래 +14 (창 188 x 218) 그대로 둔다.
  //   왼쪽 큰 탭 줄을 이 프레임에 맞춰 붙인다 (invDock — 프레임 위끝에 맞춰 시작).
  var INV_SIDE = 6
  var INV_TOP = 40
  var INV_BOT = 53
  var INV_H = 166 + INV_TOP + INV_BOT

  function invNeedH() {
    if (!invLayoutOk) return 166 + 38 + 14
    return 166 + INV_TOP + INV_BOT
  }

  function invFrameGeom(geo) {
    var topPad0 = invLayoutOk ? INV_TOP : 38
    var bot = invLayoutOk ? INV_BOT : 14
    var h = geo.h + topPad0 + bot
    var y = geo.top - topPad0
    if (geo.sh > 0) {
      // 작은 화면 — 프레임이 화면(위아래 2px 여백)을 넘지 않게 높이를 줄이고
      //   위치를 화면 안으로 당긴다. 바닐라 패널은 그대로 두고 위/아래 띠
      //   두께(topPad/botPad)만 줄어든다.
      var maxH = geo.sh - 4
      if (h > maxH) h = Math.max(geo.h + 52, maxH)
      if (y < 2) y = 2
      if (y + h > geo.sh - 2) y = Math.max(2, geo.sh - 2 - h)
    }
    return {
      x: geo.left - INV_SIDE,
      y: y,
      w: geo.w + INV_SIDE * 2,
      h: h,
      // 실제 위/아래 띠 두께 — 작은 화면에서 프레임이 당겨지면 INV_TOP/BOT 과 달라진다
      topPad: geo.top - y,
      botPad: y + h - (geo.top + geo.h)
    }
  }

  // 창 본체와 카드·홈은 drawInvWindow 가 한 번에 그린다 (v18).

  // 머리띠 세로 기준(hy) — 위 띠(topPad) 안에서 머리띠(문장·이름·프로필 > / 생활 Lv · 게이지)를 위아래 가운데.
  //   v20.2 — 위 띠에는 세그먼트가 없으므로 예전(1850746 이전)처럼 머리띠 하나만 가운데 둔다.
  //   머리띠 그림 = hy+4 .. hy+31 (28px)
  //   · topPad 40 (기본): hy 2 → 머리띠 6..33 · 카드 위 7px
  //   · topPad 34 (작은 화면 480×270 등): hy 0 → 머리띠 4..31 · 카드 위 3px
  function invHeadY(f) {
    var tp = Number(f && f.topPad) || 0
    return Math.max(0, Math.round((tp - 36) / 2))
  }

  // 머리띠 (v18) — ① 문장 · 이름 · 프로필 > ② 생활 Lv N · 진행 게이지
  function drawInvHeader(g, font, f, lx, ty, hov) {
    var total = barInfo ? (Number(barInfo.total) || 0) : 0
    var maxLv = S.SKILLS.length * S.MAX_LEVEL
    var pct = maxLv > 0 ? Math.round(total * 100 / maxLv) : 0
    var hy = invHeadY(f)
    var right = '프로필 >'
    var rx = f.x + f.w - 12 - font.width(right)
    txIcon(g, 'crest', f.x + 20, f.y + hy + 12, 16)
    drawStr(g, font, fitText(font, playerName(), Math.max(24, rx - 12 - (f.x + 36))),
      f.x + 36, f.y + hy + 8, TH.ink, false)
    drawStr(g, font, right, rx, f.y + hy + 8, hov ? TH.inkGold : TH.inkSoft, false)
    fillRect(g, rx - 7, f.y + hy + 6, 1, 12, (0x556E6654 | 0))
    var lvText = '생활 Lv ' + total
    drawStr(g, font, lvText, f.x + 12, f.y + hy + 23, TH.inkGold, false)
    var bx = Math.max(f.x + 84, f.x + 12 + font.width(lvText) + 8)
    if (bx > f.x + f.w - 46) bx = f.x + f.w - 46
    drawBar(g, bx, f.y + hy + 24, f.x + f.w - 12 - bx, 7, pct, 'gold')
  }

  // 탭 세로 위치 — 그리기와 클릭이 같은 값을 쓴다.
  //   위 6탭은 프레임 맨 위(14px)에서 시작 · '메뉴' 탭 1개만 프레임 맨 아래(14px)에 고정.
  //   프레임이 짧으면 위아래 여백을 먼저 4px 까지 줄이고, 그래도 안 들어가면
  //   간격·높이를 줄여(compact) 7탭이 모두 프레임 안에 들어오게 한다.
  function dockMetrics(sh) {
    var step = TAB_STEP
    var tabH = TAB_H
    var top = DOCK_TOP
    var bot = DOCK_BOTTOM
    // 현재 차원의 실제 탭 수(생활 7 · 모험/보스 8)로 줄 간격을 계산한다
    var rows = tabsNow().length
    if (!(rows > 0)) rows = TAB_ROWS
    // 전체 높이 = 위 여백 + (rows-2)*step + tabH(도감) + 최소 간격(TAB_GAP) + tabH(메뉴) + 아래 여백
    var need = top + (rows - 2) * step + tabH + TAB_GAP + tabH + bot
    if (sh > 0 && need > sh) {
      var over = need - sh
      var ct = Math.min(top - 4, Math.ceil(over / 2))
      var cb = Math.min(bot - 4, over - ct)
      top -= ct
      bot -= cb
      need = top + (rows - 2) * step + tabH + TAB_GAP + tabH + bot
    }
    if (sh > 0 && need > sh) {
      step = Math.floor((sh - top - bot + TAB_GAP) / rows)
      if (step < 20) step = 20
      tabH = Math.min(TAB_H, step - TAB_GAP)
      if (tabH < 12) tabH = 12
      need = top + (rows - 2) * step + tabH + TAB_GAP + tabH + bot
    }
    return { step: step, tabH: tabH, top: top, bot: bot, h: need }
  }

  // 인벤토리 사이드 독 — 폭 48 한 줄을 왼쪽에 먼저, 안 되면 오른쪽에 붙인다.
  function invDock(f, geo) {
    var sw = geo.sw
    var sh = geo.sh
    var m = dockMetrics(f.h)
    var y = f.y + m.top
    var menuY = f.y + f.h - m.bot - m.tabH
    if (sh > 0) {
      if (y < 2) y = 2
      if (menuY + m.tabH > sh - 2) menuY = sh - 2 - m.tabH
    }
    var x = f.x - TAB_STRIP_W
    if (x >= 2) return sideDock(x, y, 'left', m.tabH, menuY)
    // 오른쪽에 붙일 때는 제작 패널(프레임 오른쪽 +3..+99)을 건너뛰어 그 바깥에 붙인다
    var x2 = f.x + f.w + (invLayoutOk ? 102 : 0)
    if (!(sw > 0) || x2 + TAB_STRIP_W <= sw - 2) return sideDock(x2, y, 'right', m.tabH, menuY)
    // 양옆 다 좁다 — 화면 안에 들어가게만 당겨 왼쪽에 붙인다
    var lx = x
    if (sw > 0 && lx + TAB_STRIP_W > sw - 2) lx = sw - 2 - TAB_STRIP_W
    if (lx < 2) lx = 2
    return sideDock(lx, y, 'left', m.tabH, menuY)
  }

  // ── 인벤토리 정렬 버튼 (v17.13 → v20.4) — 돈 명판 오른쪽, 같은 행 ──
  //   돈 명판(x 8..96) 오른쪽: 정사각형 버튼 4개 16×16 · 간격 2 → x 100..170, y 118..134 (인벤토리 격자 오른쪽 끝과 맞춤).
  //   v20.4 — 형락님 "개수랑 종류 빼버리고" · "이름순하고 거기에 추가를해":
  //     [이름순 name] [등급순 grade] [레벨순 level] [합치기 merge] 4개 (개수 count · 종류 type 제거).
  //   실제 정렬은 서버(life:sort_inv)가 메인 인벤토리(9~35)만 한다 — 기존 name/merge 모드 그대로,
  //   등급순·레벨순은 v19.2 부터 서버에 있던 grade/level 모드를 그대로 쓴다.
  //   툴팁은 레퍼런스 사진처럼 다크 카드: 노란 제목 + 구분선 + 짧은 설명 2줄 (requestSortTip → flushPendingTip z=500).
  //   v20.5 SET B — 아이콘 색: 이름순 = Lucide 글리프 골드(#FFD66E) · 등급순/레벨순 = Lucide 글리프 베이지(#ECE2C4) ·
  //     합치기 = Shikashi auto_refresh 컬러 아이콘(colored · 틴트 없음). 호버한 버튼만 민트(chipMint · emeraldHi) 유지.
  var SORT_BTNS = [
    { mode: 'name', icon: 'sort_name', label: '이름순 정렬', tint: (0xFFFFD66E | 0), colored: false,
      title: '이름순 정렬',
      desc: ['이름 가나다순으로 정리합니다', '단축바 · 고정한 칸은 그대로 둡니다'] },
    { mode: 'grade', icon: 'sort_grade', label: '등급순 정렬', tint: (0xFFECE2C4 | 0), colored: false,
      title: '등급순 정렬',
      desc: ['장비 등급 · 강화가 높은 순으로 정리합니다', '일반 아이템은 뒤에 종류순으로 모입니다'] },
    { mode: 'level', icon: 'sort_level', label: '레벨순 정렬', tint: (0xFFECE2C4 | 0), colored: false,
      title: '레벨순 정렬',
      desc: ['필요 레벨이 높은 장비부터 정리합니다', '일반 아이템은 뒤에 종류순으로 모입니다'] },
    { mode: 'merge', icon: 'sort_merge', label: '같은 아이템 합치기', tint: (0xFFFFFFFF | 0), colored: true,
      title: '같은 아이템 합치기',
      desc: ['같은 아이템을 한 칸에 합칩니다', '칸 순서는 그대로 둡니다'] }
  ]
  var SORT_X = 100
  var SORT_Y = 118
  var SORT_SZ = 16
  var SORT_GAP = 2

  function sortBtnRect(geo, i) {
    return { x: geo.left + SORT_X + i * (SORT_SZ + SORT_GAP), y: geo.top + SORT_Y, w: SORT_SZ, h: SORT_SZ }
  }

  function makeSortClick(mode) {
    return function () {
      try { mc.player.sendData('life:sort_inv', { mode: String(mode) }) } catch (e) {
        chat('[정렬] 서버로 보내지 못했습니다: ' + e)
      }
    }
  }

  // 버튼 아이콘 — v18.5 부터 icons.png 의 컬러 아이콘(sort_*)을 쓰고, 아래는 폴백용 코드 픽셀.
  //   v20.4 — 등급순(메달) · 레벨순(상승 화살표) 폴백 글리프 추가 (개수·종류 글리프 제거).
  function drawSortIcon(g, mode, x, y, hov) {
    var col = hov ? TH.inkGold : TH.inkSoft
    if (mode === 'merge') {
      boxBorder(g, x + 2, y + 3, 5, 5, col)
      boxBorder(g, x + 9, y + 3, 5, 5, col)
      fillRect(g, x + 7, y + 9, 2, 2, col)
      boxBorder(g, x + 5, y + 11, 6, 4, col)
      return
    }
    if (mode === 'grade') {
      // 메달 — 위 둥근 메달 + 아래 두 리본
      boxBorder(g, x + 4, y + 2, 8, 7, col)
      fillRect(g, x + 6, y + 4, 4, 3, col)
      fillRect(g, x + 5, y + 9, 2, 3, col)
      fillRect(g, x + 9, y + 9, 2, 3, col)
      return
    }
    if (mode === 'level') {
      // 상승 화살표 — 위 화살촉 + 아래 받침 두 줄
      fillRect(g, x + 7, y + 2, 2, 4, col)
      fillRect(g, x + 6, y + 3, 4, 2, col)
      fillRect(g, x + 5, y + 4, 6, 2, col)
      fillRect(g, x + 7, y + 6, 2, 3, col)
      fillRect(g, x + 4, y + 10, 8, 1, col)
      fillRect(g, x + 4, y + 12, 8, 1, col)
      return
    }
    var lens = [4, 7, 10]
    for (var i = 0; i < 3; i++) {
      fillRect(g, x + 3, y + 3 + i * 4, lens[i], 2, col)
    }
    fillRect(g, x + 12, y + 3, 2, 2, TH.ruby)
  }

  function drawSortButtons(g, font, geo, mx, my, areas) {
    for (var i = 0; i < SORT_BTNS.length; i++) {
      var r = sortBtnRect(geo, i)
      var hov = hit(mx, my, r.x, r.y, r.w, r.h)
      if (!txNine(g, hov ? 'chipMint' : 'chipDark', r.x, r.y, r.w, r.h)) {
        fillRect(g, r.x, r.y, r.w, r.h, hov ? (0x2934D399 | 0) : (0x0EFFFFFF | 0))
        boxBorder(g, r.x, r.y, r.w, r.h, hov ? (0x9A6EE7B7 | 0) : (0x29FFFFFF | 0))
      }
      var sb = SORT_BTNS[i]
      var iconCol = sb.colored ? (0xFFFFFFFF | 0) : (hov ? TH.emeraldHi : sb.tint)
      var iconAm = sb.colored ? 1 : (hov ? 1 : 0.92)
      if (!txIcon(g, SORT_BTNS[i].icon, r.x + r.w / 2, r.y + r.h / 2, 12, iconCol, iconAm)) {
        drawSortIcon(g, SORT_BTNS[i].mode, r.x, r.y, hov)
      }
      if (areas) areas.push({ x: r.x, y: r.y, w: r.w, h: r.h, fn: makeSortClick(SORT_BTNS[i].mode) })
    }
  }

  // ── 커스텀 툴팁 대기열 (v18.6) ─────────────────────────────────
  //   배경(Background)에서 바로 그리거나 낮은 z 로 그리면 바닐라 InventoryScreen 이 그리는
  //   3D 캐릭터 모델(깊이 버퍼 z≈100~150 + Depth Test) 뒤에 묻힌다.
  //   그래서 Life 가 직접 그리는 툴팁(정렬·장신구 칸)은 그리는 대신 여기에 '요청'만 담아 두고,
  //   화면이 모두 끝난 ScreenEvent$Render$Post 끝(flushPendingTip)에서 z=500 · Depth Test 끔
  //   으로 한 번에 그린다. pendingTip 은 매 프레임 처음(Background)과 끝(Post)에서 비운다.
  var pendingTip = null

  function clearPendingTip() { pendingTip = null }

  function requestLineTip(mx, my, sw, sh, lines) {
    if (!lines || !lines.length) return
    pendingTip = { kind: 'lines', mx: mx, my: my, sw: sw, sh: sh, lines: lines, at: Date.now() }
  }

  function requestSortTip(geo, mx, my) {
    for (var i = 0; i < SORT_BTNS.length; i++) {
      var r = sortBtnRect(geo, i)
      if (!hit(mx, my, r.x, r.y, r.w, r.h)) continue
      var b = SORT_BTNS[i]
      // v20.4 — 레퍼런스 사진의 다크 툴팁 카드: 노란 제목 + 가는 구분선 + 짧은 설명 2줄
      var lines = [{ text: b.title, color: TH.inkGold }, { divider: true }]
      for (var d = 0; d < b.desc.length; d++) {
        lines.push({ text: b.desc[d], color: d === 0 ? TH.ink : TH.inkSoft })
      }
      requestLineTip(mx, my, geo.sw, geo.sh, lines)
      return
    }
  }

  // ScreenEvent$Render$Post 끝에서 대기 중인 툴팁 하나를 최상단에 그리고 비운다
  function flushPendingTip(g) {
    var tip = pendingTip
    pendingTip = null
    if (!tip || !g) return
    if (tip.at && Date.now() - tip.at > 1000) return
    var font = mc.font
    var st = beginTopTip(g)
    try {
      drawTooltipBox(g, font, tip.mx, tip.my, tip.sw, tip.sh, tip.lines)
    } finally {
      endTopTip(g, st)
    }
  }

  // ══════════════════════════════════════════════
  // 인벤토리 창 (v18 · 밝은 프로스티드 유리)
  //   ContainerScreenEvent$Render$Background 에서 그린다 — 바닐라 판(renderBg) 뒤,
  //   슬롯 아이템·아이템 툴팁 앞. 그래서 카드와 슬롯 홈이 아이템 '아래'에 깔린다.
  //   (ScreenEvent$Render$Post 에서 채우면 아이템과 그 툴팁을 덮는다 — v17 의 문제)
  //   z 는 올리지 않는다: Tooltip_Client_v1 의 RPG 카드(CARD_Z 800)가 늘 위에 온다.
  // ══════════════════════════════════════════════
  // v20.4 — 창 전체를 Depth Test 를 끈 상태로 그린다.
  //   바닐라 InventoryScreen.renderBg 가 먼저 그린 3D 캐릭터는 깊이 버퍼 z≈50~90 에 기록돼 있어
  //   z=0 인 우리 창·cardHi 가 그 실루엣에서 깊이 테스트에 졌다 (G1 반투명 커버로 바꾸면서
  //   바닐라 캐릭터가 그대로 비쳐 «캐릭터 2개» 로 보인 원인). 창을 그리는 동안만 Depth Test 를 끄고
  //   cardHi 아래에 불투명 스모크 판(coverVanillaPreview)을 깔아 바닐라 색을 덮은 뒤 finally 로 복구한다.
  function drawInvWindow(g, scr, mx, my, areas) {
    var font = mc.font
    applyInvLayout(scr)
    var geo = invGeom(scr)
    var f = invFrameGeom(geo)
    var lx = Math.round(geo.left)
    var ty = Math.round(geo.top)
    var depthOff = false
    if (RenderSysCls) {
      try { RenderSysCls.disableDepthTest(); depthOff = true } catch (eDO) { depthOff = false }
    }
    try {
      drawInvWindowBody(g, scr, font, geo, f, lx, ty, mx, my, areas)
    } finally {
      if (depthOff && RenderSysCls) { try { RenderSysCls.enableDepthTest() } catch (eDE) {} }
    }
  }

  // v20.4 — 바닐라 InventoryScreen 미리보기 지우개 (drawInvWindow 안 · Depth Test 꺼진 상태)
  //   바닐라 renderBg 는 renderEntityInInventoryFollowsMouse(left+26, top+8, left+75, top+78, 30, …) 로
  //   작은 3D 캐릭터를 먼저 그린다 — 몸 54px(x≈35..66 · y 16..70) · EpicFight 단검 끝은 x≈31 까지,
  //   깊이 버퍼 z≈50~90. 그 실루엣을 모두 포함하는 판을 불투명 스모크 0xFF0A0D12 로 깔아 색을 덮는다.
  //   (겹겹이 쌓는 페더도 안쪽 코어는 alpha 1.0 이라 바닐라 캐릭터가 1픽셀도 비치지 않는다)
  //   바깥(옅음) → 안쪽(짙음): 오른쪽은 x86→108 · 아래는 y82→101 · 위는 y8→4 로 부드럽게 식는다.
  //   cardHi 유리는 이 판 위에 그대로 그려져 G1 «유리 속 유리» 톤이 유지되고, 카드 오른쪽·아래의
  //   나머지 부분은 지금처럼 유리로 세계가 비친다.
  function coverVanillaPreview(g, lx, ty) {
    fillRect(g, lx + 25, ty + 4, 83, 97, (0x1A0A0D13 | 0))
    fillRect(g, lx + 25, ty + 4, 80, 93, (0x2E0A0D13 | 0))
    fillRect(g, lx + 25, ty + 5, 77, 89, (0x470A0D13 | 0))
    fillRect(g, lx + 25, ty + 6, 73, 85, (0x660A0D13 | 0))
    fillRect(g, lx + 25, ty + 7, 69, 81, (0x8C0A0D13 | 0))
    fillRect(g, lx + 25, ty + 8, 64, 77, (0xB80A0D13 | 0))
    fillRect(g, lx + 25, ty + 8, 61, 74, (0xFF0A0D12 | 0))
  }

  function drawInvWindowBody(g, scr, font, geo, f, lx, ty, mx, my, areas) {
    // 창 — 옵시디언 유리 + 1px 흰 하이라이트 보더 (life_glass/win9)
    if (!txNine(g, 'win9', f.x, f.y, f.w, f.h)) {
      fillRect(g, f.x, f.y, f.w, f.h, TH.wood)
      boxBorder(g, f.x, f.y, f.w, f.h, TH.paperEdge)
    }

    // v20.4 — cardHi 유리 아래에 바닐라 캐릭터 지우개(불투명 스모크 판)를 먼저 깐다 (win9 위 · 카드 아래)
    coverVanillaPreview(g, lx, ty)

    // 머리띠 — 문장 · 이름 · 프로필 > / 생활 Lv · 게이지 (v20.2: 위 띠에는 머리띠만 — 세그먼트 없음)
    drawInvHeader(g, font, f, lx, ty, hit(mx, my, f.x, f.y, f.w, Math.min(f.topPad, invHeadY(f) + 33)))

    // 안쪽 카드 3장 — 갑옷(card) / 캐릭터(cardHi: 유리 속 유리 — 아래 깐 스모크 판이 바닐라 캐릭터를 덮는다) / 장신구(card)
    if (!txNine(g, 'card', lx + CARD_ARMOR.x, ty + CARD_ARMOR.y, CARD_ARMOR.w, CARD_ARMOR.h)) {
      fillRect(g, lx + CARD_ARMOR.x, ty + CARD_ARMOR.y, CARD_ARMOR.w, CARD_ARMOR.h, TH.paper)
      boxBorder(g, lx + CARD_ARMOR.x, ty + CARD_ARMOR.y, CARD_ARMOR.w, CARD_ARMOR.h, TH.paperEdge)
    }
    if (!txNine(g, 'cardHi', lx + CARD_CHAR.x, ty + CARD_CHAR.y, CARD_CHAR.w, CARD_CHAR.h)) {
      fillRect(g, lx + CARD_CHAR.x, ty + CARD_CHAR.y, CARD_CHAR.w, CARD_CHAR.h, TH.paperDk)
      boxBorder(g, lx + CARD_CHAR.x, ty + CARD_CHAR.y, CARD_CHAR.w, CARD_CHAR.h, TH.paperEdge)
    }
    if (!txNine(g, 'card', lx + CARD_JEWEL.x, ty + CARD_JEWEL.y, CARD_JEWEL.w, CARD_JEWEL.h)) {
      fillRect(g, lx + CARD_JEWEL.x, ty + CARD_JEWEL.y, CARD_JEWEL.w, CARD_JEWEL.h, TH.paper)
      boxBorder(g, lx + CARD_JEWEL.x, ty + CARD_JEWEL.y, CARD_JEWEL.w, CARD_JEWEL.h, TH.paperEdge)
    }

    // 소지품 카드 — 9x3 + 핫바를 한 덩어리로 묶는다 (홈보다 먼저 깔아야 아래에 온다)
    //   v20.4: 정렬 캡슐 줄 제거로 133..215 (82) — 메인 136/154/172 · 핫바 192..208 · 아래 6px 여유.
    if (!txNine(g, 'card', lx + 2, ty + 133, 172, 82)) {
      fillRect(g, lx + 2, ty + 133, 172, 82, TH.paper)
      boxBorder(g, lx + 2, ty + 133, 172, 82, TH.paperEdge)
    }

    // 슬롯 홈 — 메뉴의 실제 좌표에서 1px 바깥 18x18 (갑옷 · 메인 9x3 · 핫바)
    var cells = slotCells(scr)
    var craft = []
    var i
    for (i = 0; i < cells.length; i++) {
      var c = cells[i]
      if (c.idx >= 0 && c.idx <= 4) { craft.push(c); continue }
      var wkey = (c.idx >= 36 && c.idx <= 44) ? 'slotHot' : 'slot'
      txNine(g, wkey, lx + c.x - 1, ty + c.y - 1, 18, 18)
    }

    // 갑옷·보조손 빈 칸 표식 (아이콘) — 슬롯이 실제로 비어 있을 때(!slot.hasItem())만 그린다.
    //   아이템이 있으면 실루엣이 삐져나오지 않게 어떤 오류에서도 빈 칸으로 단정하지 않는다.
    //   (바닐라 empty_armor_slot_* 스프라이트는 투명으로 덮어 둬 바닐라 아이콘과 겹치지 않는다)
    var menu = null
    try { menu = scr.getMenu() } catch (eM) { menu = null }
    for (i = 0; i < ARMOR_COL.length; i++) {
      var ac = ARMOR_COL[i]
      var slot = null
      var empty = false
      try { slot = menu.slots.get(ac.idx) } catch (eSlot) { slot = null }
      if (slot) {
        try {
          empty = !slot.hasItem()
        } catch (eHas) {
          try {
            var st = slot.getItem()
            empty = !st || (typeof st.isEmpty === 'function' && st.isEmpty())
          } catch (eS) { empty = false }
        }
      }
      // v20.5 SET B — Shikashi 빈 갑옷 5종 실루엣(투구 · 갑옷 · 바지 · 신발 · 방패) — 어두운 톤을 텍스처에 구워 둠(틴트 없음)
      if (empty) txIcon(g, ac.glyph, lx + 16, ty + ac.y + 8, 16, (0xFFFFFFFF | 0), 1)
    }

    // 캐릭터 미리보기는 Post 에서 그린다 — 바닐라 미리보기가 Background 뒤에 그려지고
    // 깊이 버퍼에도 앞에 기록돼 카드(z=0)로 가려지지 않기 때문 (drawCharPreview 참고)

    // 장신구 칸 + 아이템
    var dock = invDock(f, geo)
    if (!isCuriosScreen(scr)) {
      var jl = jewelLayout(f, geo, dock.dir === 'right')
      drawJewelPanel(g, font, jl, mx, my, null)
    }

    // 보유 금액 — 인벤토리 위 행 왼쪽 / 정렬 버튼 — 명판 오른쪽 같은 행
    drawInventoryMoney(g, font, geo)
    drawSortButtons(g, font, geo, mx, my, areas)
    // v20.4 — [기본정렬 | 등급순 | 레벨순] 캡슐 세그먼트 줄 삭제 (1~2번 버튼으로 통합 — drawSortButtons)

    // 제작 날개 — 창 오른쪽 바깥 아래
    drawCraftPanel(g, font, geo, craft)

    // 사이드 독
    drawTabStrip(g, font, dock, 'character', mx, my, areas)
  }

  // 아이템 위에 와야 하는 것 (ScreenEvent$Render$Post) — 캐릭터 미리보기 + 커스텀 툴팁 대기열
  //   커스텀 툴팁은 flushPendingTip 이 z=500 · Depth Test 끔 으로 맨 마지막에 그린다.
  var bgFiredOnce = false

  // 안전망 — ContainerScreenEvent$Render$Background 가 한 번도 안 불리면(다른 모드가 가로채는 등)
  //   Post 에서라도 창을 그려 화면이 비지 않게 한다 (아이템 위에 그려지므로 임시 조치).
  function drawWindowFallback(g, scr, mx, my) {
    if (bgFiredOnce) return false
    console.error(logTag + 'ContainerScreenEvent$Render$Background 가 불리지 않아 Post 로 대체합니다')
    drawInvWindow(g, scr, mx, my, null)
    return true
  }

  // 캐릭터 미리보기 (Post) — 우리 캐릭터 하나만 z=150(pose 100+내부 50)에 그린다.
  //   v20.4 — 바닐라 캐릭터를 색으로 덮는 일은 Background 의 coverVanillaPreview(불투명 스모크 판 ·
  //   Depth Test 끔)가 cardHi 아래에서 끝낸다. 여기 z=120 의 7겹 페더는 바닐라를 가리는 덮개가 아니라
  //   G1 «유리 속 유리» 의 어두운 웰(안쪽으로 갈수록 짙어지는 비네트) 그림이다 — 카드 유리 위에 얹혀
  //   시안 그대로의 톤을 만든다. 툴팁(z=500)은 그대로 맨 위.
  function drawCharPreview(g, scr, mx, my) {
    if (!InvScreenCls || !mc.player) return
    var geo = invGeom(scr)
    var lx = Math.round(geo.left)
    var ty = Math.round(geo.top)
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, 120)
    } catch (eZ) {
      if (pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      pushed = false
    }
    try {
      // v20.3 G1 «유리 속 유리» — 7겹 페더 스모크 웰(옅음→짙음 · 1px 씩 안쪽).
      //   v20.4: 바닐라 캐릭터는 Background 의 불투명 판이 이미 지운다 — 이 페더는 G1 톤(어두운 웰)용.
      fillRect(g, lx + 35, ty + 6, 46, 87, (0x240A0D13 | 0))
      fillRect(g, lx + 36, ty + 7, 44, 85, (0x330A0D13 | 0))
      fillRect(g, lx + 37, ty + 8, 42, 83, (0x470A0D13 | 0))
      fillRect(g, lx + 38, ty + 9, 40, 81, (0x610A0D13 | 0))
      fillRect(g, lx + 39, ty + 10, 38, 79, (0x800A0D13 | 0))
      fillRect(g, lx + 40, ty + 11, 36, 77, (0xA30E121A | 0))
      fillRect(g, lx + 41, ty + 12, 34, 75, (0xCC0E121A | 0))
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
    pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, 100)
    } catch (eZ3) {
      if (pushed) { try { g.pose().popPose() } catch (eZ4) {} }
      pushed = false
    }
    try {
      InvScreenCls.renderEntityInInventoryFollowsMouse(g,
        lx + 37, ty + 8, lx + 89, ty + 100, 36, 0.0625, mx, my, mc.player)
    } catch (eEnt) {
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP2) {} }
    }
  }

  // 장신구 칸 툴팁 — 바로 그리지 않고 대기열(pendingTip)에 담는다.
  //   flushPendingTip 이 ScreenEvent$Render$Post 끝에서 z=500 · Depth Test 끔 으로 그린다.
  function requestInvTooltips(scr, mx, my) {
    if (isCuriosScreen(scr)) return
    var font = mc.font
    var geo = invGeom(scr)
    var f = invFrameGeom(geo)
    var dock = invDock(f, geo)
    var jl = jewelLayout(f, geo, dock.dir === 'right')
    if (!jl || !jl.visible) return
    var list = curioCellList()
    var tip = null
    var i
    for (i = 0; i < list.length; i++) {
      var sx = jewelCellX(jl, i % jl.cols)
      var sy = jewelCellY(jl, Math.floor(i / jl.cols))
      if (hit(mx, my, sx, sy, jl.cell, jl.cell)) { tip = list[i]; break }
    }
    if (!tip) return
    var lines = []
    lines.push({ text: curioLabel(tip.type) + (tip.idx > 0 ? ' ' + (tip.idx + 1) : ''), color: TH.inkGold })
    if (tip.locked) {
      lines.push({ text: '이 장신구 칸이 없습니다', color: TH.inkSoft })
      lines.push({ text: '눌러서 Curios 화면 열기', color: TH.inkSoft })
    } else if (tip.stack) {
      var nm = ''
      try { nm = String(tip.stack.getHoverName().getString()) } catch (eN) { nm = '' }
      if (nm) lines.push({ text: fitText(font, nm, 150), color: TH.ink })
      lines.push({ text: '빈 손으로 누르면 꺼냅니다', color: TH.inkSoft })
    } else {
      lines.push({ text: '아이템을 들고 누르면 장착합니다', color: TH.inkSoft })
    }
    requestLineTip(mx, my, geo.sw, geo.sh, lines)
  }

  function openProfile() {
    armReturnToChar()
    runCommand('프로필')
  }

  var barInfo = null
  var barRequestAt = 0

  function requestBarInfo() {
    var now = Date.now()
    if (now - barRequestAt < 4000) return
    barRequestAt = now
    try { mc.player.sendData('life:bar', {}) } catch (e) {}
  }

  // 인벤토리 클릭 판정 — 먼저 그려 둔 영역(areas)을 뒤에서부터 검사
  function invAreas(scr) {
    applyInvLayout(scr)
    var geo = invGeom(scr)
    var f = invFrameGeom(geo)
    var out = []
    var dock = invDock(f, geo)
    var tabsA = tabsNow()
    for (var i = 0; i < tabsA.length; i++) {
      var t = tabsA[i]
      if (t.id === 'character') continue
      var tr = tabRectAt(dock, i, tabsA)
      out.push({ x: tr.x, y: tr.y, w: tr.w, h: tr.h, fn: makeTabClick(t.id) })
    }
    out.push({ x: f.x + Math.round(f.w / 2), y: f.y, w: Math.round(f.w / 2), h: f.topPad, fn: profileClick })
    if (invLayoutOk) {
      for (var si2 = 0; si2 < SORT_BTNS.length; si2++) {
        var sr = sortBtnRect(geo, si2)
        out.push({ x: sr.x, y: sr.y, w: sr.w, h: sr.h, fn: makeSortClick(SORT_BTNS[si2].mode) })
      }
    }
    if (!isCuriosScreen(scr)) {
      var jl = jewelLayout(f, geo, dock.dir === 'right')
      if (jl.visible) {
        // 판 바탕(제목 띠·빈 곳)을 누르면 Curios 화면 — 칸 클릭보다 먼저 넣어 뒤에서 검사된다
        out.push({ x: jl.x, y: jl.y, w: jl.w, h: jl.h, fn: curioOpenClick })
        var cells = curioCellList()
        var c
        for (c = 0; c < cells.length; c++) {
          out.push({
            x: jewelCellX(jl, c % jl.cols),
            y: jewelCellY(jl, Math.floor(c / jl.cols)),
            w: jl.cell,
            h: jl.cell,
            fn: makeCurioClick(cells[c])
          })
        }
      }
    }
    return out
  }

  // 바닐라가 그리는 '제작' 이름표를 화면 밖으로 밀어 숨긴다 — 우리가 제작 날개에 직접 쓴다
  function hideVanillaLabels(scr) {
    try {
      if (Number(scr.titleLabelX) !== -4000) {
        scr.titleLabelX = -4000
        scr.titleLabelY = -4000
      }
    } catch (e) {}
  }

  function hideRecipeBookButton(scr) {
    try {
      // 위치로 찾지 않는다 — 작은 화면에서 shiftInvUpIfNeeded 가 topPos 를 밀면
      // 버튼 실제 좌표와 어긋나 숨기기가 빗나가고 장신구 칸 위에 '제작법 보기'
      // 툴팁이 남았다. 인벤토리 화면의 20x18 위젯은 레시피북 버튼뿐이라 전부 숨긴다
      // (조합대 쪽 RecipeBookHide_Client_v1 과 같은 방식).
      var lists = []
      try { if (scr.renderables) lists.push(scr.renderables) } catch (e0) {}
      try { if (typeof scr.children === 'function') lists.push(scr.children()) } catch (e1) {}
      for (var l = 0; l < lists.length; l++) {
        var list = lists[l]
        if (!list || typeof list.size !== 'function') continue
        for (var i = 0; i < list.size(); i++) {
          var w = null
          try { w = list.get(i) } catch (e2) { w = null }
          if (!w) continue
          var ww = Number(typeof w.getWidth === 'function' ? w.getWidth() : w.width)
          var wh = Number(typeof w.getHeight === 'function' ? w.getHeight() : w.height)
          if (ww !== 20 || wh !== 18) continue
          // visible 만 끄면 '제작법 보기' 툴팁이 남을 수 있어 툴팁부터 지우고 화면 밖으로 민다
          try { w.setTooltip(null) } catch (eT) {}
          w.visible = false
          w.active = false
          try { w.setX(-1000) } catch (eX) { try { w.x = -1000 } catch (eX2) {} }
          try { w.setY(-1000) } catch (eY) { try { w.y = -1000 } catch (eY2) {} }
        }
      }
    } catch (e) {}
  }

  // Curios 가 플레이어 칸 옆에 붙이는 작은 단추를 숨긴다 — 우리 장신구 패널이 그 역할을 한다
  //   (패널 바탕·⌛ 화살표를 누르면 Curios 화면이 열리고, 기본 단축키 C 도 그대로 쓸 수 있다)
  function hideCuriosButton(scr) {
    if (!CuriosButtonCls) return
    var lists = []
    try { if (scr.renderables) lists.push(scr.renderables) } catch (e0) {}
    try { if (typeof scr.children === 'function') lists.push(scr.children()) } catch (e1) {}
    for (var l = 0; l < lists.length; l++) {
      var list = lists[l]
      if (!list || typeof list.size !== 'function') continue
      for (var i = 0; i < list.size(); i++) {
        var w = null
        try { w = list.get(i) } catch (e2) { w = null }
        if (!w) continue
        try {
          if (w instanceof CuriosButtonCls) {
            w.visible = false
            w.active = false
          }
        } catch (e3) {}
      }
    }
  }

  // ══════════════════════════════════════════════
  // 생활 수첩
  // ══════════════════════════════════════════════
  var BOOK_W = 520
  var BOOK_H = 302
  var lastSkill = 'farming'

  // 수첩 + 사이드 독을 한 덩어리로 보고 화면에 맞춘다.
  //   화면이 작으면(예: GUI 배율 4 → 480x270) 통째로 줄여서라도 화면 밖으로 나가지 않게 한다.
  var LZ = { k: 1, ox: 0, oy: 0, w: 0, h: 0 }

  function lifeLayout(sw, sh) {
    var totalW = TAB_STRIP_W + BOOK_W
    var k = 1
    var availW = sw - 6
    var availH = sh - 4
    // 수첩 아래에 붙는 보유 금액 판(MONEY_H + 4px 여백) 자리까지 한 덩어리로 계산한다
    var blockH = BOOK_H + MONEY_H + 4
    if (totalW > availW || blockH > availH) {
      k = Math.min(availW / totalW, availH / blockH)
      if (k < 0.5) k = 0.5
    }
    LZ.k = k
    LZ.w = totalW * k
    LZ.h = BOOK_H * k
    LZ.ox = Math.round((sw - LZ.w) / 2 + TAB_STRIP_W * k)
    LZ.oy = Math.round((sh - LZ.h) / 2)
    // 금액 판이 수첩·닫기 단추를 덮지 않도록 아래 자리를 비워 둔다
    var band = (MONEY_H + 4) * k
    var maxOy = sh - 2 - band - LZ.h
    if (LZ.oy > maxOy) LZ.oy = Math.max(2, Math.round(maxOy))
    return LZ
  }

  function nodePos(i, cx, cy, r) {
    var deg = 225 - i * (282 / 9)
    var rad = deg * Math.PI / 180
    return { x: Math.round(cx + r * Math.cos(rad)), y: Math.round(cy - r * Math.sin(rad)) }
  }

  function openLifeScreen(data) {
    var skills = S.parseSkills(nbtStr(data, 'levelsText'))
    var statusMsg = nbtStr(data, 'statusMsg')
    var clickAreas = []
    var selected = lastSkill
    if (!S.skillById(selected)) selected = 'farming'
    // 금액은 life:open 에 같이 실려 온다 (-1 = 모름, setMoney 가 옛 값 만료를 처리한다)
    setMoney(nbtNum(data, 'money', -1))

    function currentOf(id) {
      var c = skills[id]
      if (!c) return { level: 1, xp: 0 }
      return c
    }

    function makeSkillSelect(id) {
      return function () {
        selected = id
        lastSkill = id
      }
    }

    // ── 생활 카드 2열×5행 (115×40) ─────────────────
    //   10종이 모두 들어가면서 카드가 좁아지지 않게 왼쪽 면을 꽉 채운다.
    //   카드 안: 아이콘 + 이름 / 퍼센트 · 둘째 줄 Lv.N 등급 · 아래 게이지
    function drawCard(g, font, x, y, w, h, on, hov) {
      if (on) txGlow(g, x + w / 2, y + h / 2, w + 24, 52, 211, 153, 0.20)
      fillRect(g, x + 1, y + 2, w, h, (0x55040608 | 0))
      var key = on ? 'cardSel' : (hov ? 'cardHov' : 'card')
      var okCard = txNine(g, key, x, y, w, h)
      if (!okCard) {
        vgrad(g, x, y, w, h, on ? (0xFF10221E | 0) : (0xFF161B25 | 0), on ? (0xFF0C1715 | 0) : (0xFF0E1118 | 0))
        boxBorder(g, x, y, w, h, on ? TH.emeraldHi : (hov ? TH.brassHi : TH.paperEdge))
      }
      if (on) {
        // v20.3 G1 — 선택 카드도 좌측 3px 민트 강조 바(외곽선 테두리 없음)
        fillRect(g, x + 3, y + 5, 3, h - 10, TH.emeraldHi)
        fillRect(g, x + 3, y + 5, 1, h - 10, (0x66FFFFFF | 0))
      }
    }

    function drawCards(g, font, px, py, mx, my) {
      var cols = 2
      var cw = 115
      var ch = 40
      var gapX = 4
      var gapY = 3
      var startX = px + 22
      var startY = py + 26
      for (var i = 0; i < S.SKILLS.length; i++) {
        var sk = S.SKILLS[i]
        var col = i % cols
        var row = Math.floor(i / cols)
        var x = startX + col * (cw + gapX)
        var y = startY + row * (ch + gapY)
        var cur = currentOf(sk.id)
        var on = (sk.id === selected)
        var hov = hit(mx, my, x, y, cw, ch)
        drawCard(g, font, x, y, cw, ch, on, hov)
        // 아이콘
        drawItemAt(g, sk.icon, x + 7, y + 5)
        // 이름
        drawStr(g, font, sk.name, x + 26, y + 4, on ? TH.inkGold : TH.ink, false)
        // 퍼센트 (오른쪽 위) — 최고 단계면 'MAX'
        var pct = S.percentOf(sk.id, cur.level, cur.xp)
        var pctText = cur.level >= S.MAX_LEVEL ? 'MAX' : (pct + '%')
        var pctCol = cur.level >= S.MAX_LEVEL ? TH.emerald : (on ? TH.inkGold : TH.inkSoft)
        drawRightStr(g, font, pctText, x + cw - 6, y + 4, pctCol, false)
        // 단계 + 등급 이름
        var lvText = 'Lv.' + cur.level + ' ' + S.levelName(cur.level)
        drawStr(g, font, fitText(font, lvText, cw - 32), x + 26, y + 16, on ? TH.ink : TH.inkSoft, false)
        // 게이지
        drawBar(g, x + 6, y + ch - 11, cw - 12, 6, pct, cur.level >= S.MAX_LEVEL ? 'green' : 'gold')
        clickAreas.push({ x: x, y: y, w: cw, h: ch, fn: makeSkillSelect(sk.id) })
      }
    }

    // ── 10등급 가로 노선 (5단계씩 10칸, 카드 아래 왼쪽 면 하단) ─────
    function drawTiers(g, font, px, py, mx, my) {
      var cur = currentOf(selected)
      var x0 = px + 26
      var y0 = py + 256
      var step = 23
      var NT = S.TIER_COUNT
      var tier = S.tierOf(cur.level)
      // 라벨 줄
      drawStr(g, font, '등급', px + 22, y0 - 11, TH.inkSoft, false)
      drawRightStr(g, font, tier + ' / ' + NT + '등급', px + 256, y0 - 11,
        TH.inkGold, false)
      // 연결선 — 다음 등급 첫 단계까지 왔으면 진한 선
      for (var i = 0; i < NT - 1; i++) {
        var ax = x0 + i * step + 9
        var bx = x0 + (i + 1) * step + 9
        var cy = y0 + 9
        var passed = cur.level >= S.tierRange(i + 2).from
        drawLine(g, ax, cy, bx, cy, passed ? (0xB3F0C878 | 0) : (0x24FFFFFF | 0), 2)
      }
      // 노드 1~10
      for (var n = 0; n < NT; n++) {
        var nx = x0 + n * step
        var ny = y0
        var range = S.tierRange(n + 1)
        var done = cur.level > range.to
        var on = (tier === n + 1)
        var nkey = on ? 'nodeOn' : (done ? 'nodeDone' : 'nodeOff')
        if (on) txGlow(g, nx + 9, ny + 9, 36, 240, 200, 120, 0.42)
        if (!txSprite(g, nkey, nx, ny, 18, 18)) {
          fillCircle(g, nx + 9, ny + 9, 8, on ? TH.gold : (done ? TH.emerald : TH.paperEdge), 1)
          fillCircle(g, nx + 9, ny + 9, 6, (0xFF0E1118 | 0), 1)
        }
        drawCenterStr(g, font, String(n + 1), nx + 9, ny + 5,
          on ? (0xFFFFE4A5 | 0) : (done ? TH.emeraldHi : TH.inkFaint), false)
      }
    }

    // ── 오른쪽 상세 ─────────────────────────────────────────
    // bx,by,bw,bh — 화면을 수첩 좌표계로 옮긴 경계 (v20: 툴팁이 축소 배율에서도 화면 밖으로 나가지 않게)
    function drawDetail(g, font, px, py, mx, my, sw, sh, bx, by, bw, bh) {
      var sk = S.skillById(selected)
      var cur = currentOf(selected)
      var x = px + 276
      var w = 224
      var y = py + 25
      var maxLevel = S.MAX_LEVEL
      var need = cur.level >= maxLevel ? 0 : S.needFor(selected, cur.level)
      var left = need > 0 ? Math.max(0, need - cur.xp) : 0

      // ① 선택한 생활 — 아이콘 · 이름 · Lv.N / 50 등급
      drawItemAt(g, sk.icon, x, y - 1)
      drawStr(g, font, sk.name, x + 20, y, TH.ink, false)
      var lvHead = 'Lv.' + cur.level + ' / ' + maxLevel + ' ' + S.levelName(cur.level)
      drawRightStr(g, font, fitText(font, lvHead, w - 72), x + w - 2, y, TH.inkGold, false)
      y += 13

      // ② 지금 할 일 (판매 보너스는 스킬별이 아니라 상단 요약의 총합 기준 한 곳으로 통합 — v19.1)
      drawDivider(g, x, y + 3, w - 4)
      y += 9

      // ③ 지금 할 일
      drawStr(g, font, '지금 할 일', x, y, TH.ink, false)
      var rightText
      if (cur.level >= maxLevel) rightText = '최고 단계'
      else rightText = S.fmt(cur.xp) + ' / ' + S.fmt(need)
      drawRightStr(g, font, rightText, x + w - 2, y, TH.inkSoft, false)
      y += 11

      var boxH = 26
      if (!txNine(g, 'card', x, y, w, boxH)) {
        fillRect(g, x, y, w, boxH, TH.paperHi)
        boxBorder(g, x, y, w, boxH, TH.paperEdge)
      }
      fillRect(g, x + 4, y + 3, 2, boxH - 6, TH.gold)
      var todo
      if (cur.level >= maxLevel) {
        todo = '50단계 절대장인입니다. 더 오를 단계가 없습니다.'
      } else if (left <= 0) {
        todo = sk.todo + ' 다음 행동에서 바로 다음 단계로 오릅니다.'
      } else {
        todo = sk.todo + ' 한 번에 +' + sk.per + ' · ' + Math.ceil(left / sk.per) + '번 남았습니다.'
      }
      var lines = wrapText(font, todo, w - 12)
      for (var i = 0; i < 2 && i < lines.length; i++) {
        drawStr(g, font, lines[i], x + 7, y + 5 + i * 10, TH.ink, false)
      }
      var noticeHover = hit(mx, my, x, y, w, boxH)
      y += boxH + 4

      // ④ 인정되는 행동
      var acc = wrapText(font, sk.accept, w - 2)
      for (var j = 0; j < 2 && j < acc.length; j++) {
        drawStr(g, font, acc[j], x, y + j * 9, TH.inkSoft, false)
      }
      y += 2 * 9 + 4

      // ④-2 해금 특전 — 잠겨 있으면 흐리게, 열려 있으면 초록으로 (자세한 문구는 툴팁에)
      //   · 농사처럼 한 단계로 열리는 특전도, 채광처럼 10단계마다 세지는 특전도 같은 줄에 들어간다.
      //     오른쪽 표기는 Shared 의 perkBadge 가 만든다 (채광 Lv.28 → 'Lv.10+ 채굴 속도 +10%')
      var perkBadge = S.perkBadge(selected, cur.level)
      if (perkBadge) {
        drawStr(g, font, '해금 특전', x, y, TH.ink, false)
        drawRightStr(g, font, fitText(font, perkBadge.text, w - 50), x + w - 2, y,
          perkBadge.on ? TH.emeraldDk : TH.inkFaint, false)
        y += 9
      }

      drawDivider(g, x, y, w - 4)
      y += 7

      // ⑤ 숙련 진행 — 지금 숙련치 / 필요 숙련치 · 게이지 · 다음 단계까지 남은 숙련치
      drawStr(g, font, '숙련 진행', x, y, TH.ink, false)
      var orderText = cur.level >= maxLevel ? '최고 단계' : (S.fmt(cur.xp) + ' / ' + S.fmt(need))
      drawRightStr(g, font, orderText, x + w - 2, y, TH.inkSoft, false)
      y += 10
      if (cur.level < maxLevel) {
        drawBar(g, x + 2, y, w - 6, 5, S.percentOf(selected, cur.level, cur.xp), 'gold')
      }
      y += 8
      var nextText = cur.level >= maxLevel ? '최고 단계입니다.' : ('다음 ' + (cur.level + 1) + '단계까지 숙련치 ' + S.fmt(left) + ' 남았습니다.')
      drawStr(g, font, fitText(font, nextText, w - 2), x + 2, y, TH.inkFaint, false)
      y += 12

      // ⑥ 단계 보상 — 2열 × 5줄 (2/4/6/8/10단계 + 15/20/30/40/50단계)
      var titles = S.titlesOf(selected)
      y += 3
      drawStr(g, font, '단계 보상', x, y, TH.ink, false)
      var owned = 0
      for (var t = 0; t < titles.length; t++) if (cur.level >= titles[t][0]) owned++
      drawRightStr(g, font, owned + ' / ' + titles.length, x + w - 2, y, TH.inkSoft, false)
      y += 12
      var colW = Math.floor((w - 4) / 2)
      for (var k2 = 0; k2 < titles.length; k2++) {
        var tcol = Math.floor(k2 / 5)
        var trow = k2 % 5
        var tx0 = x + tcol * colW
        var ty0 = y + trow * 9
        var tlv = titles[k2][0]
        var have = cur.level >= tlv
        if (have) {
          fillRect(g, tx0, ty0 + 2, 2, 4, TH.gold)
          fillRect(g, tx0, ty0 + 2, 1, 2, (0xCCFFE4A5 | 0))
        } else {
          fillRect(g, tx0, ty0 + 3, 2, 3, (0x66FFFFFF | 0))
        }
        drawStr(g, font, fitText(font, tlv + ' ' + titles[k2][1], colW - 8), tx0 + 5, ty0,
          have ? TH.inkGold : TH.inkFaint, false)
      }
      y += 5 * 9 + 3

      // ⑦ 생활 패시브 — 지금 적용 중인 소소한 보너스와 다음 단계
      //   · 한 줄에 다 넣으면 이름이 긴 스킬이 잘려 '..' 로 끝난다.
      //     라벨 + 지금 수치를 첫 줄에, '(다음 N단계 M%)' 를 둘째 줄에 나눠 적는다.
      var pnow = S.passiveNow(selected, cur.level)
      var pn = S.passiveNext(selected, cur.level)
      drawStr(g, font, '생활 보너스', x, y, cur.level >= 10 ? TH.inkSoft : TH.inkFaint, false)
      drawRightStr(g, font, fitText(font, pnow, w - 64), x + w - 2, y,
        cur.level >= 10 ? TH.inkSoft : TH.inkFaint, false)
      if (pn) {
        y += 9
        drawStr(g, font, fitText(font, '(' + pn + ')', w - 2), x, y, TH.inkFaint, false)
      }

      // 툴팁
      if (noticeHover) {
        var full = []
        full.push({ text: sk.name + ' · 지금 할 일', color: TH.inkGold })
        var all = wrapText(font, todo, 180)
        for (var q = 0; q < all.length; q++) full.push({ text: all[q], color: TH.ink })
        full.push({ text: '', color: TH.inkSoft })
        var accAll = wrapText(font, sk.accept, 180)
        for (var r = 0; r < accAll.length; r++) full.push({ text: accAll[r], color: TH.inkSoft })
        var perkAll = S.perkText(selected, cur.level)
        if (perkAll) full.push({ text: perkAll, color: cur.level >= S.perkLevel(selected) ? TH.emeraldDk : TH.inkFaint })
        drawTooltip(g, font, mx + bx, my + by, bw, bh, full, -bx, -by)
      }
    }

    return new JavaAdapter(McScreen, {
      init() {
        this.super$init()
      },

      // 배경은 바닐라와 같다 — 게임 화면이 비쳐 보이게 super 에 맡긴다
      renderBackground(g, mx, my, pt) {},

      render(g, mx, my, pt) {
        this.super$renderBackground(g, mx, my, pt)
        clickAreas.length = 0
        var font = this.font
        var L = lifeLayout(this.width, this.height)
        var k = L.k
        var px = 0
        var py = 0
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k
        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
        } catch (ePose) {}

        // ── 생활 수첩 창 — 옵시디언 유리 (life_glass/win9) ────────────
        fillRect(g, px + 3, py + 4, BOOK_W, BOOK_H, (0x66040608 | 0))
        if (!txNine(g, 'win9', px, py, BOOK_W, BOOK_H)) {
          vgrad(g, px, py, BOOK_W, BOOK_H, (0xFF151A23 | 0), (0xFF0C0F15 | 0))
          boxBorder(g, px, py, BOOK_W, BOOK_H, TH.paperEdge)
          boxBorder(g, px + 2, py + 2, BOOK_W - 4, BOOK_H - 4, (0x24FFFFFF | 0))
        }

        // 제목 (수첩 위쪽)
        drawCenterStr(g, font, '생활 수첩', px + BOOK_W / 2, py + 10, TH.ink, false)

        // 상단 요약 — 전체 총합 레벨과 상점 판매 보너스(총합 기준) 한 곳에
        //   · 판매 보너스는 스킬별이 아니라 전체 생활 총합(평균) 레벨 기준 — 실제 상점 계산과 같은 Shared.sellBonusPct
        var totalSum = S.stageSum(skills)
        var sumText = '총합 Lv.' + totalSum + ' / ' + (S.SKILLS.length * S.MAX_LEVEL)
        drawStr(g, font, sumText, px + 22, py + 8, TH.creamDim, false)
        var sellPct = S.sellBonusPct(skills)
        var sellText = '상점 판매 보너스 +' + sellPct + '%'
        drawRightStr(g, font, sellText, px + BOOK_W - 22, py + 8, TH.inkGold, false)
        fillRect(g, px + 20, py + 22, BOOK_W - 40, 1, (0x24FFFFFF | 0))

        // 닫기 (아래 오른쪽 모서리)
        var closeX = px + BOOK_W - 20
        var closeY = py + BOOK_H - 20
        drawCloseButton(g, font, closeX, closeY, hit(vmx, vmy, closeX, closeY, 14, 14))
        clickAreas.push({ x: closeX, y: closeY, w: 14, h: 14, fn: function () { mc.setScreen(null) } })

        drawCards(g, font, px, py, vmx, vmy)
        drawTiers(g, font, px, py, vmx, vmy)
        drawDetail(g, font, px, py, vmx, vmy, this.width, this.height, L.ox / k, L.oy / k, this.width / k, this.height / k)

        if (statusMsg) {
          drawStr(g, font, fitText(font, statusMsg, 340), px + 22, py + BOOK_H - 15, TH.inkGold, false)
        }

        // 보유 금액 — 책(창) 바깥 오른쪽 아래. 인벤토리와 같은 동전 아이콘을 쓴다
        //   화면이 작아 축소 배율(k<1)이 걸려도 화면 밖으로 나가지 않게 클램프한다
        var mRight = px + BOOK_W
        var mY = py + BOOK_H + 4
        var scrBottom = (this.height - L.oy) / k
        var scrRight = (this.width - L.ox) / k
        if (mY + MONEY_H > scrBottom - 2) mY = scrBottom - 2 - MONEY_H
        if (mY < py + 2) mY = py + 2
        if (mRight > scrRight - 2) mRight = scrRight - 2
        drawMoneyPlate(g, font, mRight, mY)

        // 사이드 독 — 수첩 왼쪽에 0px 접합 (1열 · 폭 48)
        //   위 6탭은 수첩 맨 위(14px)에서 시작 · '메뉴' 탭 1개만 수첩 맨 아래(14px)에 고정
        drawTabStrip(g, font, sideDock(px - TAB_STRIP_W, py + DOCK_TOP, 'left', TAB_H,
          py + BOOK_H - DOCK_BOTTOM - TAB_H), 'life', vmx, vmy, clickAreas)

        try { g.pose().popPose() } catch (ePop) {}
      },

      mouseClicked(mx, my, button) {
        if (this.super$mouseClicked(mx, my, button)) return true
        if (button !== 0) return false
        mx = (mx - LZ.ox) / LZ.k
        my = (my - LZ.oy) / LZ.k
        for (var i = clickAreas.length - 1; i >= 0; i--) {
          var a = clickAreas[i]
          if (hit(mx, my, a.x, a.y, a.w, a.h)) {
            a.fn()
            return true
          }
        }
        return false
      },

      isPauseScreen() {
        return false
      }
    }, Text.of('생활 수첩'))
  }

  // ══════════════════════════════════════════════
  // 위치 공유 HUD (v10 그대로)
  // ══════════════════════════════════════════════
  var sharedPos = []
  var sharedAt = 0
  var DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  // HUD 편집 모드 공통 모듈(2026-12-30) — 없으면 100% 기존 동작
  var sharedHudEdit = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null

  function myDim() {
    var d = ''
    try { d = String(mc.level.dimension().location()) } catch (e) { d = '' }
    return d
  }

  function myPos() {
    try { return { x: Number(mc.player.getX()), y: Number(mc.player.getY()), z: Number(mc.player.getZ()) } } catch (e) {}
    return null
  }

  function drawSharedHud(g, font) {
    if (!sharedPos.length) return
    if (Date.now() - sharedAt > 15000) {
      sharedPos = []
      return
    }
    var me = myPos()
    var dim = myDim()
    var rows = sharedPos.length > 6 ? 6 : sharedPos.length
    var x = 4
    var y = 4
    var w = 104
    var h = 15 + rows * 10
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 변환 없음(0px 동일)
    var heOff = null
    if (sharedHudEdit && typeof sharedHudEdit.getOffset === 'function') {
      heOff = sharedHudEdit.getOffset('life_shared')
      if (heOff && heOff.hidden) return
    }
    var hePose = false
    if (heOff && heOff.active && typeof sharedHudEdit.beginPose === 'function') {
      hePose = !!sharedHudEdit.beginPose(g, 'life_shared', x, y, w, h)
    }
    try {
      fillRect(g, x + 2, y + 3, w, h, (0x66040608 | 0))
      if (!txNine(g, 'card', x, y, w, h)) {
        fillRect(g, x, y, w, h, TH.paper)
        boxBorder(g, x, y, w, h, TH.paperEdge)
        boxBorder(g, x + 1, y + 1, w - 2, h - 2, (0x24FFFFFF | 0))
      }
      txIcon(g, 'map', x + 11, y + 9, 13, TH.gold, 1)
      drawStr(g, font, '공유 위치', x + 20, y + 3, TH.ink, false)
      fillRect(g, x + 3, y + 13, w - 6, 1, (0x24FFFFFF | 0))

      for (var i = 0; i < rows; i++) {
        var e = sharedPos[i]
        var ly = y + 15 + i * 10
        var name = fitText(font, e.name, 46)
        drawStr(g, font, name, x + 5, ly, TH.ink, false)
        var info = ''
        if (me && dim && e.dim === dim) {
          var dx = e.x - me.x
          var dz = e.z - me.z
          var dist = Math.round(Math.sqrt(dx * dx + dz * dz))
          var ang = Math.atan2(dx, -dz) * 180 / Math.PI
          var idx = Math.round((ang < 0 ? ang + 360 : ang) / 45) % 8
          info = DIRS[idx] + ' ' + dist + 'm'
        } else {
          info = '다른 차원'
        }
        drawRightStr(g, font, info, x + w - 5, ly, TH.emerald, false)
      }
    } finally {
      if (hePose && sharedHudEdit && typeof sharedHudEdit.endPose === 'function') { try { sharedHudEdit.endPose(g) } catch (eHeP) {} }
    }
  }

  // ══════════════════════════════════════════════
  // 이벤트 등록
  // ══════════════════════════════════════════════
  function onNative(className, label, fn) {
    try {
      NativeEvents.onEvent(className, event => safe(label, () => fn(event)))
      return true
    } catch (e) {
      console.error(logTag + className + ' 등록 실패: ' + e)
      return false
    }
  }

  // 1) 인벤토리 — 그리기 + 클릭 + 데이터 요청
  onNative('net.neoforged.neoforge.client.event.ScreenEvent$Init$Post', 'inv_init', event => {
    var scr = evScreen(event)
    if (!loggedInitOnce) {
      loggedInitOnce = true
      console.info(logTag + 'ScreenEvent$Init$Post fired: ' + screenClassName(scr))
    }
    clearPendingTip()
    if (!isInventoryScreen(scr)) return
    applyInvLayout(scr)
    shiftInvUpIfNeeded(scr)
    hideVanillaLabels(scr)
    hideRecipeBookButton(scr)
    hideCuriosButton(scr)
    requestBarInfo()
    refreshCurios(true)
  })

  // 2026-12-28 — 차원 이동(모험/보스 → 생활) 시 숨긴 탭(능력치·스킬) 화면이 열려 있으면 안전하게 닫고 캐릭터 탭으로 이동
  try {
    ClientEvents.tick(function (event) {
      try {
        if (isAdvDimNow()) return
        var scrNow = mc ? mc.screen : null
        if (!scrNow) return
        var mcT = global.MenuCore
        var curT = ''
        try { if (mcT && mcT.cli && typeof mcT.cli.currentTab === 'function') curT = String(mcT.cli.currentTab() || '') } catch (eCT0) {}
        if (curT === 'stats' || curT === 'skill') {
          disarmReturnToChar()
          tapTab('character')
        }
      } catch (eHideTick) {}
    })
  } catch (eHideTickReg) {}

  // 인벤토리 창 — 바닐라 판 뒤 · 아이템 앞 (Background)
  //   여기서는 배경·패널·버튼·슬롯만 그린다. 툴팁은 담지 않고 Post 끝(flushPendingTip)에서 그린다.
  onNative('net.neoforged.neoforge.client.event.ContainerScreenEvent$Render$Background', 'inv_bg', event => {
    clearPendingTip()   // 매 프레임 처음 — 지난 프레임 요청이 남지 않게
    var scr = null
    try { scr = event.getContainerScreen() } catch (e0) { scr = null }
    if (!scr) { try { scr = event.getScreen() } catch (e1) { scr = null } }
    if (!isInventoryScreen(scr)) return
    // Curios 화면은 자기 판을 그리므로 우리 창을 겹쳐 그리지 않는다 (장신구 칸은 인벤토리에서 직접 쓴다)
    if (isCuriosScreen(scr)) return
    if (!loggedBgOnce) {
      loggedBgOnce = true
      console.info(logTag + 'ContainerScreenEvent$Render$Background fired: ' + screenClassName(scr))
    }
    bgFiredOnce = true
    hideVanillaLabels(scr)
    hideRecipeBookButton(scr)
    hideCuriosButton(scr)
    var g = null
    try { g = event.getGuiGraphics() } catch (e2) { g = null }
    if (!g) return
    var mx = 0
    var my = 0
    try { mx = Number(event.getMouseX()) } catch (e3) {}
    try { my = Number(event.getMouseY()) } catch (e4) {}
    drawInvWindow(g, scr, mx, my, null)
  })

  // 아이템·캐릭터 위에 와야 하는 것 (Post) — 캐릭터 미리보기 + 커스텀 툴팁(대기열 비우기)
  onNative('net.neoforged.neoforge.client.event.ScreenEvent$Render$Post', 'inv_front', event => {
    var scr = evScreen(event)
    if (!isInventoryScreen(scr)) { clearPendingTip(); return }
    hideRecipeBookButton(scr)
    hideCuriosButton(scr)
    var g = evGui(event)
    if (!g) { clearPendingTip(); return }
    var mx = evMouseX(event)
    var my = evMouseY(event)
    if (drawWindowFallback(g, scr, mx, my)) {
      requestSortTip(invGeom(scr), mx, my)
      flushPendingTip(g)
      return
    }
    drawCharPreview(g, scr, mx, my)
    requestInvTooltips(scr, mx, my)
    requestSortTip(invGeom(scr), mx, my)
    flushPendingTip(g)
  })

  try {
    ClientEvents.tick(event => {
      if (!mc) return
      if (mc.screen) {
        var cn = screenClassName(mc.screen)
        var ck = screenLogKey(cn)
        if (ck && !loggedScreens[ck]) {
          loggedScreens[ck] = true
          console.info(logTag + 'ClientEvents.tick screen: ' + cn + ' (inv=' + isInventoryScreen(mc.screen) + ')')
        }
        // 인벤토리가 떠 있는 동안 잔액/장신구를 가끔 새로 읽는다
        if (isInventoryScreen(mc.screen)) {
          requestBarInfo()
          refreshCurios(false)
        }
      }
      if (returnWatch.active) {
        returnWatch.ticks += 1
        if (mc.screen && !isInventoryScreen(mc.screen)) {
          returnWatch.seenSub = true
        } else if (!mc.screen && (returnWatch.seenSub || returnWatch.ticks >= 4)) {
          disarmReturnToChar()
          openCharacterTab()
        } else if (mc.screen && isInventoryScreen(mc.screen) && returnWatch.seenSub) {
          disarmReturnToChar()
        } else if (!returnWatch.seenSub && returnWatch.ticks > 100) {
          disarmReturnToChar()
        }
      }
    })
  } catch (eTick) {}

  onNative('net.neoforged.neoforge.client.event.ScreenEvent$MouseButtonPressed$Pre', 'inv_click', event => {
    var scr = evScreen(event)
    if (!isInventoryScreen(scr)) return
    var button = 0
    try { button = typeof event.getButton === 'function' ? Number(event.getButton()) : Number(event.button) } catch (e1) {}
    if (button !== 0) return
    var mx = evMouseX(event)
    var my = evMouseY(event)
    var areas = invAreas(scr)
    for (var i = areas.length - 1; i >= 0; i--) {
      var a = areas[i]
      if (!hit(mx, my, a.x, a.y, a.w, a.h)) continue
      try { event.setCanceled(true) } catch (e3) {}
      a.fn()
      return
    }
  })

  // 2) 위치 공유 HUD
  onNative('net.neoforged.neoforge.client.event.RenderGuiEvent$Post', 'hud', event => {
    var g = null
    try { g = event.getGuiGraphics() } catch (e) {}
    if (!g) return
    if (!mc || !mc.player) return
    try { if (mc.options.hideGui) return } catch (e1) {}
    if (!sharedPos.length) return
    drawSharedHud(g, mc.font)
  })

  // 3) 서버 패킷
  NetworkEvents.dataReceived('life:open', event => safe('life_open', () => {
    setMoney(nbtNum(event.data, 'money', -1))
    mc.setScreen(openLifeScreen(event.data))
    refreshCurios(true)
  }))

  NetworkEvents.dataReceived('life:bar_info', event => safe('life_bar', () => {
    barInfo = {
      total: nbtNum(event.data, 'total', 0),
      levelsText: nbtStr(event.data, 'levelsText')
    }
    setMoney(nbtNum(event.data, 'money', -1))
  }))

  NetworkEvents.dataReceived('life:pos', event => safe('life_pos', () => {
    var text = nbtStr(event.data, 'posText')
    var out = []
    var lines = String(text).split('\n')
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i]).trim()
      if (!line) continue
      var p = line.split('|')
      if (p.length < 5) continue
      out.push({
        name: String(p[0]),
        dim: String(p[1]),
        x: Number(p[2]) || 0,
        y: Number(p[3]) || 0,
        z: Number(p[4]) || 0
      })
    }
    sharedPos = out
    sharedAt = Date.now()
  }))

  // HUD 편집 등록(2026-12-30) — 기본 자리: 왼쪽 위 4,4 · 폭 104 · 높이 15+행×10 (없으면 3행 자리)
  try {
    if (sharedHudEdit && typeof sharedHudEdit.register === 'function') {
      sharedHudEdit.register('life_shared', {
        label: '위치 공유 수첩',
        bounds: function (sw, sh) {
          var rows = sharedPos.length > 6 ? 6 : sharedPos.length
          if (rows <= 0) rows = 3
          return { x: 4, y: 4, w: 104, h: 15 + rows * 10 }
        }
      })
    }
  } catch (eHeReg) {}

  console.info(logTag + '생활 수첩 클라이언트(v20 · 모노 다크 글래스 · life_glass · 10종 카드 2열×5행) 준비 완료 (탭 ' + ALL_TABS.length + '개)')
})()
