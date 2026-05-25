import { useState } from 'react';
import { videoService } from '../services/videoService';
import { VideoMetadata } from '../types/video';

export const useVideoExtraction = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);

  const extract = async (url: string) => {
    if (!url) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const data = await videoService.extractMetadata(url);
      setMetadata(data);
      return data;
    } catch (err: any) {
      setError(err);
      setMetadata(null);
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setMetadata(null);
    setError(null);
    setLoading(false);
  };

  return { extract, metadata, loading, error, reset };
};
