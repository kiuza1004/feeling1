# BLE Payload Spec (Feeling1 v1)

Feeling1 앱이 BLE 광고 데이터로 교환할 기본 JSON 포맷입니다.

## Service UUID

- `12345678-1234-5678-1234-56789abcdef0`

## Payload Schema

```json
{
  "hobbies": ["독서", "러닝"],
  "travelDestinations": ["제주도", "오사카"],
  "idealType": ["배려심", "대화 잘함"],
  "bucketList": ["세계일주", "창업"]
}
```

## Field Rules

- 모든 필드는 필수 배열
- 문자열은 소문자/trim 정규화 후 전송 권장
- 중복 키워드 제거 권장
- 광고 패킷 크기 제한을 고려해 카테고리당 3~8개 내로 권장

## Native Sender 권장

웹은 BLE Advertising 송출 제약이 있으므로, 실제 P2P 실험은 아래 방식 권장:

- 네이티브 앱(안드로이드/iOS)에서 위 UUID + JSON 축약 버전 광고
- 웹(Feeling1)은 스캔/매칭/시각화 담당

## Versioning

향후 확장을 위해 페이로드에 버전 필드를 추가할 수 있습니다.

```json
{
  "v": 1,
  "hobbies": ["독서"]
}
```
