export type Level = 'biennio' | 'triennio' | 'maturita';

export interface AttachedFile {
  name: string;
  size: string;
  mimeType: string;
  url: string; // URL for rendering on the screen (e.g. objectUrl or dataUrl)
  data: string; // Pure Base64 data (excluding data header)
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
  level: Level;
  file?: AttachedFile;
  timestamp: string;
}
