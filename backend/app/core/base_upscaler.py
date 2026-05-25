from abc import ABC, abstractmethod
from typing import Optional, Dict, Any, Callable

class BaseUpscalerEngine(ABC):
    """
    Interface chung cho các công cụ AI Upscaling (NCNN, ONNX, v.v.)
    Đảm bảo tính nhất quán (Polymorphism) trong toàn bộ hệ thống.
    """

    @abstractmethod
    def get_media_info(self, path: str) -> Optional[Dict[str, Any]]:
        """Lấy thông tin kỹ thuật của file (Resolution, FPS, Duration, Codec)"""
        pass

    @abstractmethod
    def upscale_image(
        self, 
        input_path: str, 
        output_path: str, 
        model: str = "realesrgan-x4plus", 
        scale: float = 4.0, 
        pro_settings: Optional[Dict[str, Any]] = None,
        progress_callback: Optional[Callable[[str, float], None]] = None
    ) -> bool:
        """Upscale 1 ảnh tĩnh với báo cáo tiến độ."""
        pass

    @abstractmethod
    def upscale_video(
        self, 
        input_path: str, 
        output_path: str, 
        temp_dir: str, 
        model: str = "realesr-animevideov3", 
        scale: float = 4.0, 
        target_fps: Optional[int] = None, 
        pro_settings: Optional[Dict[str, Any]] = None,
        progress_callback: Optional[Callable[[str, float], None]] = None
    ) -> bool:
        """Upscale video với báo cáo tiến độ chi tiết."""
        pass
