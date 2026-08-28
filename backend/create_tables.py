# create_tables.py

from app.db import engine, Base
import app.models  # 모델 import 반드시 필요

Base.metadata.create_all(bind=engine)