import os
import subprocess
import shutil
import json
from typing import Optional

from app.core.config import settings
from app.core.base_upscaler import BaseUpscalerEngine

class NCNNUpscalerEngine(BaseUpscalerEngine):
    def __init__(self):
        # 1. Setup FFmpeg (dùng chung với YouTube downloader)
        self.ffmpeg_path = settings.ffmpeg_path
        self.ffmpeg_exe = "ffmpeg"
        self.ffprobe_exe = "ffprobe"

        if self.ffmpeg_path:
            self.ffmpeg_path = os.path.normpath(self.ffmpeg_path)
            bin_dir = self.ffmpeg_path if os.path.isdir(self.ffmpeg_path) else os.path.dirname(self.ffmpeg_path)
            
            # Thêm vào PATH để các subprocess có thể tìm thấy các công cụ bổ trợ
            if bin_dir not in os.environ["PATH"]:
                os.environ["PATH"] = bin_dir + os.pathsep + os.environ["PATH"]
                print(f"[*] RealESRGANEngine: Added to PATH: {bin_dir}")

            potential_ffmpeg = os.path.join(bin_dir, "ffmpeg.exe")
            if os.path.exists(potential_ffmpeg):
                self.ffmpeg_exe = potential_ffmpeg
                
            potential_ffprobe = os.path.join(bin_dir, "ffprobe.exe")
            if os.path.exists(potential_ffprobe):
                self.ffprobe_exe = potential_ffprobe
            
        print(f"[*] RealESRGANEngine initialized. FFmpeg: {self.ffmpeg_exe}, FFprobe: {self.ffprobe_exe}")

        # 2. Setup Real-ESRGAN
        # Hardcode đường dẫn bạn cung cấp, có thể đưa vào .env sau
        realesrgan_dir = r"D:\IT\AI\Python\MetaMediaPro_v2\backend\bin\realesrgan-ncnn-vulkan-20220424-windows"
        self.realesrgan_exe = os.path.join(realesrgan_dir, "realesrgan-ncnn-vulkan.exe")
        
        if not os.path.exists(self.realesrgan_exe):
            print(f"[!] CẢNH BÁO: Không tìm thấy Real-ESRGAN tại {self.realesrgan_exe}")

    def get_media_info(self, path: str):
        """Lấy thông tin kỹ thuật của file (Resolution, FPS, Duration, Codec, EXIF)"""
        size_mb = round(os.path.getsize(path) / (1024 * 1024), 2)
        
        # 1. Thử lấy EXIF nếu là ảnh
        exif_data = {}
        ext = os.path.splitext(path)[1].lower()
        if ext in ['.jpg', '.jpeg', '.png', '.webp']:
            try:
                import exifread
                with open(path, 'rb') as f:
                    tags = exifread.process_file(f, details=False)
                    exif_data = {
                        "camera": str(tags.get("Image Model", "Unknown")),
                        "iso": str(tags.get("EXIF ISOSpeedRatings", "Unknown")),
                        "aperture": str(tags.get("EXIF FNumber", "Unknown")),
                        "shutter": str(tags.get("EXIF ExposureTime", "Unknown")),
                        "lens": str(tags.get("EXIF LensModel", "Unknown")),
                        "date": str(tags.get("Image DateTime", "Unknown"))
                    }
            except Exception as e:
                print(f"[!] EXIF Error: {e}")

        # 2. Sử dụng FFprobe cho cả ảnh và video để lấy thông tin kỹ thuật
        cmd = [
            self.ffprobe_exe,
            "-v", "error",
            "-select_streams", "v:0",
            "-show_entries", "stream=width,height,r_frame_rate,duration,codec_name,bit_rate,pix_fmt",
            "-of", "json",
            path
        ]
        try:
            result = subprocess.run(cmd, check=True, capture_output=True, shell=False, encoding='utf-8', errors='replace')
            data = json.loads(result.stdout)
            if not data.get("streams"):
                # Nếu ffprobe xịt (với 1 số định dạng ảnh lạ), trả về EXIF tối thiểu
                return {"size_mb": size_mb, **exif_data}
            
            stream = data["streams"][0]
            fps_raw = stream.get("r_frame_rate", "0/0")
            fps = 0
            if "/" in fps_raw:
                num, den = map(float, fps_raw.split("/"))
                fps = round(num / den, 2) if den != 0 else 0

            info = {
                "width": stream.get("width"),
                "height": stream.get("height"),
                "fps": fps,
                "duration": round(float(stream.get("duration", 0)), 2) if stream.get("duration") else 0,
                "codec": stream.get("codec_name"),
                "bitrate": f"{round(int(stream.get('bit_rate', 0)) / 1000000, 2)} Mbps" if stream.get("bit_rate") else "Unknown",
                "pix_fmt": stream.get("pix_fmt"),
                "size_mb": size_mb,
                **exif_data
            }
            return info
        except Exception as e:
            print(f"[!] Error probe: {e}")
            return {"size_mb": size_mb, **exif_data}

    def _apply_pro_post_processing(self, img_path: str, settings: dict):
        """Áp dụng hậu kỳ sau khi NCNN đã xuất file."""
        if not settings: return
        import numpy as np
        import cv2
        img = cv2.imread(img_path)
        if img is None: return
        
        # 1. Brightness & Contrast
        brightness = settings.get("brightness", 0)
        contrast = settings.get("contrast", 0)
        if brightness != 0 or contrast != 0:
            f = 131 * (contrast + 127) / (127 * (131 - contrast))
            img = cv2.addWeighted(img, f, img, 0, 127 * (1 - f) + brightness)

        # 2. Saturation
        sat = settings.get("saturation", 0)
        if sat != 0:
            hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
            hsv[:, :, 1] = np.clip(hsv[:, :, 1] * (1.0 + sat / 100.0), 0, 255)
            img = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)

        # 3. Gamma
        gamma = settings.get("gamma", 1.0)
        if gamma != 1.0:
            invGamma = 1.0 / gamma
            table = np.array([((i / 255.0) ** invGamma) * 255 for i in np.arange(0, 256)]).astype("uint8")
            img = cv2.LUT(img, table)

        # 4. Sharpness
        sharp = settings.get("sharpness", 0)
        if sharp > 0:
            gaussian = cv2.GaussianBlur(img, (0, 0), 2.0)
            img = cv2.addWeighted(img, 1.0 + (sharp / 100.0), gaussian, -(sharp / 100.0), 0)

        # 5. Grain
        grain = settings.get("grain", 0)
        if grain > 0:
            noise = np.random.normal(0, grain, img.shape).astype(np.int16)
            img = np.clip(img.astype(np.int16) + noise, 0, 255).astype(np.uint8)

        cv2.imwrite(img_path, img)

    def upscale_image(self, input_path: str, output_path: str, model: str = "realesrgan-x4plus", scale: float = 4.0, pro_settings=None, progress_callback=None):
        """
        Upscale 1 ảnh tĩnh với báo cáo tiến độ và xử lý scale lẻ.
        """
        import math
        
        # Nếu scale <= 1, bỏ qua AI và dùng FFmpeg thu nhỏ ảnh
        if scale <= 1.0:
            if progress_callback: progress_callback("Đang thay đổi kích thước ảnh (FFmpeg)...", 50)
            subprocess.run([
                self.ffmpeg_exe, "-i", input_path, "-vf", f"scale=iw*{scale}:ih*{scale}", "-y", output_path
            ], capture_output=True, shell=False)
            self._apply_pro_post_processing(output_path, pro_settings)
            if progress_callback: progress_callback("Hoàn tất!", 100)
            return os.path.exists(output_path)

        # Nếu scale > 1, chạy AI ở tỷ lệ nguyên trần, sau đó bóp lại (nếu cần)
        ai_scale = math.ceil(scale)
        if progress_callback: progress_callback(f"Đang khởi tạo AI Engine (Mức {ai_scale}x)...", 5)
        
        temp_ai_output = output_path + ".ai.png"
        
        cmd = [
            self.realesrgan_exe,
            "-i", input_path, "-o", temp_ai_output,
            "-n", model, "-s", str(ai_scale), 
            "-t", "0", "-g", "0", "-j", "4:7:4"
        ]
        
        try:
            # Dùng Popen để đọc log thời gian thực (tránh bị buffer kẹt log)
            process = subprocess.Popen(
                cmd, 
                stdout=subprocess.PIPE, 
                stderr=subprocess.STDOUT, 
                shell=False,
                encoding='utf-8',
                errors='replace'
            )

            while True:
                line = process.stdout.readline()
                if not line and process.poll() is not None:
                    break
                if line:
                    line = line.strip()
                    if "%" in line:
                        try:
                            percent_str = line.split("%")[0].split()[-1]
                            percent = float(percent_str)
                            if progress_callback:
                                progress_callback(f"AI đang xử lý ảnh: {percent}%", round(percent, 2))
                        except:
                            pass

            if process.returncode != 0:
                raise Exception(f"AI Engine failed with code {process.returncode}")
                
            if os.path.exists(temp_ai_output):
                # Nếu tỷ lệ người dùng chọn không chẵn bằng AI, resize lại bằng FFmpeg
                if scale != ai_scale:
                    if progress_callback: progress_callback("Đang căn chỉnh tỷ lệ chính xác...", 95)
                    # Tỷ lệ resize từ file gốc AI = (scale / ai_scale)
                    adjust_factor = scale / ai_scale
                    subprocess.run([
                        self.ffmpeg_exe, "-i", temp_ai_output, 
                        "-vf", f"scale=iw*{adjust_factor}:ih*{adjust_factor}", 
                        "-y", output_path
                    ], capture_output=True, shell=False)
                    os.remove(temp_ai_output)
                else:
                    os.rename(temp_ai_output, output_path)

                # Áp dụng hậu kỳ Pro
                self._apply_pro_post_processing(output_path, pro_settings)

                if progress_callback: progress_callback("Hoàn tất!", 100)
                return True
            return False
        except Exception as e:
            raise e

    def _get_video_fps(self, video_path: str) -> str:
        """Lấy FPS gốc của video."""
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

    def upscale_video(self, input_path: str, output_path: str, temp_dir: str, 
                     model: str = "realesr-animevideov3", scale: float = 4.0, 
                     target_fps: Optional[int] = None, pro_settings=None, progress_callback=None):
        """
        Upscale video với báo cáo tiến độ chi tiết.
        """
        import math
        import cv2
        import numpy as np
        
        frames_in_dir = os.path.join(temp_dir, "frames_in")
        frames_out_dir = os.path.join(temp_dir, "frames_out")
        audio_path = os.path.join(temp_dir, "audio.aac")
        
        os.makedirs(frames_in_dir, exist_ok=True)
        os.makedirs(frames_out_dir, exist_ok=True)

        try:
            original_fps = self._get_video_fps(input_path)
            fps_to_use = str(target_fps) if target_fps else original_fps
            
            # Xử lý Downscale (Bỏ qua AI)
            if scale <= 1.0:
                if progress_callback: progress_callback("Đang xử lý Video (Downscale/Giữ nguyên)...", 10)
                merge_cmd = [self.ffmpeg_exe, "-i", input_path]
                if target_fps: merge_cmd.extend(["-r", str(target_fps)])
                merge_cmd.extend(["-vf", f"scale=iw*{scale}:ih*{scale}"])
                merge_cmd.extend(["-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "copy", "-y", output_path])
                res = subprocess.run(merge_cmd, capture_output=True, shell=False)
                if res.returncode != 0: raise Exception("FFmpeg Resize Error")
                if progress_callback: progress_callback("Hoàn thành!", 100)
                return True
            
            # AI Upscale
            ai_scale = math.ceil(scale)
            
            # 1. Tách Audio
            if progress_callback: progress_callback("Giai đoạn 1/4: Trích xuất âm thanh...", 5)
            subprocess.run([
                self.ffmpeg_exe, "-i", input_path, "-vn", "-acodec", "copy", "-y", audio_path
            ], capture_output=True, shell=False, encoding='utf-8', errors='replace')
            has_audio = os.path.exists(audio_path)

            # 2. Tách Frames
            if progress_callback: progress_callback("Giai đoạn 2/4: Giải mã khung hình (FFmpeg)...", 15)
            frame_pattern_in = os.path.join(frames_in_dir, "%08d.jpg")
            extract_cmd = [self.ffmpeg_exe, "-i", input_path]
            if target_fps: extract_cmd.extend(["-r", str(target_fps)])
            extract_cmd.extend(["-qscale:v", "2", "-y", frame_pattern_in])
            
            print(f"[*] Extracting frames: {' '.join(extract_cmd)}")
            res_extract = subprocess.run(extract_cmd, capture_output=True, shell=False, encoding='utf-8', errors='replace')
            if res_extract.returncode != 0:
                raise Exception(f"FFmpeg Extract Error: {res_extract.stderr}")

            # 3. Chạy Real-ESRGAN
            if progress_callback: progress_callback(f"Giai đoạn 3/4: AI đang xử lý ({ai_scale}x)...", 25)
            realesrgan_cmd = [
                self.realesrgan_exe,
                "-i", frames_in_dir, "-o", frames_out_dir,
                "-n", model, "-s", str(ai_scale), 
                "-t", "0", "-g", "0", "-j", "4:7:4", "-f", "jpg"
            ]
            print(f"[*] Executing AI Engine: {' '.join(realesrgan_cmd)}")
            
            # Đếm tổng số lượng khung hình cần xử lý
            total_frames = len([f for f in os.listdir(frames_in_dir) if f.endswith('.jpg')])
            frames_done = 0

            # Đọc tiến độ từ stdout của Real-ESRGAN (nó in ra các dòng %%)
            process = subprocess.Popen(
                realesrgan_cmd, 
                stdout=subprocess.PIPE, 
                stderr=subprocess.STDOUT, 
                shell=False,
                encoding='utf-8',
                errors='replace'
            )

            while True:
                line = process.stdout.readline()
                if not line and process.poll() is not None:
                    break
                if line:
                    line = line.strip()
                    # Phân tích phần trăm từ log: "10.00%"
                    if "%" in line:
                        try:
                            percent_str = line.split("%")[0].split()[-1]
                            percent = float(percent_str)
                            
                            # Tính % của toàn bộ video thay vì % của 1 ảnh
                            # Mỗi ảnh tương đương 1/total_frames của tiến trình
                            if total_frames > 0:
                                overall_percent = ((frames_done + (percent / 100.0)) / total_frames) * 100.0
                            else:
                                overall_percent = percent
                                
                            # Map 0-100% của AI vào 25-85% của toàn bộ pipeline
                            mapped_progress = 25 + (overall_percent * 0.6)
                            
                            if progress_callback:
                                progress_callback(f"AI: Khung {frames_done + 1}/{total_frames} ({percent}%)", round(mapped_progress, 2))
                                
                            if percent >= 100.0:
                                frames_done += 1
                        except:
                            pass

            if process.returncode != 0:
                raise Exception(f"AI Engine failed with code {process.returncode}")

            # 4. Ghép Video & Áp dụng Hậu kỳ Pro qua FFmpeg Filters (Siêu tốc)
            if progress_callback: progress_callback("Giai đoạn 4/4: Đang nén và hậu kỳ Pro (Siêu tốc)...", 90)
            frame_pattern_out = os.path.join(frames_out_dir, "%08d.jpg")
            
            # Xây dựng chuỗi bộ lọc FFmpeg
            filters = []
            
            # Scale adjustment (nếu AI chạy 4x mà user muốn khác)
            if scale != ai_scale:
                adjust = scale / ai_scale
                filters.append(f"scale=iw*{adjust}:ih*{adjust}")
            
            filters.append("format=yuv420p")
            
            if pro_settings:
                # Color Correction
                b = pro_settings.get("brightness", 0) / 100.0
                c = 1.0 + (pro_settings.get("contrast", 0) / 100.0)
                s = 1.0 + (pro_settings.get("saturation", 0) / 100.0)
                g = pro_settings.get("gamma", 1.0)
                filters.append(f"eq=brightness={b}:contrast={c}:saturation={s}:gamma={g}")
                
                # Sharpness
                sh = pro_settings.get("sharpness", 0)
                if sh > 0:
                    amount = sh / 50.0
                    filters.append(f"unsharp=5:5:{amount}:5:5:0.0")
                
                # Film Grain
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
            
            print(f"[*] Merging video with filters: {' '.join(merge_cmd)}")
            res_merge = subprocess.run(merge_cmd, capture_output=True, shell=False, encoding='utf-8', errors='replace')
            if res_merge.returncode != 0:
                raise Exception(f"FFmpeg Merge Error: {res_merge.stderr}")

            if progress_callback: progress_callback("Hoàn thành!", 100)
            return True

        except Exception as e:
            raise e
        finally:
            shutil.rmtree(frames_in_dir, ignore_errors=True)
            shutil.rmtree(frames_out_dir, ignore_errors=True)
            if os.path.exists(audio_path):
                os.remove(audio_path)

# Tạo một instance toàn cục (Tạm thời giữ lại để tương thích ngược)
engine = NCNNUpscalerEngine()


