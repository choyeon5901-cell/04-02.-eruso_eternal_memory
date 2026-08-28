import os
import time
from dotenv import load_dotenv
from openai import OpenAI
from google import genai
from google.genai import types
from elevenlabs import generate, save, set_api_key

# 1. 환경변수 및 API 키 로드
load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
ELEVENLABS_API_KEY = os.getenv("ELEVENLABS_API_KEY")

# 각 서비스 클라이언트 객체 초기화
openai_client = OpenAI(api_key=OPENAI_API_KEY)
gemini_client = genai.Client(api_key=GEMINI_API_KEY)
set_api_key(ELEVENLABS_API_KEY)


def run_eruso_voice_pipeline(input_audio_path, output_audio_filename="eruso_output.mp3"):
    """
    (주)이루소 음성인식-의도분류-음성합성 통합 파이프라인
    """
    start_time = time.time()
    print("\n[이루소 파이프라인] 시스템을 가동합니다.")

    # -----------------------------------------------------------------
    # [1단계] OpenAI Whisper - 음성을 정밀 텍스트로 받아쓰기
    # -----------------------------------------------------------------
    print("\n[단계 1] Whisper STT 구동 시작...")
    if not os.path.exists(input_audio_path):
        print(f"[오류] 입력된 오디오 파일이 존재하지 않습니다: {input_audio_path}")
        return None

    with open(input_audio_path, "rb") as audio_file:
        stt_response = openai_client.audio.transcriptions.create(
            model="whisper-1", 
            file=audio_file,
            language="ko"  # 한국어 사투리 및 억양 정밀 타겟팅
        )
    
    user_transcribed_text = stt_response.text
    print(f"➔ [STT 변환 완료] 유저 말소리: \"{user_transcribed_text}\"")


    # -----------------------------------------------------------------
    # [2단계] Google Gemini - 문맥을 분석하여 6대 의도 분류 및 답변 가공
    # -----------------------------------------------------------------
    print("\n[단계 2] Gemini 의도분류 및 문맥 이해 시작...")
    
    # 개발자가 의도한 시스템 룰(프롬프트) 주입하여 모델 통제
    system_instruction = """
    당신은 (주)이루소 플랫폼의 핵심 인공지능 백엔드 모듈입니다.
    사용자가 한 말(사투리 포함)을 분석하여 아래의 6대 의도 중 하나로 명확히 분류하고, 
    그 의도에 부합하는 따뜻하고 정중한 '최종 답변 문장'만 한 줄로 출력하세요.
    
    [6대 의도 정의]
    1. 배송_문의: 물건의 위치나 배송 일정에 대해 묻는 경우
    2. 상품_주문: 드론 배송 등 물건을 새로 사고 싶어하는 경우
    3. 반품_환불: 물건에 하자가 있거나 마음에 안 들어 돌려보내려는 경우
    4. 시스템_오류: 앱이 안 켜지거나 작동이 안 된다고 불평하는 경우
    5. 일상_대화: 고맙다, 수고했다 등 단순 인사나 감정 표현
    6. 기타_요청: 위 분류에 해당하지 않는 내용
    
    출력 형식은 무조건 아래 포맷만 유지하세요 (부가 설명 금지):
    [분류된_의도] 답변_내용
    """

    gemini_response = gemini_client.models.generate_content(
        model='gemini-2.5-flash',
        contents=user_transcribed_text,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=0.2  # 일관된 의도분류를 위해 온도를 낮춰 팩트 중심 제어
        )
    )
    
    gemini_output = gemini_response.text.strip()
    print(f"➔ [Gemini 분석 완료] 내부 결과: {gemini_output}")

    # 생성된 텍스트에서 최종 멘트만 발라내기
    try:
        # '[의도] 실제답변내용' 구조에서 실제 답변만 파싱
        ai_generated_speech_text = gemini_output.split("]", 1)[1].strip()
    except IndexError:
        # 혹시 모를 파싱 예외 방어코드
        ai_generated_speech_text = gemini_output


    # -----------------------------------------------------------------
    # [3단계] ElevenLabs - 텍스트를 인간다운 감정 목소리로 굽기 (TTS)
    # -----------------------------------------------------------------
    print("\n[단계 3] ElevenLabs 고품질 TTS 음성 생성 시작...")
    
    audio_bytes = generate(
        text=ai_generated_speech_text,
        voice="Rachel",                 # 프리셋 성우 이름 또는 커스텀 복제 목소리 ID
        model="eleven_multilingual_v2"  # 사투리 억양 및 호흡 처리가 반영되는 최고 다국어 모델
    )
    
    output_path = os.path.join(os.getcwd(), output_audio_filename)
    save(audio_bytes, output_path)
    
    end_time = time.time()
    print(f"➔ [TTS 변환 완료] 오디오 파일 저장 완료: {output_path}")
    print(f"\n[이루소 파이프라인] 전체 공정 성공률 100% 완료 (총 소요시간: {end_time - start_time:.2f}초)")
    
    return output_path


# 로컬 테스트 구동부
if __name__ == "__main__":
    # 테스트를 진행하시려면 프로젝트 폴더 내에 실제 유저 음성 녹음본(예: test_input.wav)을 위치시킨 후
    # 아래 주석을 풀고 실행하시면 파이프라인 전체가 원터치로 돌아갑니다.
    # run_eruso_voice_pipeline("test_input.wav")
    pass