export type Aspect = '4:5' | '1:1';
export interface ImageAsset {
  id: string;
  filename: string;
  width: number;
  height: number;
  hasAlpha: boolean;
  mimeType: string;
  dataUrl: string;
}
export interface Layer {
  id: string;
  assetId: string;
  cx: number;
  cy: number;
  width: number;
  rotation: number;
  crop?: Rect;
  frameEnabled: boolean;
  shadowEnabled: boolean;
  frameWidth: number;
}
export interface Project {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  aspect: Aspect;
  slideCount: number;
  background: string;
  layers: Layer[];
  assets: Record<string, ImageAsset>;
}
export interface Point { x: number; y: number }
export interface Rect { x: number; y: number; width: number; height: number }
export type Matrix = [number, number, number, number, number, number];
export const SLIDE_WIDTH = 1080;
export const slideHeight = (aspect: Aspect): number => aspect === '4:5' ? 1350 : 1080;
