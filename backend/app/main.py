# from fastapi import FastAPI, Query, HTTPException
# from fastapi.middleware.cors import CORSMiddleware
# from app.core.downloader import YouTubeEngine
#
# app = FastAPI(title="Meta Media Pro API")
#
# # QUAN TRỌNG: Cho phép Next.js (cổng 3000) gọi tới Backend (cổng 8000)
# app.add_middleware(
#     CORSMiddleware,
#     allow_origins=["http://localhost:3000"],
#     allow_methods=["*"],
#     allow_headers=["*"],
# )
#
# # Khởi tạo Engine (Thay đường dẫn FFmpeg của bạn vào đây)
# ffmpeg_path = r'D:\Downloads\...\bin'
# engine = YouTubeEngine(ffmpeg_path)
#
# @app.get("/")
# def read_root():
#     return {"message": "Chào mừng tới Meta Media Pro API"}
#
# @app.get("/api/extract")
# def extract_video(url: str = Query(..., description="Link YouTube cần lấy thông tin")):
#     try:
#         info = engine.get_info(url)
#         # Trả về JSON cho Frontend
#         return {
#             "id": info.get("id"),
#             "title": info.get("title"),
#             "thumbnail": info.get("thumbnail"),
#             "uploader": info.get("uploader"),
#             "duration": info.get("duration_string"),
#             "formats": [f for f in info.get("formats") if f.get("vcodec") != "none"] # Lọc các định dạng video
#         }
#     except Exception as e:

#         raise HTTPException(status_code=400, detail=str(e))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.endpoints import youtube, upscale  # Import router đã tách

app = FastAPI(title="Meta Media Pro API", version="2.0")

# Cấu hình CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Đăng ký Router
app.include_router(youtube.router, prefix="/api", tags=["YouTube"])
app.include_router(upscale.router, prefix="/api/upscale", tags=["Upscale"])

@app.get("/")
def home():
    return {"status": "Backend is running", "docs": "/docs"}