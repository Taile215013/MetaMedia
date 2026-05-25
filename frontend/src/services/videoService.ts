import apiClient from '../api/apiClient';
import { VideoMetadata } from '../types/video';

export const videoService = {
  /**
   * Trích xuất thông tin video từ URL
   */
  async extractMetadata(url: string): Promise<VideoMetadata> {
    const response = await apiClient.get<VideoMetadata>('/extract', {
      params: { url },
    });
    return response.data;
  },

  /**
   * Gửi yêu cầu tải video
   */
  async startDownload(videoId: string, formatId: string) {
    // Backend dùng Query params (không phải JSON body)
    const response = await apiClient.post('/download', null, {
      params: {
        video_id: videoId,
        format_id: formatId,
      },
    });
    return response.data;
  },
};
