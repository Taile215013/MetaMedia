import yt_dlp
import os
import subprocess
import json
from typing import Literal

from app.core.config import settings

# Các codec âm thanh được hỗ trợ (theo thứ tự ưu tiên chất lượng)
AUDIO_CODECS = ("flac", "aac", "mp3", "opus", "vorbis")

class YouTubeEngine:
    def __init__(self):
        # Trỏ đến đường dẫn lấy từ file .env
        self.ffmpeg_path = settings.ffmpeg_path
        
        self.ffmpeg_path = settings.ffmpeg_path
        self.ffmpeg_exe = "ffmpeg" # Mặc định
        
        # Chuẩn hóa đường dẫn (đặc biệt quan trọng trên Windows)
        if self.ffmpeg_path:
            self.ffmpeg_path = os.path.normpath(self.ffmpeg_path)
            # Nếu chỉ trỏ vào bin, hãy lấy thư mục đó đưa vào PATH hệ thống
            bin_dir = self.ffmpeg_path if os.path.isdir(self.ffmpeg_path) else os.path.dirname(self.ffmpeg_path)
            if bin_dir not in os.environ["PATH"]:
                os.environ["PATH"] = bin_dir + os.pathsep + os.environ["PATH"]
                print(f"[*] Added to PATH: {bin_dir}")
            
            # Tìm file thực thi chính xác
            potential_exe = os.path.join(bin_dir, "ffmpeg.exe")
            if os.path.exists(potential_exe):
                self.ffmpeg_exe = potential_exe
                
        print(f"[*] YouTubeEngine initialized with FFmpeg exe: {self.ffmpeg_exe}")
        
        self.downloads_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "downloads")
        if not os.path.exists(self.downloads_dir):
            os.makedirs(self.downloads_dir)

        self.ydl_opts = {
            'quiet': True,
            'no_warnings': True,
            'noprogress': True,
            'playlist_items': '1',
            'geo_bypass': True,
            'cachedir': False,
            'concurrent_fragment_downloads': 5,
        }

    # Virtual MP3 presets: format_id = "mp3_" + bitrate
    MP3_PRESETS = [
        {"bitrate": 320, "label": "320 kbps"},
        {"bitrate": 192, "label": "192 kbps"},
        {"bitrate": 128, "label": "128 kbps"},
    ]

    def get_download_options(self, format_id: str, is_audio: bool = False, extension: str = "mp4", quality_label: str = "", progress_hook=None) -> dict:
        opts = {
            'quiet': False,         # Bật log để debug
            'no_warnings': False,
            'progress_hooks': [progress_hook] if progress_hook else [],
            'ffmpeg_location': self.ffmpeg_path if self.ffmpeg_path else None,
            'nocheckcertificate': True,
            'concurrent_fragment_downloads': 5,
            'writethumbnail': True,
        }

        if is_audio:
            opts.update({
                'format': format_id if not format_id.startswith("mp3_") else "bestaudio/best",
                'writethumbnail': True,
            })
            opts['outtmpl'] = os.path.join(self.downloads_dir, '%(title)s.%(ext)s')
        else:
            opts.update({
                'format': f'{format_id}+bestaudio[ext=m4a]/bestvideo+bestaudio/best',
                'merge_output_format': 'mp4',
                'writethumbnail': True,
            })
            quality_suffix = f" [{quality_label}]" if quality_label else ""
            opts['outtmpl'] = os.path.join(self.downloads_dir, f'%(title)s{quality_suffix}.%(ext)s')
            quality_suffix = f" [{quality_label}]" if quality_label else ""
            opts['outtmpl'] = os.path.join(self.downloads_dir, f'%(title)s{quality_suffix}.%(ext)s')
            
        return opts

    def get_stream_command(self, url: str, format_id: str, extension: str = "mp4", is_audio: bool = False) -> list[str]:
        """Trả về danh sách lệnh để chạy yt-dlp và xuất kết quả ra stdout."""
        if is_audio:
            # Đối với Audio: Trích xuất audio và pipe ra stdout
            # Nếu format_id là mp3_... thì dùng FFmpeg để convert
            bitrate = format_id.split("_")[1] if "_" in format_id and format_id.split("_")[1].isdigit() else "320"
            codec = extension.lower() if extension else "mp3"
            
            cmd = [
                "yt-dlp",
                "-f", "bestaudio/best",
                "--extract-audio",
                "--audio-format", codec,
                "--audio-quality", bitrate if codec == "mp3" else "0",
                "-o", "-",
                "--quiet",
                "--no-warnings",
                url
            ]
        else:
            # Đối với Video: Merge video+audio và pipe ra stdout
            cmd = [
                "yt-dlp",
                "-f", f"{format_id}+bestaudio[ext=m4a]/bestaudio/best",
                "--merge-output-format", extension,
                "-o", "-",
                "--quiet",
                "--no-warnings",
                url
            ]
            
        if self.ffmpeg_path:
            cmd.extend(["--ffmpeg-location", self.ffmpeg_path])
        return cmd

    def download(self, url: str, opts: dict) -> str:
        """Tải media về server và trả về đường dẫn file cuối cùng."""
        print(f"[*] Starting download: {url}")
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=True)
            temp_path = ydl.prepare_filename(info)
            
            # Đợi một chút để đảm bảo file đã được đóng hoàn toàn
            import time
            time.sleep(1)

            # Sau khi tải xong, ta sẽ tự tay gắn Thumbnail bằng FFmpeg bên ngoài
            # Để tránh lỗi "Signal 2" của thư viện yt-dlp
            try:
                self._manual_post_process(temp_path, info)
            except Exception as e:
                print(f"[!] Manual post-process failed (ignoring): {str(e)}")
                
            return temp_path

    def _manual_post_process(self, file_path: str, info: dict):
        """Quy trình gắn thumbnail JPEG siêu bền bỉ (tương thích 100%)."""
        ffmpeg_cmd = self.ffmpeg_exe
        if not os.path.exists(file_path): return

        # 1. Tìm thumbnail gốc
        base_path = os.path.splitext(file_path)[0]
        ext_media = os.path.splitext(file_path)[1]
        original_thumb = None
        for ext in ['.webp', '.jpg', '.png', '.jpeg']:
            path = base_path + ext
            if os.path.exists(path):
                original_thumb = path
                break
        if not original_thumb: return

        # 2. Chuẩn bị đường dẫn tạm (đơn giản hóa)
        temp_media = os.path.join(self.downloads_dir, "temp_input" + ext_media)
        temp_thumb = os.path.join(self.downloads_dir, "temp_thumb.jpg")
        temp_output = os.path.join(self.downloads_dir, "temp_output" + ext_media)

        try:
            # Đợi Windows nhả file hoàn toàn
            import time
            time.sleep(2)

            # Chuyển ảnh sang JPEG
            print(f"[*] Converting {os.path.basename(original_thumb)} to JPEG...")
            subprocess.run([ffmpeg_cmd, "-i", original_thumb, "-y", temp_thumb], shell=True, check=True)
            
            # Đổi tên file gốc sang tên tạm
            os.rename(file_path, temp_media)

            # Lệnh ghép hình đơn giản và tương thích nhất
            cmd = [
                ffmpeg_cmd,
                "-i", temp_media,
                "-i", temp_thumb,
                "-map", "0", 
                "-map", "1",
                "-c", "copy",
                "-disposition:v", "attached_pic", # Gắn cho tất cả video stream (là cái ảnh)
                "-y",
                temp_output
            ]
            
            print(f"[*] Executing FFmpeg: {' '.join(cmd)}")
            # Không capture_output để lỗi hiện trực tiếp ra console cho bạn thấy
            subprocess.run(cmd, shell=True, check=True)

            if os.path.exists(temp_output):
                if os.path.exists(temp_media): os.remove(temp_media)
                os.rename(temp_output, file_path)
                print("[*] Success! Thumbnail embedded successfully.")

        except Exception as e:
            print(f"[!] Robust post-process failed: {e}")
            if os.path.exists(temp_media) and not os.path.exists(file_path):
                try: os.rename(temp_media, file_path)
                except: pass
        finally:
            # Dọn dẹp
            for p in [temp_thumb, temp_media, temp_output, original_thumb]:
                if p and os.path.exists(p):
                    try: os.remove(p)
                    except: pass

    def get_info(self, url: str) -> dict:
        try:
            with yt_dlp.YoutubeDL(self.ydl_opts) as ydl:
                info = ydl.extract_info(url, download=False)

                video_formats = []
                audio_formats = []

                for f in info.get('formats', []):
                    vcodec = f.get("vcodec") or "none"
                    acodec = f.get("acodec") or "none"
                    ext    = f.get("ext", "")
                    abr    = f.get("abr")  # Audio bitrate (kbps)
                    tbr    = f.get("tbr")  # Total bitrate

                    # === Audio-only formats (MP3, AAC/m4a, FLAC, Opus...) ===
                    if vcodec == "none" and acodec != "none":
                        # Hiển thị phần mở rộng thay vì "audio only"
                        display_res = f".{ext.upper()}" if ext else "AUDIO"
                        
                        audio_formats.append({
                            "format_id": f.get("format_id"),
                            "extension":  ext,
                            "resolution": display_res,
                            "filesize":   f.get("filesize") or f.get("filesize_approx"),
                            "vcodec":     None,
                            "acodec":     acodec,
                            "abr":        abr or tbr,
                            "note":       f.get("format_note") or f.get("quality"),
                        })

                    # === Video formats (có video stream) ===
                    elif vcodec != "none":
                        res = f.get("resolution")
                        if not res and f.get("width") and f.get("height"):
                            res = f"{f.get('width')}x{f.get('height')}"

                        video_formats.append({
                            "format_id": f.get("format_id"),
                            "extension":  ext,
                            "resolution": res,
                            "filesize":   f.get("filesize") or f.get("filesize_approx"),
                            "vcodec":     vcodec,
                            "acodec":     acodec if acodec != "none" else None,
                            "abr":        abr,
                            "fps":        f.get("fps"),
                            "tbr":        f.get("tbr"),
                            "vbr":        f.get("vbr"),
                            "width":      f.get("width"),
                            "height":     f.get("height"),
                            "note":       f.get("format_note") or f.get("quality"),
                        })

                # --- Sắp xếp video: theo height cao → thấp ---
                def _video_height(f):
                    note = f.get("note") or ""
                    digits = ''.join(c for c in note if c.isdigit())
                    return int(digits) if digits else 0

                video_formats.sort(key=_video_height, reverse=True)

                # --- Nhóm audio theo codec, lấy top 5 bitrate cao → thấp mỗi nhóm ---
                def _normalize_codec(acodec: str) -> str:
                    """Chuẩn hoá tên codec để nhóm lại."""
                    codec = acodec.lower()
                    if codec.startswith("mp4a"):   return "aac"
                    if "opus" in codec:            return "opus"
                    if "vorbis" in codec:          return "vorbis"
                    if "mp3" in codec:             return "mp3"
                    if "flac" in codec:            return "flac"
                    return codec

                # Nhóm theo codec chuẩn hoá
                codec_groups: dict[str, list] = {}
                for f in audio_formats:
                    key = _normalize_codec(f["acodec"] or "unknown")
                    codec_groups.setdefault(key, []).append(f)

                # Trong mỗi nhóm: sort bitrate cao → thấp rồi lấy tối đa 5 bản
                MAX_PER_CODEC = 5
                filtered_audio: list = []
                # Thứ tự ưu tiên hiển thị codec: chất lượng cao trước
                CODEC_PRIORITY = ["flac", "aac", "opus", "mp3", "vorbis"]
                # Thêm bất kỳ codec nào khác chưa trong danh sách ưu tiên
                other_codecs = [c for c in codec_groups if c not in CODEC_PRIORITY]
                for codec_key in CODEC_PRIORITY + other_codecs:
                    group = codec_groups.get(codec_key, [])
                    group.sort(key=lambda x: x.get("abr") or 0, reverse=True)
                    filtered_audio.extend(group[:MAX_PER_CODEC])

                # --- Virtual MP3 convert presets (320/192/128 kbps) ---
                # Lấy bestaudio từ YouTube rồi FFmpeg convert sang MP3
                mp3_virtual = [
                    {
                        "format_id":  f"mp3_{p['bitrate']}",
                        "extension":  "mp3",
                        "resolution": "audio only",
                        "filesize":   None,
                        "vcodec":     None,
                        "acodec":     "mp3",
                        "abr":        float(p['bitrate']),
                        "note":       f"Convert → MP3 {p['label']}",
                    }
                    for p in self.MP3_PRESETS
                ]
                all_audio = filtered_audio + mp3_virtual

                # Tính toán Aspect Ratio
                width = info.get("width")
                height = info.get("height")
                aspect_ratio = round(width / height, 2) if (width and height and height > 0) else None

                result = {
                    "id":            str(info.get("id") or ""),
                    "title":         str(info.get("title") or "Unknown Title"),
                    "thumbnail":     str(info.get("thumbnail") or ""),
                    "duration":      str(info.get("duration_string") or "00:00"),
                    "uploader":      str(info.get("uploader") or "Unknown Uploader"),
                    
                    # Metadata bổ sung
                    "artist":        info.get("artist") or info.get("creator") or info.get("uploader"),
                    "album":         info.get("album"),
                    "genre":         info.get("genre"),
                    "year":          info.get("release_year") or (int(info.get("upload_date")[:4]) if info.get("upload_date") and info.get("upload_date").isdigit() else None),
                    "upload_date":   info.get("upload_date"),
                    "description":   info.get("description"),
                    "view_count":    info.get("view_count"),
                    "like_count":    info.get("like_count"),
                    "aspect_ratio":  aspect_ratio,
                    
                    "formats":       video_formats + all_audio,
                    "audio_formats": all_audio,
                    "video_formats": video_formats,
                }
                # print(f"[DEBUG] Backend returning keys: {list(result.keys())}")
                return result
        except Exception as e:
            print(f"[!] Error in get_info: {str(e)}")
            raise e
