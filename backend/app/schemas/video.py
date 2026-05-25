from pydantic import BaseModel
from typing import List, Optional

class VideoFormat(BaseModel):
    format_id: str
    extension: str
    resolution: Optional[str] = None
    filesize: Optional[int] = None
    vcodec: Optional[str] = None
    acodec: Optional[str] = None
    note: Optional[str] = None
    abr: Optional[float] = None  # Audio bitrate (kbps)
    fps: Optional[float] = None
    tbr: Optional[float] = None  # Total bitrate
    vbr: Optional[float] = None  # Video bitrate
    width: Optional[int] = None
    height: Optional[int] = None

class VideoInfoResponse(BaseModel):
    id: str
    title: str
    thumbnail: str
    duration: str
    uploader: str
    
    # Metadata bổ sung
    artist: Optional[str] = None
    album: Optional[str] = None
    genre: Optional[str] = None
    year: Optional[int] = None
    upload_date: Optional[str] = None
    description: Optional[str] = None
    view_count: Optional[int] = None
    like_count: Optional[int] = None
    aspect_ratio: Optional[float] = None
    
    formats: List[VideoFormat]
    audio_formats: List[VideoFormat]
    video_formats: List[VideoFormat]