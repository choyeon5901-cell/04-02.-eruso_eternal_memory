"""
PC 탐색기에서 추모관 사진 직접 등록 스크립트
=========================================
사용법:
  1. upload_input/ 폴더에 사진 파일 복사 (1.jpg, 2.jpg, 3.jpg ... 순서대로)
  2. python upload_photos.py --room_id <추모관ID>
  3. 등록 완료 후 upload_input/ 폴더는 자동 비워짐

옵션:
  --room_id  : 추모관 ID (필수)
  --start_at : 시작 순번 (기본값: 기존 사진 수 + 1)
  --clear    : 기존 사진 모두 삭제 후 새로 등록
"""
import sys
import os
import shutil
import argparse
import uuid

# 프로젝트 경로 설정
ROOT    = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.join(ROOT, "backend")
sys.path.insert(0, BACKEND)

from app.db import SessionLocal
from app.models.memorial_photo import MemorialPhoto
from app.models.memorial_room  import MemorialRoom

INPUT_DIR  = os.path.join(ROOT, "upload_input")
UPLOAD_DIR = os.path.join(BACKEND, "uploads", "memorial_photos")

os.makedirs(INPUT_DIR,  exist_ok=True)
os.makedirs(UPLOAD_DIR, exist_ok=True)

ALLOWED_EXT = {".jpg", ".jpeg", ".png", ".gif", ".webp"}

def main():
    parser = argparse.ArgumentParser(description="추모관 사진 직접 등록")
    parser.add_argument("--room_id", type=int, required=True, help="추모관 ID")
    parser.add_argument("--start_at", type=int, default=None, help="시작 순번")
    parser.add_argument("--clear", action="store_true", help="기존 사진 삭제 후 등록")
    args = parser.parse_args()

    # 입력 폴더 파일 수집 (이름 순 정렬 → 1.jpg, 2.jpg, 3.jpg 순서 보장)
    files = sorted([
        f for f in os.listdir(INPUT_DIR)
        if os.path.splitext(f)[1].lower() in ALLOWED_EXT
    ])

    if not files:
        print(f"[!] upload_input/ 폴더에 사진이 없습니다.")
        print(f"    폴더 경로: {INPUT_DIR}")
        sys.exit(1)

    print(f"\n등록할 사진 {len(files)}장:")
    for i, f in enumerate(files, 1):
        print(f"  [{i}] {f}")

    db = SessionLocal()
    try:
        room = db.query(MemorialRoom).filter(MemorialRoom.id == args.room_id).first()
        if not room:
            print(f"[오류] 추모관 ID {args.room_id}를 찾을 수 없습니다.")
            sys.exit(1)

        print(f"\n추모관: [{room.id}] {room.title}")

        if args.clear:
            deleted = db.query(MemorialPhoto).filter(MemorialPhoto.room_id == args.room_id).all()
            print(f"기존 사진 {len(deleted)}장 삭제...")
            for p in deleted:
                db.delete(p)
            db.commit()
            start_order = 1
        else:
            count = db.query(MemorialPhoto).filter(MemorialPhoto.room_id == args.room_id).count()
            start_order = args.start_at if args.start_at else count + 1

        print(f"\n업로드 시작 (순번 {start_order}부터)...\n")
        registered = []

        for i, fname in enumerate(files):
            src  = os.path.join(INPUT_DIR, fname)
            ext  = os.path.splitext(fname)[1].lower()
            new_name = f"{uuid.uuid4().hex}{ext}"
            dst  = os.path.join(UPLOAD_DIR, new_name)

            shutil.copy2(src, dst)

            order = start_order + i
            photo = MemorialPhoto(
                room_id    = args.room_id,
                image_url  = f"/uploads/memorial_photos/{new_name}",
                sort_order = order,
                caption    = os.path.splitext(fname)[0],  # 파일명을 캡션으로
            )
            db.add(photo)
            registered.append((order, fname, new_name))
            print(f"  [OK] [{order}] {fname} → {new_name}")

        # 첫 사진이면 추모관 대표 이미지로 설정
        if not room.image_url and registered:
            first = registered[0][2]
            room.image_url = f"/uploads/memorial_photos/{first}"
            print(f"\n  [*] 대표 이미지 설정: {first}")

        db.commit()
        print(f"\n[OK] 완료! {len(registered)}장 등록됨 (추모관 {args.room_id})")

        # upload_input 비우기
        for f in files:
            os.remove(os.path.join(INPUT_DIR, f))
        print("[DIR] upload_input/ 폴더 비움")

    finally:
        db.close()


if __name__ == "__main__":
    main()
