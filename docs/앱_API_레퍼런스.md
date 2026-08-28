# 앱(B2C) API 레퍼런스
> Base URL: `https://api.erum2026.co.kr` (운영: `https://api.eruso.co.kr`)  
> 인증: `Authorization: Bearer {access_token}` 헤더

---

## 1. 원스텝 회원가입 + 추모관 자동 생성

```
POST /api/app/register
Content-Type: application/json
```

### 요청
```json
{
  "login_id":           "kim_yusan",
  "password":           "Test1234!",
  "name":               "김유산",
  "email":              "kim@example.com",
  "phone":              "010-1234-5678",
  "deceased_name":      "김부친",
  "deceased_birth_date":"1945-03-15",
  "deceased_death_date":"2024-11-20",
  "deceased_relation":  "부친",
  "room_description":   "2관 3층 B-301호 봉안"
}
```

### 응답 `201`
```json
{
  "message": "가입 및 추모관 생성이 완료되었습니다.",
  "user": {
    "id": 4,
    "login_id": "kim_yusan",
    "name": "김유산",
    "role": "user",
    "access_token":  "eyJ...",
    "refresh_token": "eyJ..."
  },
  "memorial": {
    "id": 8,
    "title": "김부친 추모관",
    "description": "2관 3층 B-301호 봉안",
    "image_url": null,
    "template": "classic",
    "created_at": "2026-06-17T05:00:00",
    "deceased": {
      "id": 7,
      "name": "김부친",
      "birth_date": "1945-03-15",
      "death_date": "2024-11-20",
      "biography": "부친"
    },
    "d_day": 156
  }
}
```

### 오류
| 코드 | 메시지 |
|------|--------|
| 409 | 이미 사용 중인 아이디입니다. |
| 409 | 이미 가입된 이메일입니다. |
| 422 | 유효성 검사 실패 |

---

## 2. 추가 추모관 생성 (로그인 후)

```
POST /api/app/memorial/create
Authorization: Bearer {token}
Content-Type: application/json
```

### 요청
```json
{
  "deceased_name":       "김모친",
  "deceased_birth_date": "1950-07-10",
  "deceased_death_date": "2025-02-05",
  "deceased_relation":   "모친",
  "room_description":    "1관 2층 A-205호 봉안"
}
```

### 응답 `201`
```json
{
  "message": "추모관이 생성되었습니다.",
  "memorial": { ... }
}
```

---

## 3. 내 추모관 목록

```
GET /api/app/my-memorial
Authorization: Bearer {token}
```

### 응답 `200`
```json
{
  "count": 2,
  "memorials": [
    {
      "id": 8,
      "title": "김부친 추모관",
      "deceased": {
        "name": "김부친",
        "birth_date": "1945-03-15",
        "death_date": "2024-11-20"
      },
      "d_day": 156,
      "image_url": "/uploads/memorial_photos/abc123.jpg"
    }
  ]
}
```

---

## 4. 추모관 정보 수정

```
PUT /api/app/memorial/{room_id}
Authorization: Bearer {token}
Content-Type: application/json
```

### 요청
```json
{
  "description":   "1관 1층 A-101호로 이전",
  "deceased_name": "김부친",
  "birth_date":    "1945-03-15",
  "death_date":    "2024-11-20"
}
```

---

## 5. 사진 업로드

```
POST /api/app/memorial/{room_id}/photo
Authorization: Bearer {token}
Content-Type: multipart/form-data
```

### 요청
```
file: (이미지 파일, jpg/png/gif)
```

### 응답 `200`
```json
{
  "message": "사진이 업로드되었습니다.",
  "image_url": "/uploads/memorial_photos/uuid.jpg",
  "photo_id": 12
}
```

---

## 6. 내 프로필 조회

```
GET /api/app/profile
Authorization: Bearer {token}
```

### 응답 `200`
```json
{
  "id": 4,
  "login_id": "kim_yusan",
  "name": "김유산",
  "email": "kim@example.com",
  "phone": "010-1234-5678",
  "user_type": "visitor",
  "created_at": "2026-06-17T05:00:00"
}
```

---

## 7. 프로필 수정

```
PUT /api/app/profile
Authorization: Bearer {token}
Content-Type: application/json
```

### 요청
```json
{
  "name":  "김유산2",
  "phone": "010-9999-0000"
}
```

---

## 기존 공용 API (앱에서도 사용)

| 메서드 | 경로 | 설명 | 인증 |
|--------|------|------|------|
| POST | `/api/auth/login` | 로그인 | ❌ |
| POST | `/api/auth/refresh` | 토큰 갱신 | ✅ |
| GET  | `/api/auth/me` | 내 정보 | ✅ |
| GET  | `/api/memorial-rooms/{id}/guestbook` | 방명록 조회 | ❌ |
| POST | `/api/memorial-rooms/{id}/guestbook` | 방명록 작성 | ❌ |
| GET  | `/api/memorial-rooms/{id}/permissions` | 탭 권한 | ❌ |

---

## 공통 에러 형식

```json
{ "detail": "오류 메시지" }
```

| HTTP | 의미 |
|------|------|
| 400 | 잘못된 요청 |
| 401 | 인증 필요 (토큰 없음/만료) |
| 403 | 권한 없음 |
| 404 | 리소스 없음 |
| 409 | 중복 (아이디/이메일) |
| 422 | 유효성 검사 실패 |

---

## 앱 플로우 요약

```
[최초 가입]
  POST /api/app/register
    → access_token, memorial.id 반환
    → 앱에서 AsyncStorage에 토큰 저장
    → 추모관 홈으로 이동

[이미 가입된 사용자]
  POST /api/auth/login
    → access_token 반환

[토큰 만료 시]
  POST /api/auth/refresh (refresh_token 전달)
    → 새 access_token 반환

[추모관 화면]
  GET /api/app/my-memorial
    → 내 추모관 목록
  POST /api/app/memorial/{id}/photo
    → 사진 업로드
```
