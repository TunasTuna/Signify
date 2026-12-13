export interface Prediction {
  sign: string | null;
  confidence: number;
  capturedAt?: number;
  interrupted?: boolean;
}

export type CameraStatus = 'idle' | 'requesting' | 'connected' | 'error';
