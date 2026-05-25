export interface VideoFormat {
  format_id: string;
  extension: string;
  resolution?: string;
  filesize?: number;
  note?: string;
  vcodec?: string;
  acodec?: string;
  abr?: number;
  fps?: number;
  tbr?: number;
  vbr?: number;
  width?: number;
  height?: number;
}

export interface VideoMetadata {
  id: string;
  title: string;
  thumbnail: string;
  duration: string;
  uploader: string;
  
  // New Metadata
  artist?: string;
  album?: string;
  genre?: string;
  year?: number;
  upload_date?: string;
  description?: string;
  view_count?: number;
  like_count?: number;
  aspect_ratio?: number;

  formats: VideoFormat[];
  audio_formats: VideoFormat[];
  video_formats: VideoFormat[];
}

export interface CartItem {
  id: string; // Unique combination of videoId-formatId
  videoId: string;
  title: string;
  thumbnail: string;
  duration: string;
  formatId: string;
  quality: string;
  extension: string;
  filesize?: number;
  createdAt: number;
  isAudio: boolean;
  progress?: string; // e.g. "45%"
  speed?: string;    // e.g. "2.5 MB/s"
  eta?: string;      // e.g. "15s"
  status?: 'idle' | 'downloading' | 'finished' | 'error';
}
