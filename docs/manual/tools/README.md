# 사용 설명서 만드는 도구

`../교대일지_사용설명서.pdf`(슬라이드 39장)와 `../manual.html`, `../images/`를 만든다. 설치된 Chrome을 쓴다(브라우저 다운로드 없음).

- `slides.mjs` — **설명서 내용**(제목·단계 문구·어떤 그림을 쓰는지). 글만 고칠 때는 이 파일만 고치고 `node build.mjs`.
- `cap.mjs` — 화면 캡처 + 보라색 번호 표시 → `img/`. 예: `node cap.mjs write list` (이름 생략하면 전부)
- `build.mjs` — 슬라이드 HTML → PDF. `img/`에 새 캡처가 없으면 `../images/`를 그대로 쓴다. 앱 관리 탭에서 여는 사본 `public/manual/manual.pdf`도 같이 덮어쓴다(바꾸면 관리 화면 링크의 `?v=` 날짜도 올릴 것).
- `login.mjs` — 캡처 전용 Chrome 창을 띄워 **사람이 한 번 로그인**(AI는 비밀번호를 입력하지 않음). 로그인 정보는 `profile/`(커밋 안 함), 끝나면 지운다.

캡처 순서: `npm i` → dev 서버(3000) 켜기 → `node login.mjs` → 예시 데이터 넣기 → `node cap.mjs` → `node build.mjs` → **예시 데이터 지우기** → `rm -rf profile`.
캡처에는 실제 매니저 이름·정산 금액·실제 인수인계 내용이 나오지 않게 한다. 캡처 날짜·시각에 따라 "오늘"·"지금"이 달라진다.
