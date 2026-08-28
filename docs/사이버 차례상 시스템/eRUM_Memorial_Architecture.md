# eRUM Memorial Service 시스템 아키텍처 및 설계안

본 문서는 eRUM Memorial Service의 상세 DB 설계와 WebRTC 화상 연결 아키텍처를 정의합니다.

## 1. 상세 DB 설계 (ERD 논리 구조)

### A. 차례상 및 제례 정보 (`Ritual_Data`)
| 컬럼명 | 타입 | 설명 |
| :--- | :--- | :--- |
| `ritual_id` | UUID | PK (제례 고유 식별자) |
| `ancestor_id` | UUID | FK (고인 정보 연결) |
| `layout_config` | JSON | 차례상 배치 정보(음식 종류, 좌표값 등) |
| `ritual_date` | DATETIME | 실제 차례 일시 |
| `traditional_type` | VARCHAR | 지역별/가문별 예법 옵션값 |

### B. 가족 및 그룹 정보 (`Family_Group`)
| 컬럼명 | 타입 | 설명 |
| :--- | :--- | :--- |
| `group_id` | UUID | PK (가족 그룹 ID) |
| `group_name` | VARCHAR | 예: "강씨 종친회", "우리 가족" |
| `leader_id` | UUID | 그룹 생성자(관리자) ID |
| `member_list` | JSON | 가족 구성원 ID 및 권한 목록 |

### C. 제례 상태 및 세션 (`Ritual_Session`)
| 컬럼명 | 타입 | 설명 |
| :--- | :--- | :--- |
| `session_id` | UUID | PK (실시간 화상 세션 ID) |
| `group_id` | UUID | FK (참여 가족 그룹) |
| `status` | ENUM | 준비중, 진행중, 종료 |
| `active_users` | INT | 현재 동시 접속자 수 |

---

## 2. WebRTC 기반 화상 연결 아키텍처

1,000명 이상의 동시 접속을 고려한 SFU(Selective Forwarding Unit) 기반 아키텍처입니다.

### 핵심 구성 요소
1. **Signaling Server:** WebSocket을 사용하여 연결 정보(SDP, ICE Candidate) 교환.
2. **SFU Media Server (Mediasoup/Janus):** 클라이언트 스트림을 수신 후 참여자들에게 선택적 분배 (서버 부하 감소 및 대역폭 최적화).
3. **TURN Server:** 방화벽/NAT 환경 대비 릴레이 서버 (Coturn).

### 데이터 흐름
1. **Authentication:** `Family_Group` 기반 사용자 인증.
2. **Signaling:** 그룹 ID별 연결 정보 교환.
3. **Media Streaming:** 카메라/마이크 스트림을 SFU로 전송.
4. **Distribution:** SFU가 그룹 참여자들에게 미디어 스트림 분배.

---

## 3. 기술적 유의사항 및 리스크
* **데이터 무결성:** 제례 데이터의 영구적 보존을 위해 트랜잭션 로그 기록 및 주기적 백업 필수.
* **보안:** 스트림 데이터의 종단간 암호화(E2EE) 적용을 통한 사생활 보호.
* **안정성:** 장애 대응을 위한 예비 연결 채널 및 실시간 기술 지원 체계 구축 필요.




# [Phase 1] WebRTC 기반 화상 연결 (SFU 서버 구축)
100명 규모의 실시간 다자간 통신을 구현하기 위해 Mediasoup을 추천합니다. 이는 서버 제어권이 높고 성능 최적화가 용이하여, 제례의 엄숙함을 유지할 수 있는 고품질 미디어 처리에 적합합니다.  
[주요 구축 항목]
1. Signaling Server 구현
클라이언트 간의 연결 정보(SDP, ICE)를 교환하는 WebSocket 서버를 NestJS 내부에 모듈화하여 구현합니다.  
2. SFU 미디어 서버 연동
Mediasoup 워커(Worker)를 실행하여 클라이언트들의 비디오/오디오 스트림을 분배하는 로직을 구축합니다.  
3. TURN 서버 배포
외부 네트워크 환경에서 접속하는 유가족을 위해 Coturn을 별도로 구축하여 연결 실패율을 제로에 가깝게 유지합니다.  

# [Phase 2] 프론트엔드 연동
사용자가 직관적으로 차례상을 조작하고 화상 통화에 참여하는 환경을 구축합니다.
1. 상태 관리
백엔드의 Ritual_Data와 실시간으로 동기화하여, 한 가족이 차례상 아이템을 옮기면 다른 가족 화면에도 즉시 반영되도록 구현합니다.
2. 화상 레이아웃
100명 접속 상황을 고려하여, 발언 중인 사람을 강조하거나 모든 가족의 화면을 바둑판식으로 보여주는 UI/UX를 설계합니다.  
3. 로딩 및 예외 처리
화상 연결 실패 시 '예비 연결'로 자동 전환되는 사용자 경험(UX)을 프론트엔드단에서 제어합니다.  

# [Phase 3] 시스템 배포 준비 (CI/CD)
검증된 시스템을 안정적인 운영 환경으로 옮기는 최종 단계입니다.
1. Docker 컨테이너화
백엔드 API, Mediasoup 서버, MariaDB를 각각 컨테이너로 분리하여 환경 의존성을 제거합니다.
2. CI/CD 파이프라인
GitHub Actions를 활용하여 npm run test가 통과되는 경우에만 배포 서버로 자동 배포되도록 설정합니다.  
3. 무중단 배포(Rolling Update)
명절 기간 서비스 중단 없는 업데이트를 위해 Nginx를 이용한 로드 밸런싱을 구축합니다. 