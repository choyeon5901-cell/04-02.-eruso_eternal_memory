[Manual] 추모관 백엔드 Docker 배포 환경 설정

1. 프로젝트 구조 정리
도커 설정을 위해 프로젝트 루트 폴더(C:\GitHub\04-02. eruso_eternal_memory\backend)에 다음 파일들이 있어야 합니다.

app/: 소스 코드 폴더
requirements.txt: 라이브러리 목록 파일 (아래 명령어로 생성 가능)
Dockerfile: 도커 컨테이너 정의 파일
docker-compose.yml: 컨테이너 실행 관리 파일
팁: requirements.txt가 없다면 (venv) 활성화 상태에서 pip freeze > requirements.txt를 실행하여 생성하세요.

###########################################################################################################
1단계: 환경 준비 및 requirements.txt 생성
현재 venv_314를 사용하고 계시므로, 해당 환경을 활성화한 상태에서 아래 명령어를 실행하세요.

가상환경 활성화 (이미 되어 있다면 패스)

PowerShell
.\venv_314\Scripts\activate
라이브러리 목록 파일 생성

PowerShell
pip freeze > requirements.txt
이제 폴더에 requirements.txt 파일이 생성되었을 겁니다.

2단계: 도커 설정 파일 2개 생성
폴더에 Dockerfile과 docker-compose.yml 파일을 만드세요. VS Code에서 새 파일을 만들고 아래 내용을 각각 복사해서 저장하시면 됩니다.

파일 1: Dockerfile

Dockerfile
# 파이썬 3.11-slim 사용 (3.14도 가능하지만 안정성을 위해 3.11 추천)
FROM python:3.11-slim

# 작업 디렉토리 설정
WORKDIR /app

# 시스템 의존성 설치 (이미지 처리 등 필수 라이브러리용)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libgl1-mesa-glx \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# 패키지 설치
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 소스 코드 전체 복사
COPY . .

# FastAPI 포트 노출
EXPOSE 8200

# 서버 실행
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8200"]
파일 2: docker-compose.yml

YAML
services:
  backend:
    build: .
    ports:
      - "8200:8200"
    volumes:
      - .:/app
    environment:
      - ENV=production
    restart: always
3단계: 도커 실행
이제 터미널에서 다음 명령어를 입력하여 컨테이너를 올립니다.

PowerShell
# 이미지 다운
docker-compose down

# 이미지 빌드
docker compose build

# 컨테이너 실행
docker compose up -d
###########################################################################################################


















2. Dockerfile 작성 (빌드 파일)
프로젝트 루트 폴더에 Dockerfile이라는 이름으로 파일을 만들고 아래 내용을 복사하세요.

Dockerfile
# 파이썬 3.11 또는 3.14 슬림 이미지 사용 (용량 최적화)
FROM python:3.11-slim

# 작업 디렉토리 설정
WORKDIR /app

# 시스템 의존성 설치 (필요시)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# 패키지 설치
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 소스 코드 복사
COPY . .

# 포트 노출 (FastAPI 포트)
EXPOSE 8200

# 서버 실행
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8200"]


3. docker-compose.yml 작성 (관리 파일)
여러 컨테이너(서버+DB 등)를 한 번에 관리하기 위한 파일입니다.

YAML
services:
  backend:
    build: .
    ports:
      - "8200:8200"
    volumes:
      - .:/app
      - ./data:/app/data  # 사진 업로드/저장용 볼륨 마운트
    environment:
      - ENV=production
    restart: always


4. Docker 실행 및 테스트 순서
터미널(프로젝트 루트 폴더)에서 다음 명령어를 순서대로 실행하세요.

이미지 빌드 (처음 1회만):

Bash
docker compose build
컨테이너 실행:

Bash
docker compose up -d
-d 옵션은 백그라운드에서 서버를 실행하라는 뜻입니다.

실행 확인:

Bash
docker compose ps
Up 상태로 보이면 성공입니다.





1. 서비스 운영 절차 (매일/주간 관리)
서비스를 운영하면서 수행해야 할 핵심 관리 작업입니다.

로그 모니터링 (서버 상태 확인):
서버가 죽지 않고 잘 돌고 있는지, 에러가 발생하지 않는지 로그를 확인합니다.

Bash
# 실시간 로그 확인
docker compose logs -f backend
운영 팁: 주기적으로 확인하여 Error나 Traceback 메시지가 뜨는지 체크하세요.

데이터베이스 백업 (데이터 안전):
현재 docker-compose.yml에서 ./db_data 볼륨을 설정하셨으므로, 해당 폴더만 정기적으로 복사해두면 데이터는 안전합니다.

절차: docker compose stop db → ./db_data 폴더를 다른 저장소(NAS, 클라우드 등)로 복사 → docker compose start db

서버 업데이트 및 재시작:
코드 수정 후 변경 사항을 서버에 반영할 때 사용하는 표준 절차입니다.

Bash
# 1. 컨테이너 중지
docker compose down
# 2. 이미지 다시 빌드 (코드 변경사항 반영)
docker compose build --no-cache
# 3. 다시 실행
docker compose up -d
2. 향후 서비스 확장 및 운영 전략
서비스가 본격적으로 사용되기 시작하면 다음 단계들을 고려해야 합니다.

API 보안 및 인증:
Swagger UI(https://api.erum2026.co.kr/docs)를 확인해보니 API가 노출되어 있습니다. 외부 공개용 서비스라면 nginx 같은 웹 서버를 앞에 두어 보안을 강화하고, API 호출에 대한 Rate Limiting(과도한 요청 제한)을 설정해야 합니다.

환경 변수 관리 (보안 강화):
현재 docker-compose.yml에 DB 비밀번호가 노출되어 있습니다. 이를 운영 환경에서는 반드시 .env 파일로 분리하고, .gitignore에 추가하여 관리하세요.

YAML
# docker-compose.yml 수정 예시
environment:
  - DATABASE_URL=${DATABASE_URL}
상태 자동 알림 (선택):
서버가 예기치 않게 종료되는 경우 즉시 알림을 받을 수 있도록 Uptime Kuma와 같은 간단한 모니터링 도구를 Docker로 추가 배포하면 운영 안정성이 크게 향상됩니다.