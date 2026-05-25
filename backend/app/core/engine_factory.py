from app.core.base_upscaler import BaseUpscalerEngine
from app.core.upscaler import NCNNUpscalerEngine
from app.core.onnx_upscaler import ONNXUpscalerEngine

class UpscalerFactory:
    _ncnn_instance = None
    _onnx_instance = None

    @classmethod
    def get_engine(cls, engine_type: str = "ncnn") -> BaseUpscalerEngine:
        """
        Trả về instance của bộ xử lý tương ứng dựa trên cấu hình.
        Tạo Singleton pattern để tránh khởi tạo lại engine nhiều lần.
        """
        engine_type = engine_type.lower()
        
        if engine_type == "onnx":
            if cls._onnx_instance is None:
                cls._onnx_instance = ONNXUpscalerEngine()
            return cls._onnx_instance
        else:
            if cls._ncnn_instance is None:
                cls._ncnn_instance = NCNNUpscalerEngine()
            return cls._ncnn_instance
