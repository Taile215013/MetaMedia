import os
import uuid
import shutil
import json
import asyncio
import traceback
from typing import Optional
from fastapi import APIRouter, UploadFile, File, BackgroundTasks, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from app.core.engine_factory import UpscalerFactory

router = APIRouter()

import tempfile

# Di chuyển TEMP_DIR ra ngoài project để tránh bị uvicorn --reload quét trúng khi tạo hàng ngàn file ảnh tạm
TEMP_DIR = os.path.join(tempfile.gettempdir(), "metamediapro_upscale_processing")
os.makedirs(TEMP_DIR, exist_ok=True)

# Bộ nhớ tạm lưu tiến trình (Job ID -> Status)
progress_store = {}

def cleanup_temp_dir(dir_path: str):
    """Xóa vĩnh viễn thư mục tạm sau khi tải xong (Zero-Trace)"""
    if os.path.exists(dir_path):
        shutil.rmtree(dir_path, ignore_errors=True)
        print(f"[*] Đã dọn dẹp sạch sẽ thư mục bảo mật: {dir_path}")

@router.get("/progress/{job_id}")
async def get_progress(job_id: str):
    """Endpoint SSE để Frontend theo dõi tiến trình"""
    async def event_generator():
        while True:
            status = progress_store.get(job_id, {"status": "waiting", "progress": 0, "message": "Khởi tạo..."})
            yield f"data: {json.dumps(status, ensure_ascii=False)}\n\n"
            if status["status"] in ["completed", "failed"]:
                # Để lại log một lát rồi xóa khỏi bộ nhớ
                await asyncio.sleep(5)
                if job_id in progress_store: del progress_store[job_id]
                break
            await asyncio.sleep(0.5)
    return StreamingResponse(event_generator(), media_type="text/event-stream")

@router.post("/upload-metadata")
async def upload_for_metadata(file: UploadFile = File(...)):
    """Upload file để lấy thông tin trước khi xử lý"""
    ext = os.path.splitext(file.filename)[1].lower()
    job_id = str(uuid.uuid4())
    job_dir = os.path.join(TEMP_DIR, job_id)
    os.makedirs(job_dir, exist_ok=True)
    
    input_path = os.path.join(job_dir, f"input{ext}")
    
    try:
        with open(input_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        
        engine = UpscalerFactory.get_engine()
        info = engine.get_media_info(input_path)
        if not info:
            info = {
                "size_mb": round(os.path.getsize(input_path) / (1024 * 1024), 2),
                "extension": ext
            }
            
        return {
            "job_id": job_id,
            "metadata": info
        }
    except Exception as e:
        cleanup_temp_dir(job_dir)
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/image")
def upscale_image_api(
    background_tasks: BackgroundTasks, 
    job_id: str,
    model: str = "realesrgan-x4plus",
    scale: float = 4.0,
    format: str = "png",
    engine_type: str = "ncnn",
    # Pro Settings
    brightness: int = 0,
    contrast: int = 0,
    saturation: int = 0,
    gamma: float = 1.0,
    sharpness: int = 0,
    grain: int = 0,
    face_enhancement: bool = False
):
    job_dir = os.path.join(TEMP_DIR, job_id)
    if not os.path.exists(job_dir):
        raise HTTPException(status_code=404, detail="Job không tồn tại hoặc đã hết hạn. Vui lòng upload lại file.")

    files = [f for f in os.listdir(job_dir) if f.startswith("input")]
    if not files:
        raise HTTPException(status_code=404, detail="Không tìm thấy file input. Vui lòng upload lại file.")
    
    input_path = os.path.join(job_dir, files[0])
    output_filename = f"output_upscaled.{format.lower()}"
    output_path = os.path.join(job_dir, output_filename)

    def on_prog(msg, p):
        progress_store[job_id] = {"status": "processing", "progress": p, "message": msg}

    pro_settings = {
        "brightness": brightness,
        "contrast": contrast,
        "saturation": saturation,
        "gamma": gamma,
        "sharpness": sharpness,
        "grain": grain,
        "face_enhancement": face_enhancement
    }

    try:
        on_prog("Bắt đầu AI Upscale (Pro Engine)...", 5)
        engine = UpscalerFactory.get_engine(engine_type)
        success = engine.upscale_image(
            input_path, output_path, 
            model=model, scale=scale, 
            pro_settings=pro_settings,
            progress_callback=on_prog
        )
        if not success:
            raise Exception("AI Processing failed")

        on_prog("Hoàn tất!", 100)
        progress_store[job_id]["status"] = "completed"

        background_tasks.add_task(cleanup_temp_dir, job_dir)

        media_type = f"image/{format.lower()}"
        if format.lower() == "jpg": media_type = "image/jpeg"

        return FileResponse(
            output_path, 
            media_type=media_type, 
            filename=f"MetaMediaPro_Upscaled_{job_id[:8]}.{format.lower()}"
        )
    except Exception as e:
        import traceback
        traceback.print_exc()
        progress_store[job_id] = {"status": "failed", "progress": 0, "message": str(e)}
        cleanup_temp_dir(job_dir)
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/video")
def upscale_video_api(
    background_tasks: BackgroundTasks, 
    job_id: str,
    model: str = "realesr-animevideov3",
    scale: float = 4.0,
    fps: Optional[int] = None,
    format: str = "mp4",
    engine_type: str = "ncnn",
    # Pro Settings
    brightness: int = 0,
    contrast: int = 0,
    saturation: int = 0,
    gamma: float = 1.0,
    sharpness: int = 0,
    grain: int = 0,
    face_enhancement: bool = False
):
    job_dir = os.path.join(TEMP_DIR, job_id)
    if not os.path.exists(job_dir):
        raise HTTPException(status_code=404, detail="Job không tồn tại hoặc đã hết hạn. Vui lòng upload lại file.")

    files = [f for f in os.listdir(job_dir) if f.startswith("input")]
    if not files:
        raise HTTPException(status_code=404, detail="Không tìm thấy file input. Vui lòng upload lại file.")
    
    input_path = os.path.join(job_dir, files[0])
    output_filename = f"output_upscaled.{format.lower()}"
    output_path = os.path.join(job_dir, output_filename)

    def on_prog(msg, p):
        progress_store[job_id] = {"status": "processing", "progress": p, "message": msg}

    pro_settings = {
        "brightness": brightness,
        "contrast": contrast,
        "saturation": saturation,
        "gamma": gamma,
        "sharpness": sharpness,
        "grain": grain,
        "face_enhancement": face_enhancement
    }

    try:
        on_prog(f"Đang khởi tạo Pipeline ({engine_type.upper()})...", 2)
        engine = UpscalerFactory.get_engine(engine_type)
        success = engine.upscale_video(
            input_path, output_path, job_dir, 
            model=model, scale=scale, target_fps=fps,
            pro_settings=pro_settings,
            progress_callback=on_prog
        )
        if not success:
            raise Exception("AI Video Processing failed")

        on_prog("Hoàn tất!", 100)
        progress_store[job_id]["status"] = "completed"

        background_tasks.add_task(cleanup_temp_dir, job_dir)

        return FileResponse(
            output_path, 
            media_type=f"video/{format.lower()}", 
            filename=f"MetaMediaPro_Upscaled_{job_id[:8]}.{format.lower()}"
        )
    except Exception as e:
        error_detail = traceback.format_exc()
        print("\n" + "="*50)
        print("   [!] LỖI BACKEND (TRACEBACK) - VIDEO:")
        print(error_detail)
        print("="*50 + "\n")
        progress_store[job_id] = {"status": "failed", "progress": 0, "message": str(e)}
        cleanup_temp_dir(job_dir)
        raise HTTPException(status_code=500, detail=f"Lỗi AI Video: {str(e)}")




