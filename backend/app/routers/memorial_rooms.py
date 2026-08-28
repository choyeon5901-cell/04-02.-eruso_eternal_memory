from fastapi import UploadFile, File
import shutil
import os
from app.models.memorial_photo import MemorialPhoto

UPLOAD_DIR = "app/uploads"

if not os.path.exists(UPLOAD_DIR):
    os.makedirs(UPLOAD_DIR)

@router.post("/{room_id}/upload")
def upload_image(room_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    file_path = f"{UPLOAD_DIR}/{file.filename}"

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    photo = MemorialPhoto(
        room_id=room_id,
        image_url=file_path
    )

    db.add(photo)
    db.commit()

    return {"url": file_path}    

@router.get("/{room_id}/photos")
def get_photos(room_id: int, db: Session = Depends(get_db)):
    return db.query(MemorialPhoto).filter(MemorialPhoto.room_id == room_id).all()