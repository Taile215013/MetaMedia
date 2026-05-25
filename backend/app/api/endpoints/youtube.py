from fastapi import APIRouter, HTTPException, Query, BackgroundTasks
from fastapi.responses import StreamingResponse, FileResponse
from app.core.downloader import YouTubeEngine
from app.schemas.video import VideoInfoResponse
import asyncio
import json
import threading
import os
from queue import Queue
import subprocess
import urllib.parse

router = APIRouter()
engine = YouTubeEngine()

async def remove_file(file_path: str, delay: int = 900): # 900s = 15 phút
    await asyncio.sleep(delay)
    try:
        if os.path.exists(file_path):
            os.remove(file_path)
            print(f"[*] Đã dọn dẹp file tạm: {file_path}")
    except Exception as e:
        print(f"[!] Lỗi khi dọn dẹp file: {str(e)}")

@router.get("/extract", response_model=VideoInfoResponse)
async def extract_info(url: str = Query(..., examples=["https://www.youtube.com/watch?v=..."])):
    try:
        data = engine.get_info(url)
        return data
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Lỗi lấy thông tin: {str(e)}")

@router.get("/download")
async def download_video(
    video_id: str, 
    format_id: str, 
    background_tasks: BackgroundTasks,
    is_audio: bool = False,
    ext: str = "mp4",
    quality: str = ""
):
    url = f"https://www.youtube.com/watch?v={video_id}"
    queue = Queue()
    
    def progress_hook(d):
        if d['status'] == 'downloading':
            progress = {
                "status": "downloading",
                "percentage": d.get('_percent_str', '0%').strip(),
                "speed": d.get('_speed_str', '0B/s').strip(),
                "eta": d.get('_eta_str', '0s').strip(),
                "downloaded_bytes": d.get('downloaded_bytes', 0),
                "total_bytes": d.get('total_bytes', 0) or d.get('total_bytes_estimate', 0)
            }
            print(f"[DEBUG] Tiến độ: {progress['percentage']} - Tốc độ: {progress['speed']}")
            queue.put(json.dumps(progress))

    def run_download():
        try:
            opts = engine.get_download_options(
                format_id=format_id,
                is_audio=is_audio,
                extension=ext,
                quality_label=quality,
                progress_hook=progress_hook
            )
            print(f"[*] Bắt đầu tải video: {url}")
            final_path = engine.download(url, opts)
            filename = os.path.basename(final_path)
            
            # Lên lịch xóa file sau 15 phút (Đã comment theo yêu cầu người dùng)
            # background_tasks.add_task(remove_file, final_path)
            
            queue.put(json.dumps({
                "status": "finished", 
                "percentage": "100%",
                "filename": filename
            }))
        except Exception as e:
            queue.put(json.dumps({"status": "error", "message": str(e)}))
        finally:
            queue.put(None)

    thread = threading.Thread(target=run_download)
    thread.start()
    
    # Gửi ngay phản hồi đầu tiên để FE biết đã kết nối thành công
    queue.put(json.dumps({"status": "downloading", "percentage": "Đang kết nối...", "speed": "0B/s", "eta": "..."}))

    async def event_generator():
        while True:
            data = await asyncio.to_thread(queue.get)
            if data is None:
                break
            yield f"data: {data}\n\n"
            await asyncio.sleep(0.1)

    return StreamingResponse(event_generator(), media_type="text/event-stream")

@router.get("/stream")
async def stream_video(
    video_id: str,
    format_id: str,
    is_audio: bool = False,
    ext: str = "mp4"
):
    url = f"https://www.youtube.com/watch?v={video_id}"
    
    try:
        # Lấy thông tin video để lấy tiêu đề file
        info = engine.get_info(url)
        title = info.get("title", "video")
        # Chuẩn hóa tên file (loại bỏ ký tự đặc biệt)
        safe_title = "".join([c for c in title if c.isalnum() or c in " .-_"]).strip()
        filename = f"{safe_title}.{ext}"
        # Encode tên file để tránh lỗi header với tiếng Việt
        encoded_filename = urllib.parse.quote(filename)

        cmd = engine.get_stream_command(url, format_id, ext, is_audio)
        
        # Chạy subprocess
        process = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, # Bỏ qua log tiến độ trên server để tránh spam
            bufsize=10**6 # 1MB buffer
        )

        def iterfile():
            try:
                while True:
                    chunk = process.stdout.read(1024 * 64) # Đọc từng đoạn 64KB
                    if not chunk:
                        break
                    yield chunk
            finally:
                process.terminate() # Đảm bảo tắt process khi đóng connection

        return StreamingResponse(
            iterfile(),
            media_type="application/octet-stream",
            headers={
                "Content-Disposition": f"attachment; filename*=UTF-8''{encoded_filename}"
            }
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Lỗi stream: {str(e)}")

@router.get("/files/{filename}")
async def get_file(filename: str):
    file_path = os.path.join(engine.downloads_dir, filename)
    print(f"[*] Yêu cầu tải file: {filename}")
    
    if not os.path.exists(file_path):
        print(f"[!] File không tồn tại trên ổ cứng: {file_path}")
        raise HTTPException(status_code=404, detail="File không tồn tại")
        
    # Mã hóa tên file để trình duyệt hiểu đúng (đặc biệt quan trọng với Emoji/Ký tự lạ)
    encoded_filename = urllib.parse.quote(filename)
    
    return FileResponse(
        path=file_path,
        media_type='application/octet-stream',
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{encoded_filename}"
        }
    )