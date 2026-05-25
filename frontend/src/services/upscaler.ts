import apiClient from "../api/apiClient";

export interface MediaMetadata {
  width?: number;
  height?: number;
  fps?: number;
  duration?: number;
  codec?: string;
  size_mb: number;
}

export interface UploadResponse {
  job_id: string;
  metadata: MediaMetadata;
}

export const upscalerService = {
  /**
   * Bước 1: Upload file để lấy thông tin ban đầu
   */
  uploadForMetadata: async (file: File): Promise<UploadResponse> => {
    const formData = new FormData();
    formData.append("file", file);

    const response = await apiClient.post<UploadResponse>(`/upscale/upload-metadata`, formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });

    return response.data;
  },

  /**
   * Bước 2: Thực hiện Upscale Ảnh
   */
  upscaleImage: async (
    jobId: string, 
    model: string, 
    scale: number, 
    format: string = "png", 
    engineType: string = "ncnn",
    proSettings?: any
  ): Promise<Blob> => {
    const response = await apiClient.post(`/upscale/image`, null, {
      params: {
        job_id: jobId,
        model: model,
        scale: scale,
        format: format,
        engine_type: engineType,
        ...proSettings
      },
      responseType: "blob",
    });

    return response.data;
  },

  /**
   * Bước 2: Thực hiện Upscale Video
   */
  upscaleVideo: async (
    jobId: string, 
    model: string, 
    scale: number, 
    fps?: number, 
    format: string = "mp4", 
    engineType: string = "ncnn",
    proSettings?: any
  ): Promise<Blob> => {
    const response = await apiClient.post(`/upscale/video`, null, {
      params: {
        job_id: jobId,
        model: model,
        scale: scale,
        fps: fps,
        format: format,
        engine_type: engineType,
        ...proSettings
      },
      responseType: "blob",
    });

    return response.data;
  },
};



