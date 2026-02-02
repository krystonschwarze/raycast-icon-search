// Typen für die Figma-Konfiguration
export interface FigmaConfig {
  apiKey: string;
  fileId: string;
  frameName: string;
}

// Typ für ein einzelnes Icon
export interface Icon {
  id: string;
  name: string;
  svg: string;
  width: number;
  height: number;
  description?: string;
}

// Typ für den Ladezustand
export type LoadingState = "idle" | "loading" | "success" | "error";

// Typ für Loading-Fortschritt
export interface LoadingProgress {
  current: number;
  total: number;
  currentIcon?: string;
  step: "connecting" | "fetching" | "processing" | "complete";
}

// Raycast Preferences Type
export interface Preferences {
  apiKey: string;
  fileId: string;
  frameName: string;
}
