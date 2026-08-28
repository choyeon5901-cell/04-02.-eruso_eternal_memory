# Kiosk Intent + Entity Ranker

AI-Hub `일상생활 및 구어체` JSON zip은 음성 학습용이 아니라 구어체 텍스트 데이터입니다. 이 패치는 해당 데이터를 `unknown` 일반 발화 negative 샘플로 쓰고, 서비스 DB의 고인명으로 키오스크 도메인 문장을 합성하여 인텐트/엔티티 후보 랭킹 모델을 학습합니다.

## 1. 설치

```powershell
cd C:\GitHub\04-02. eruso_eternal_memory\backend\kiosk\ai
python -m pip install -r requirements.txt
```

## 2. 데이터셋 생성

```powershell
python dataset_builder.py `
  --aihub-zips C:\path\TS1.zip C:\path\TS2.zip `
  --db-json ..\db-sample.json `
  --out-dir data `
  --max-aihub 50000
```

## 3. 학습

```powershell
python train_intent_entity_ranker.py --data-dir data --model-dir model
```

## 4. 추론 테스트

```powershell
'{"text":"이숨자 봉안장 차다죠","intentHint":"location_query","confidence":0.53,"dbNames":["이순자","이수자","김영희"]}' | python infer_intent_entity.py
```

## 5. 의사결정 정책

- `auto`: top1 점수가 높고 top2와 차이가 충분함 → 자동 안내
- `ask_user`: 후보가 애매함 → 선택 화면
- `not_found`: 후보 점수 낮음 → 검색 결과 없음
- `retry`: 입력 텍스트 없음 → 재시도
