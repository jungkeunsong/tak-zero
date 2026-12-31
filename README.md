# 탁! 0.초 (TAK! 0.XX)

방구석 책상·편의점 일상 액션을 `0.xx`초 만에 해치우고, `STOP` 직후 **한붓그리기(One-Stroke)로 도형을 이어 그려 아이템을 합체 소환**하는 일간·주간 랭킹 웹 게임입니다.

## 주요 기능

- **총 22개 종목 · 5개 테마 팩**:
  - 📝 **책상 기본 (5종)**: 지폐 반 접기 · 휴지 쏙 뽑기 · 볼펜 3연타 · 펜 뚜껑 꽂기 · 모기 한 방 잡기
  - ⏰ **책상 확장 (5종)**: 캔 음료 따기 · 멀티탭 3개 끄기 · 모닝 알람 끄기 · 포스트잇 뜯기 · 지우개 가루 쓸기
  - 🍜 **편의점 간식 (5종)**: 컵라면 뚜껑 뜯기 · 요구르트 빨대 꽂기 · 병뚜껑 돌려 따기 · 바나나 까기 · 계란 깨기
  - 🔌 **2단 콤보 (4종)**: USB 뒤집어 꽂기 · 지폐 접어 봉투 넣기 · 티백 3번 우리기 · 라면 스프 뜯어 붓기
  - 🔥 **하드 변형 (3종)**: 볼펜 광속 5연타 · 모기 2마리 쌍잡기 · 지폐 2번 접기
- **한붓그리기(One-Stroke) 세레모니 + 자동 타임아웃**:
  - 손을 떼는 순간 즉시 소환 완료! 떼지 않고 `◯ → ^ → V → ⚡` 등을 한 번에 이어 그리면 여러 아이템이 한 캐릭터 위에 실시간 합체 소환됩니다.
  - 미조작 시 8초 / 그리기 최대 10초 자동 종료 타임아웃 적용.
- **KST 자동 리셋 랭킹**:
  - **일간 · 오늘의 종목**: 매일 `00:00 KST` 22개 종목 자동 로테이션 & `0.001초` 타임어택
  - **주간 · 5종 릴레이**: 매주 월요일 `00:00 KST` 5개 팩에서 1종목씩 균형 편성 & 합산 스코어 경쟁
- **오픈베타 보안 & 바이럴·SEO 기능**:
  - 기기 토큰(`playerToken`) 기반 닉네임 사칭 방지 + 한·영 욕설 필터
  - 결과 화면 **900×900 폴라로이드 PNG 기록 카드 공유** (실제 사이트 주소 자동 인쇄) + **원클릭 `🔗 도전장 복사`**
  - 친구 도전장 딥링크 (`/?challenge=<종목ID>`), Open Graph 썸네일(`/og-image.jpg`), 동적 `/sitemap.xml` & `/robots.txt`, JSON-LD `VideoGame` 스키마
  - 모바일 1화면 전환(`🎮 플레이` / `🏆 실시간 랭킹`)
- **서버 검증 & SQLite/D1 저장**: 1회용 세션, 실격(`FOUL`) 차단, 동작 완료 횟수·반응속도 한계 검사, 서버 측 한붓 궤적 직접 검증

## 로컬 실행

```bash
npm install
npm --prefix client install
npm run dev
```

프로덕션 빌드 & 실행:

```bash
npm run build
npm start
```

테스트 실행 (Node 서버 + Cloudflare Worker D1 통합 테스트):

```bash
npm test
```

## 무료 배포 추천: Cloudflare Workers + D1 (0원 · 슬립 없음 · 영구 DB)

루트에 포함된 `wrangler.jsonc`와 `worker/` 코드로 **카드 등록 없이 무료 배포**할 수 있습니다.
1. [dash.cloudflare.com](https://dash.cloudflare.com) 무료 가입
2. **Compute (Workers) → Workers & Pages → Create → GitHub 연결** → `jungkeunsong/tak-zero` 선택
3. Build command: `npm run build` / Deploy command: `npx wrangler deploy` → **Save and Deploy**
4. `wrangler.jsonc`의 자동 프로비저닝(`tak-zero-db`)으로 D1 SQLite DB가 자동 생성·연결되며, 첫 요청 시 테이블이 자동 초기화됩니다.
   - 만약 D1 바인딩(`DB`)이 누락된 경우, Worker의 **Settings → Bindings**에서 D1 데이터베이스를 변수명 `DB`로 연결하면 즉시 동작합니다.

## 대안 배포 (Render / Railway / Fly.io · Docker)

루트에 포함된 `Dockerfile`과 `.env.example`을 그대로 사용해 배포할 수 있습니다.
- `PORT`: 기본 `3001` (호스팅 환경변수 `PORT` 자동 인식)
- `SEED_DEMO`: 프로덕션 오픈 시 `false`로 설정하면 데모 봇 랭킹 시딩을 끕니다.
- `CORS_ORIGINS`: 허용할 프론트엔드 도메인 화이트리스트 (쉼표 구분)
- `DB_PATH`: 영구 볼륨 마운트 경로 (예: `/app/data/tak-zero.sqlite`)
