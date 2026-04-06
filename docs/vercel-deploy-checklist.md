# Vercel Deploy Checklist

## 1) 프로젝트 연결

- GitHub 저장소를 Vercel에 Import
- Framework Preset: Next.js 확인
- Root Directory: 저장소 루트

## 2) 환경/도메인

- Production 도메인 HTTPS 확인
- 커스텀 도메인 사용 시 SSL 발급 완료 확인

## 3) 빌드 검증

배포 전 로컬에서:

```bash
npm run lint
npm run build
```

## 4) 브라우저 기능 검증 (실기기)

- Chrome/Edge 최신 버전
- Notification 권한 허용
- Bluetooth 권한 허용
- `requestLEScan` 동작 여부 확인

## 5) 운영 체크 포인트

- `vercel.json`의 `Permissions-Policy: bluetooth=(self)` 반영 여부
- 모바일 화면에서 입력/스캔/매칭 UI 동작
- 50% 이상 매칭 시 알림 노출 확인

## 6) 장애 대응

- 특정 기기에서 BLE 스캔 미지원 시 수동 JSON 테스트 모드로 fallback
- 실제 광고 송신은 네이티브 송신기와 연동
