from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import random
from typing import Dict, Any

# --- 1. 데이터 구조 정의 (Pydantic Schema) ---
class SajuInput(BaseModel):
    year: str
    month: str
    day: str
    hour: str
    gender: str
    language: str # 새로 추가된 언어 코드 (ko, en, zh)

# 응답 데이터 구조 정의
class SajuResult(BaseModel):
    saju_structure: str  # 사주팔자 자체의 분석 (원문)
    summary: str         # 스토리텔링/운세 요약 (가장 중요한 부분)
    advice: str          # 구체적인 조언 및 인생 흐름
    story_title: str     # 운명의 신화 제목

# FastAPI 인스턴스 초기화
app = FastAPI()

# --- 2. 사주 로직 시뮬레이션 함수 (실제 복잡한 계산은 생략하고 구조만 구현) ---
def calculate_saju(year, month, day, hour, gender):
    """실제로는 여기서 복잡한 명리학 계산이 들어갑니다."""
    # 임의의 사주팔자 문자열 반환 (예시)
    return f"{year}년 {month}월 {day}일 {hour}시 ({gender})의 사주 원국입니다. 오행의 조화와 상생 관계를 분석합니다."

def generate_saju_narrative(language: str, result_text: str) -> Dict[str, str]:
    """언어 및 입력 데이터를 기반으로 스토리텔링과 요약 텍스트를 생성하는 핵심 함수."""
    
    # 임의의 데이터베이스/로직을 통해 결과를 생성한다고 가정합니다.
    if language == 'en':
        return {
            "summary": "Your life path is characterized by immense resilience and intellectual curiosity. You are destined to lead in fields that connect technology with human empathy.",
            "advice": "Focus on continuous learning and building strong networks. Your greatest strength lies in your adaptability.",
            "story_title": "The Star Weaver", # 영어 제목
        }
    elif language == 'zh':
        return {
            "summary": "您的生命轨迹以巨大的韧性和知识好奇心为特征。您注定要在连接技术与人类同理心的领域领导。",
            "advice": "专注于持续学习和建立强大的网络。你最大的优势在于你的适应性。",
            "story_title": "星辰编织者", # 중국어 제목
        } 
    else: # ko (한국어) 기본값
        return {
            "summary": "당신의 인생 흐름은 엄청난 회복력과 지적 호기심으로 특징지어집니다. 당신은 기술과 인간의 공감 능력을 연결하는 분야에서 리더가 될 운명을 타고났습니다.",
            "advice": "끊임없는 학습과 강력한 네트워크 구축에 집중하세요. 당신의 가장 큰 강점은 바로 적응력입니다.",
            "story_title": "별을 엮는 자", # 한국어 제목
        }


# --- 3. API 엔드포인트 정의 ---

@app.post("/api/get-saju", response_model=SajuResult)
async def get_saju(data: SajuInput):
    try:
        # 1. 사주 원국 계산 (실제 로직 호출)
        saju_structure = calculate_saju(data.year, data.month, data.day, data.hour, data.gender)

        # 2. 언어 기반 스토리텔링 및 요약 생성 (가장 중요한 부분)
        narrative = generate_saju_narrative(data.language, saju_structure)
        
        # 3. 최종 결과 조합하여 반환
        return SajuResult(
            saju_structure=saju_structure,
            summary=narrative["summary"],
            advice=narrative["advice"],
            story_title=narrative["story_title"]
        )

    except Exception as e:
        print(f"API Error: {e}")
        raise HTTPException(status_code=500, detail="사주 분석 중 서버 오류가 발생했습니다.")


# --- 4. (테스트용) 시작 안내 메시지 ---
@app.get("/")
def read_root():
    return {"message": "Saju API Server is running successfully."}