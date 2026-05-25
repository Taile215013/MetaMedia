import os
import subprocess
import shutil
import json
import time
from typing import Optional
import numpy as np
import cv2

try:
    import onnxruntime as ort
except ImportError:
    ort = None

from app.core.config import settings
from app.core.base_upscaler import BaseUpscalerEngine

class ONNXUpscalerEngine(BaseUpscalerEngine):
    def __init__(self):
        # Thiết lập FFmpeg
        self.ffmpeg_path = settings.ffmpeg_path
        self.ffmpeg_exe = "ffmpeg"
        self.ffprobe_exe = "ffprobe"

        if self.ffmpeg_path:
            self.ffmpeg_path = os.path.normpath(self.ffmpeg_path)
            bin_dir = self.ffmpeg_path if os.path.isdir(self.ffmpeg_path) else os.path.dirname(self.ffmpeg_path)
            
            if bin_dir not in os.environ["PATH"]:
                os.environ["PATH"] = bin_dir + os.pathsep + os.environ["PATH"]

            potential_ffmpeg = os.path.join(bin_dir, "ffmpeg.exe")
            if os.path.exists(potential_ffmpeg):
                self.ffmpeg_exe = potential_ffmpeg
                
            potential_ffprobe = os.path.join(bin_dir, "ffprobe.exe")
            if os.path.exists(potential_ffprobe):
                self.ffprobe_exe = potential_ffprobe

        self.bin_dir = r"D:\IT\AI\Python\MetaMediaPro_v2\backend\bin"
        print(f"[*] ONNXUpscalerEngine initialized. FFmpeg: {self.ffmpeg_exe}")

    def get_media_info(self, path: str):
        """Lấy thông tin kỹ thuật của file (sử dụng chung FFprobe logic)"""
        cmd = [
            self.ffprobe_exe,
            "-v", "error",
            "-select_streams", "v:0",
            "-show_entries", "stream=width,height,r_frame_rate,duration,codec_name",
            "-of", "json",
            path
        ]
        try:
            result = subprocess.run(cmd, check=True, capture_output=True, shell=False, encoding='utf-8', errors='replace')
            data = json.loads(result.stdout)
            if not data.get("streams"): return None
            
            stream = data["streams"][0]
            fps_raw = stream.get("r_frame_rate", "0/0")
            if "/" in fps_raw:
                num, den = map(float, fps_raw.split("/"))
                fps = round(num / den, 2) if den != 0 else 0
            else:
                fps = float(fps_raw)

            return {
                "width": stream.get("width"),
                "height": stream.get("height"),
                "fps": fps,
                "fps_raw": fps_raw,
                "duration": round(float(stream.get("duration", 0)), 2),
                "codec": stream.get("codec_name"),
                "size_mb": round(os.path.getsize(path) / (1024 * 1024), 2)
            }
        except Exception as e:
            print(f"[!] ONNX Engine Error probe: {e}")
            return None

    def _get_video_fps(self, video_path: str) -> str:
        cmd = [
            self.ffprobe_exe, "-v", "error", "-select_streams", "v",
            "-of", "default=noprint_wrappers=1:nokey=1",
            "-show_entries", "stream=r_frame_rate", video_path
        ]
        try:
            result = subprocess.run(cmd, check=True, capture_output=True, shell=False, encoding='utf-8', errors='replace')
            fps = result.stdout.strip()
            return fps if fps else "30/1"
        except Exception:
            return "30/1"

    def _apply_pro_post_processing(self, img: np.ndarray, settings: dict) -> np.ndarray:
        """Áp dụng các tinh chỉnh Pro bằng OpenCV/NumPy tốc độ cao."""
        if not settings: return img
        
        # 1. Chỉnh Brightness & Contrast
        # brightness: -100 to 100, contrast: -100 to 100
        brightness = settings.get("brightness", 0)
        contrast = settings.get("contrast", 0)
        
        if brightness != 0 or contrast != 0:
            f = 131 * (contrast + 127) / (127 * (131 - contrast))
            alpha_c = f
            gamma_c = 127 * (1 - f)
            img = cv2.addWeighted(img, alpha_c, img, 0, gamma_c + brightness)

        # 2. Chỉnh Saturation
        saturation = settings.get("saturation", 0)
        if saturation != 0:
            hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
            hsv[:, :, 1] = hsv[:, :, 1] * (1.0 + saturation / 100.0)
            hsv[:, :, 1] = np.clip(hsv[:, :, 1], 0, 255)
            img = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)

        # 3. Gamma Correction
        gamma = settings.get("gamma", 1.0)
        if gamma != 1.0:
            invGamma = 1.0 / gamma
            table = np.array([((i / 255.0) ** invGamma) * 255 for i in np.arange(0, 256)]).astype("uint8")
            img = cv2.LUT(img, table)

        # 4. Sharpness (Unsharp Mask)
        sharpness = settings.get("sharpness", 0)
        if sharpness > 0:
            gaussian_3 = cv2.GaussianBlur(img, (0, 0), 2.0)
            img = cv2.addWeighted(img, 1.0 + (sharpness / 100.0), gaussian_3, -(sharpness / 100.0), 0)

        # 5. Film Grain
        grain = settings.get("grain", 0)
        if grain > 0:
            noise = np.random.normal(0, grain, img.shape).astype(np.int16)
            img = np.clip(img.astype(np.int16) + noise, 0, 255).astype(np.uint8)

        return img

    def _process_frame(self, session, input_name, img_path, out_path, model_scale=4, settings=None):
        img = cv2.imread(img_path, cv2.IMREAD_COLOR)
        if img is None: return
        
        # --- NÂNG CẤP SIÊU TỐC: Tăng Tile Size lên 512 hoặc hơn ---
        input_shape = session.get_inputs()[0].shape
        # Ưu tiên tile lớn để giảm số lượt chạy AI
        tile_size = 512 
        
        # Kiểm tra nếu model có giới hạn cứng (fixed input)
        if len(input_shape) == 4 and isinstance(input_shape[2], int) and input_shape[2] > 0:
            # Nếu model fixed 128, ta buộc phải theo 128
            tile_size = input_shape[2]
        
        # tile_pad nên đủ lớn để triệt tiêu seams (ô vuông)
        tile_pad = 32
        h, w, c = img.shape
        
        # TỐI ƯU: Nếu ảnh đủ nhỏ, xử lý nguyên khối (Zero-Tiling) cho nhanh
        if h <= tile_size and w <= tile_size:
            # Pad cho đủ tile_size
            img_padded = cv2.copyMakeBorder(img, 0, tile_size - h, 0, tile_size - w, cv2.BORDER_REFLECT_101)
            tile_rgb = cv2.cvtColor(img_padded, cv2.COLOR_BGR2RGB)
            tile_tensor = (tile_rgb.astype(np.float32) / 255.0).transpose(2, 0, 1)[np.newaxis, ...]
            
            out_tensor = session.run(None, {input_name: tile_tensor})[0]
            out_tile = (np.squeeze(out_tensor, 0).clip(0, 1).transpose(1, 2, 0) * 255.0).round().astype(np.uint8)
            out_img = cv2.cvtColor(out_tile, cv2.COLOR_RGB2BGR)[:h * model_scale, :w * model_scale]
            
            # Áp dụng hậu kỳ Pro
            out_img = self._apply_pro_post_processing(out_img, settings)
            cv2.imwrite(out_path, out_img)
            return

        # --- LOGIC TILING ĐÃ TỐI ƯU ---
        img_padded = cv2.copyMakeBorder(img, tile_pad, tile_pad, tile_pad, tile_pad, cv2.BORDER_REFLECT_101)
        out_img = np.zeros((h * model_scale, w * model_scale, c), dtype=np.uint8)
        stride = tile_size - 2 * tile_pad
        
        for y in range(0, h, stride):
            for x in range(0, w, stride):
                tile = img_padded[y : y + tile_size, x : x + tile_size]
                
                # Check shape (dành cho model fixed input)
                if tile.shape[0] != tile_size or tile.shape[1] != tile_size:
                    tile = cv2.copyMakeBorder(tile, 0, tile_size - tile.shape[0], 0, tile_size - tile.shape[1], cv2.BORDER_REFLECT_101)

                tile_tensor = (cv2.cvtColor(tile, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0).transpose(2, 0, 1)[np.newaxis, ...]
                out_tensor = session.run(None, {input_name: tile_tensor})[0]
                
                out_tile = (np.squeeze(out_tensor, 0).clip(0, 1).transpose(1, 2, 0) * 255.0).round().astype(np.uint8)
                out_tile = cv2.cvtColor(out_tile, cv2.COLOR_RGB2BGR)
                
                start_p = tile_pad * model_scale
                real_h, real_w = min(stride, h - y), min(stride, w - x)
                valid_tile = out_tile[start_p : start_p + real_h * model_scale, start_p : start_p + real_w * model_scale]
                
                out_img[y * model_scale : y * model_scale + valid_tile.shape[0], x * model_scale : x * model_scale + valid_tile.shape[1]] = valid_tile
                
        # Áp dụng hậu kỳ Pro cho toàn bộ ảnh kết quả (nhanh hơn xử lý từng tile)
        out_img = self._apply_pro_post_processing(out_img, settings)
        cv2.imwrite(out_path, out_img)

    def upscale_image(self, input_path: str, output_path: str, model: str = "realesrgan-x4plus", scale: float = 4.0, pro_settings=None, progress_callback=None):
        if progress_callback: progress_callback("Đang khởi động NPU/GPU qua ONNX...", 10)
        
        try:
            if scale <= 1.0:
                if progress_callback: progress_callback("Đang thay đổi kích thước (FFmpeg/OpenCV)...", 50)
                img = cv2.imread(input_path)
                h, w = img.shape[:2]
                new_w, new_h = int(w * scale), int(h * scale)
                resized = cv2.resize(img, (new_w, new_h), interpolation=cv2.INTER_LANCZOS4)
                # Áp dụng hậu kỳ kể cả khi không upscale
                resized = self._apply_pro_post_processing(resized, pro_settings)
                cv2.imwrite(output_path, resized)
                if progress_callback: progress_callback("Hoàn tất!", 100)
                return True

            if ort is None:
                raise Exception("Thư viện onnxruntime chưa được cài đặt!")
            
            # Tự động tìm file model
            model_path = os.path.join(self.bin_dir, f"{model}.onnx")
            if not os.path.exists(model_path):
                fallback_path = os.path.join(self.bin_dir, "real-esrgan-x4plus-128.onnx")
                if os.path.exists(fallback_path):
                    model_path = fallback_path
                else:
                    raise Exception(f"Không tìm thấy file model: {model_path}")

            print(f"[ONNX_ENGINE] Đang load model: {model_path}")
            # Ưu tiên DirectML (AMD/Intel GPU) rồi mới đến CPU
            session = ort.InferenceSession(model_path, providers=['DmlExecutionProvider', 'CPUExecutionProvider'])
            input_name = session.get_inputs()[0].name
            
            if progress_callback: progress_callback("AI đang xử lý ảnh (Siêu tốc)...", 50.0)
            
            # AI model của ta mặc định upscale x4
            ai_scale = 4
            self._process_frame(session, input_name, input_path, output_path, model_scale=ai_scale, settings=pro_settings)

            # Nếu user yêu cầu tỷ lệ khác 4.0, dùng OpenCV resize lại từ x4
            if scale != float(ai_scale):
                if progress_callback: progress_callback("Đang tinh chỉnh kích thước...", 95.0)
                img = cv2.imread(output_path)
                h, w = img.shape[:2]
                adjust = scale / float(ai_scale)
                new_w, new_h = int(w * adjust), int(h * adjust)
                resized = cv2.resize(img, (new_w, new_h), interpolation=cv2.INTER_LANCZOS4)
                cv2.imwrite(output_path, resized)

            if progress_callback: progress_callback("Hoàn tất!", 100)
            return True
        except Exception as e:
            raise e

    def upscale_video(self, input_path: str, output_path: str, temp_dir: str, 
                     model: str = "realesr-animevideov3", scale: float = 4.0, 
                     target_fps: Optional[int] = None, pro_settings=None, progress_callback=None):
        
        frames_in_dir = os.path.join(temp_dir, "frames_in")
        frames_out_dir = os.path.join(temp_dir, "frames_out")
        audio_path = os.path.join(temp_dir, "audio.aac")
        
        os.makedirs(frames_in_dir, exist_ok=True)
        os.makedirs(frames_out_dir, exist_ok=True)

        try:
            original_fps = self._get_video_fps(input_path)
            fps_to_use = str(target_fps) if target_fps else original_fps
            
            if scale <= 1.0:
                if progress_callback: progress_callback("Đang xử lý Video (Downscale)...", 10)
                merge_cmd = [self.ffmpeg_exe, "-i", input_path]
                if target_fps: merge_cmd.extend(["-r", str(target_fps)])
                merge_cmd.extend(["-vf", f"scale=iw*{scale}:ih*{scale}"])
                merge_cmd.extend(["-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "copy", "-y", output_path])
                res = subprocess.run(merge_cmd, capture_output=True, shell=False)
                if res.returncode != 0: raise Exception("FFmpeg Resize Error")
                if progress_callback: progress_callback("Hoàn thành!", 100)
                return True

            # 1. Tách Audio
            if progress_callback: progress_callback("ONNX Giai đoạn 1/4: Trích xuất âm thanh...", 5)
            subprocess.run([
                self.ffmpeg_exe, "-i", input_path, "-vn", "-acodec", "copy", "-y", audio_path
            ], capture_output=True, shell=False)
            has_audio = os.path.exists(audio_path)

            # 2. Tách Frames
            if progress_callback: progress_callback("ONNX Giai đoạn 2/4: Giải mã khung hình...", 15)
            frame_pattern_in = os.path.join(frames_in_dir, "%08d.jpg")
            extract_cmd = [self.ffmpeg_exe, "-i", input_path]
            if target_fps: extract_cmd.extend(["-r", str(target_fps)])
            extract_cmd.extend(["-qscale:v", "2", "-y", frame_pattern_in])
            res_extract = subprocess.run(extract_cmd, capture_output=True, shell=False)
            if res_extract.returncode != 0:
                raise Exception("FFmpeg Extract Error")

            # 3. Chạy ONNX Model
            if progress_callback: progress_callback("ONNX Giai đoạn 3/4: Khởi động NPU/GPU...", 25)
            
            if ort is None:
                raise Exception("Thư viện onnxruntime chưa được cài đặt!")
                
            model_path = os.path.join(self.bin_dir, f"{model}.onnx")
            if not os.path.exists(model_path):
                fallback_path = os.path.join(self.bin_dir, "real-esrgan-x4plus-128.onnx")
                if os.path.exists(fallback_path):
                    model_path = fallback_path
                else:
                    raise Exception(f"Không tìm thấy file model: {model_path}")

            print(f"[ONNX_ENGINE] Đang load model: {model_path}")
            session = ort.InferenceSession(model_path, providers=['DmlExecutionProvider', 'CPUExecutionProvider'])
            input_name = session.get_inputs()[0].name

            from concurrent.futures import ThreadPoolExecutor
            
            frames = sorted([f for f in os.listdir(frames_in_dir) if f.endswith('.jpg')])
            total_frames = len(frames)
            
            # TỐI ƯU SONG SONG: Chạy nhiều khung hình cùng lúc (tùy theo VRAM)
            # Với GPU Laptop thông thường, 2-4 luồng là tối ưu nhất
            max_workers = 4 
            
            def process_single_frame(i, frame):
                in_path = os.path.join(frames_in_dir, frame)
                out_path = os.path.join(frames_out_dir, frame)
                
                # CHỈ CHẠY AI (Không chạy hậu kỳ ở đây để tăng tốc)
                ai_scale = 4
                self._process_frame(session, input_name, in_path, out_path, model_scale=ai_scale, settings=None)
                
                if progress_callback and i % 5 == 0:
                    overall_percent = ((i + 1) / total_frames) * 100.0
                    mapped_progress = 25 + (overall_percent * 0.6)
                    progress_callback(f"AI đang xử lý: {i}/{total_frames} khung hình", round(mapped_progress, 2))

            if progress_callback: progress_callback(f"Đang bắt đầu xử lý song song ({max_workers} luồng)...", 25)
            with ThreadPoolExecutor(max_workers=max_workers) as executor:
                for i, frame in enumerate(frames):
                    executor.submit(process_single_frame, i, frame)

            # 4. Ghép Video & Áp dụng Hậu kỳ Pro qua FFmpeg Filters (Siêu tốc)
            if progress_callback: progress_callback("ONNX Giai đoạn 4/4: Đang nén và hậu kỳ Pro (Siêu tốc)...", 90)
            frame_pattern_out = os.path.join(frames_out_dir, "%08d.jpg")
            
            # Xây dựng chuỗi bộ lọc FFmpeg (Speed optimized)
            filters = []
            
            # Scale adjustment (nếu cần)
            if scale != 4.0:
                adjust = scale / 4.0
                filters.append(f"scale=iw*{adjust}:ih*{adjust}")
            
            filters.append("format=yuv420p")
            
            if pro_settings:
                # Color Correction: eq filter
                # brightness (-1.0 to 1.0), contrast (1.0 default), saturation (1.0 default), gamma (1.0 default)
                b = pro_settings.get("brightness", 0) / 100.0
                c = 1.0 + (pro_settings.get("contrast", 0) / 100.0)
                s = 1.0 + (pro_settings.get("saturation", 0) / 100.0)
                g = pro_settings.get("gamma", 1.0)
                filters.append(f"eq=brightness={b}:contrast={c}:saturation={s}:gamma={g}")
                
                # Sharpness: unsharp
                sh = pro_settings.get("sharpness", 0)
                if sh > 0:
                    amount = sh / 50.0 # Map 0-100 to approx 0-2.0
                    filters.append(f"unsharp=5:5:{amount}:5:5:0.0")
                
                # Film Grain: noise
                grain = pro_settings.get("grain", 0)
                if grain > 0:
                    filters.append(f"noise=alls={grain}:allf=t+u")

            merge_cmd = [
                self.ffmpeg_exe, "-framerate", fps_to_use, "-i", frame_pattern_out
            ]
            if has_audio: merge_cmd.extend(["-i", audio_path])
            
            merge_cmd.extend(["-vf", ",".join(filters)])
            merge_cmd.extend([
                "-c:v", "libx264", "-crf", "20", "-preset", "faster"
            ])
            
            if has_audio:
                merge_cmd.extend(["-c:a", "aac", "-b:a", "192k", "-shortest"])
            else:
                merge_cmd.extend(["-an"])

            merge_cmd.extend(["-y", output_path])
            
            res_merge = subprocess.run(merge_cmd, capture_output=True, shell=False)
            if res_merge.returncode != 0:
                raise Exception(f"FFmpeg Merge Error: {res_merge.stderr.decode(errors='replace')}")

            if progress_callback: progress_callback("Hoàn thành!", 100)
            return True

        except Exception as e:
            raise e
        finally:
            shutil.rmtree(frames_in_dir, ignore_errors=True)
            shutil.rmtree(frames_out_dir, ignore_errors=True)
            if os.path.exists(audio_path):
                os.remove(audio_path)
