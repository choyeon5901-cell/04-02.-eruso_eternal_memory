import replicate
import os
import io
import requests
from PIL import Image, ImageEnhance, ImageFilter  # 💡 여기에 ImageFilter를 추가하세요

# 1. API 토큰 설정 (본인의 진짜 토큰 입력)
API_TOKEN = "r8_OGL4fumkrHpjIApNSvNVEO4BAL1nYX548Ivci"
client = replicate.Client(api_token=API_TOKEN)

# **************************************************************************
# [추가 기능] GPU 메모리 초과 방지를 위한 이미지 자동 최적화 및 리사이징 기능
# **************************************************************************
def resize_image(file_path, max_pixels=800000):
    """ OOM(메모리 초과)을 방지하기 위한 안전한 리사이징 """
    img = Image.open(file_path)
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
        
    width, height = img.size
    total_pixels = width * height

    if total_pixels <= max_pixels:
        print(f"[진행] 1. 이미지 읽기 완료 (크기: {width}x{height})")
        img_byte_arr = io.BytesIO()
        img.save(img_byte_arr, format='JPEG')
        img_byte_arr.seek(0)
        return img_byte_arr

    scale_factor = (max_pixels / total_pixels) ** 0.5
    new_width, new_height = int(width * scale_factor), int(height * scale_factor)
    
    print(f"[진행] 1. 이미지 최적화 중 ({width}x{height} -> {new_width}x{new_height})...")
    resample_filter = getattr(Image, 'Resampling', Image).LANCZOS
    img = img.resize((new_width, new_height), resample_filter)

    img_byte_arr = io.BytesIO()
    img.save(img_byte_arr, format='JPEG', quality=95)
    img_byte_arr.seek(0)
    return img_byte_arr

# **************************************************************************
# [추가 기능] B&W(선명한 흑백) 감성 필터링 적용
# **************************************************************************
def apply_bw_filter(image_bytes):
    print("[진행] 3. '선명한 흑백(B&W)' 감성 필터 적용 중...")
    img = Image.open(io.BytesIO(image_bytes)).convert("L")
    enhancer = ImageEnhance.Contrast(img)
    img = enhancer.enhance(1.2) # 흐리멍덩함을 없애기 위해 대비 증가
    
    out_bytes = io.BytesIO()
    img.save(out_bytes, format="JPEG", quality=95)
    return out_bytes.getvalue()

# **************************************************************************
# [추가 기능] Vintage(세피아 템플릿) 감성 필터링 적용
# **************************************************************************
def apply_vintage_filter(image_bytes):
    print("[진행] 3. '따뜻한 빈티지(세피아)' 템플릿 감성 필터 적용 중...")
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    width, height = img.size
    pixels = img.load()
    
    # 세피아 톤 계산식 적용
    for py in range(height):
        for px in range(width):
            r, g, b = img.getpixel((px, py))
            tr = int(0.393 * r + 0.769 * g + 0.189 * b)
            tg = int(0.349 * r + 0.686 * g + 0.168 * b)
            tb = int(0.272 * r + 0.534 * g + 0.131 * b)
            pixels[px, py] = (min(tr, 255), min(tg, 255), min(tb, 255))
            
    # 아날로그 사진처럼 대비와 선명도를 살짝 올림
    enhancer = ImageEnhance.Contrast(img)
    img = enhancer.enhance(1.1)
    
    out_bytes = io.BytesIO()
    img.save(out_bytes, format="JPEG", quality=95)
    return out_bytes.getvalue()

def process_memorial_photo(file_path, apply_scratch_fix=True, mood="color"):
    print(f"\n========== eRUM 추모 사진 복원 파이프라인 시작 ==========")
    if not os.path.exists(file_path):
        return f"❌ 에러: '{file_path}' 파일을 찾을 수 없습니다."

    try:
        # [단계 1] 이미지 최초 로드
        current_image_bytes = resize_image(file_path)
        
        # [단계 2] 내부 고도화 엔진
        if apply_scratch_fix:
            print("[진행] 2. 내부 고도화 엔진(Fine-tuning) 가동 중...")
            img = Image.open(io.BytesIO(current_image_bytes.getvalue())).convert("RGB")
            
            # 보정 로직
            img = ImageEnhance.Sharpness(img).enhance(2.5)
            img = img.filter(ImageFilter.MedianFilter(size=3))
            img = ImageEnhance.Color(img).enhance(1.3)
            
            output_buffer = io.BytesIO()
            img.save(output_buffer, format="JPEG", quality=95)
            current_image_bytes = output_buffer
        else:
            print("[진행] 2. 복원 엔진 생략")
            current_image_bytes.seek(0)
            
        # [단계 3] 감성 필터 적용
        current_image_bytes.seek(0)
        image_data = current_image_bytes.getvalue()
        
        if mood == "color":
            print("[진행] 3. 자연스러운 컬러화 AI 구동 중...")
            output = client.run(
                "cjwbw/deoldify:5c7d5dc6dd8bf75c1acaa8565735e7986bc5b66206b55cca93cb72c9bf15ccaa",
                input={"image": io.BytesIO(image_data)}
            )
            response = requests.get(str(output))
            response.raise_for_status()
            current_image_bytes = io.BytesIO(response.content)
        elif mood == "bw":
            current_image_bytes = io.BytesIO(apply_bw_filter(image_data))
        elif mood == "vintage":
            current_image_bytes = io.BytesIO(apply_vintage_filter(image_data))
        else:
            print(f"⚠️ 경고: 알 수 없는 모드 '{mood}' 입니다. 기본 이미지로 진행합니다.")
            
        # **************************************************************************
        # [추가 기능] 감성 모드 선택형 파이프라인 (color, bw, vintage)
        # **************************************************************************
        if mood == "color":
            print("[진행] 3. 흑백 -> 자연스러운 컬러화(DeOldify) AI 구동...")
            output = client.run(
                "cjwbw/deoldify:5c7d5dc6dd8bf75c1acaa8565735e7986bc5b66206b55cca93cb72c9bf15ccaa",
                input={"image": io.BytesIO(current_image_bytes)}
            )
            response = requests.get(str(output))
            response.raise_for_status()
            current_image_bytes = response.content
        elif mood == "bw":
            current_image_bytes = apply_bw_filter(current_image_bytes)
        elif mood == "vintage":
            current_image_bytes = apply_vintage_filter(current_image_bytes)
            
        # **************************************************************************
        # [추가 기능] 로컬 폴더(image_down) 자동 생성 및 파일 다운로드 저장
        # **************************************************************************
        file_dir, file_name = os.path.split(file_path)
        name, ext = os.path.splitext(file_name)
        download_dir = os.path.join(file_dir, "image_down")
        
        if not os.path.exists(download_dir):
            os.makedirs(download_dir)
            
        save_path = os.path.join(download_dir, f"{name}_fixed_{mood}{ext}")
        
        with open(save_path, 'wb') as f:
            f.write(current_image_bytes)
            
        print(f"🎉 [성공] 모든 파이프라인 완료! 파일 저장 위치:\n👉 {save_path}")
        return save_path

    except Exception as e:
        print(f"❌ 내부 에러 발생: {e}")
        return None

if __name__ == "__main__":
    local_image_path = r"C:\GitHub\04-02. eruso_eternal_memory\backend\api\Replicate_API\image_down\222.jpg"
    
    # ⚙️ 감성 테마 선택 및 물리 복원 옵션 설정
    selected_mood = "vintage" 
    fix_creases = True
    
    process_memorial_photo(local_image_path, apply_scratch_fix=fix_creases, mood=selected_mood)