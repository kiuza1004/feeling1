# Feeling1 - Web Bluetooth P2P Matching

주변 사용자와 BLE 광고 데이터를 기반으로 성향 키워드를 교환하고, 자카드 유사도(Jaccard Similarity)로 매칭률을 계산하는 모바일 우선 웹 앱입니다.

## 핵심 기능

- 4개 카테고리 키워드 입력: 취미, 가고 싶은 곳, 이상형, 하고 싶은 것
- 로컬 스토리지 저장/복원
- Web Bluetooth 권한 요청 + 실험적 BLE 스캔(`requestLEScan`)
- 자카드 유사도 기반 0~100% 매칭률 계산
- 가중치 자카드 V2(카테고리별 중요도 슬라이더)
- 임계치(기본 50%) 이상 감지 시 브라우저 알림(Notification API)
- 모바일 우선 Tailwind UI

## 실행 방법

```bash
npm install
npm run dev
```

브라우저에서 `http://localhost:3000` 접속 후 테스트하세요.

## Web Bluetooth 주의사항

- **HTTPS 필수**: 로컬은 `http://localhost` 예외 허용, 배포는 HTTPS 환경 필요
- **브라우저 제약**: Chromium 계열(Chrome/Edge) 중심 지원
- **스캔 API 상태**: `requestLEScan`은 실험적 기능으로 기기/브라우저별 지원 차이가 큼
- **광고(Advertising)**: 웹 페이지 자체가 BLE Peripheral 광고를 송출하는 기능은 제한적이므로, 실제 데이터 광고는 네이티브/하드웨어 송신기 연동을 권장

## Vercel 배포

이 저장소에는 `vercel.json`이 포함되어 있으며, `Permissions-Policy` 헤더로 bluetooth 권한 정책을 선언합니다.

```bash
npm run build
```

빌드 성공 후 Vercel에 연결해 배포하세요. Vercel은 기본적으로 HTTPS를 제공합니다.

- 상세 운영 가이드: `docs/vercel-deploy-checklist.md`

## BLE 송신 연동 포맷

실제 송신기(네이티브/하드웨어) 연동 시 아래 스펙을 따르세요.

- `docs/ble-payload-spec.md`

## GitHub 연동 초기 설정

아직 로컬 git 저장소가 없다면 아래 순서로 초기화하세요.

```bash
git init
git add .
git commit -m "Initial commit: Feeling1 Web Bluetooth matching app"
git branch -M main
git remote add origin https://github.com/kiuza1004/feeling1.git
git push -u origin main
```
