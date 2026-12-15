import type { ImageAsset, Layer, Matrix, Point, Rect } from './types';

export function transformPoint(m: Matrix, p: Point): Point {
  return { x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] };
}
export function inverseMatrix(m: Matrix): Matrix {
  const [a, b, c, d, e, f] = m;
  const determinant = a * d - b * c;
  if (!Number.isFinite(determinant) || determinant === 0) throw new RangeError('Matrix is singular');
  return [d / determinant, -b / determinant, -c / determinant, a / determinant, (c * f - d * e) / determinant, (b * e - a * f) / determinant];
}
export function rectCorners(rect: Rect): Point[] {
  const { x, y, width, height } = rect;
  return [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }];
}
export function bounds(points: Point[]): Rect {
  if (!points.length) throw new RangeError('At least one point is required');
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
export function layerGeometry(layer: Layer, asset: ImageAsset) {
  if (!(asset.width > 0 && asset.height > 0 && Number.isFinite(asset.width) && Number.isFinite(asset.height) && layer.width > 0 && Number.isFinite(layer.width))) throw new RangeError('Invalid image dimensions');
  const h = layer.width * asset.height / asset.width;
  const padding = layer.frameEnabled ? layer.frameWidth : 0;
  const photo: Rect = { x: -layer.width / 2, y: -h / 2, width: layer.width, height: h };
  const matte: Rect = { x: photo.x - padding, y: photo.y - padding, width: photo.width + 2 * padding, height: photo.height + 2 * padding };
  const shadow: Rect | null = layer.frameEnabled && layer.shadowEnabled ? { x: matte.x - 64, y: matte.y - 64, width: matte.width + 128, height: matte.height + 128 } : null;
  const angle = layer.rotation * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  const matrix: Matrix = [cos, sin, -sin, cos, layer.cx, layer.cy];
  const corners = rectCorners(matte).map(point => transformPoint(matrix, point));
  const visualCorners = rectCorners(shadow ?? matte).map(point => transformPoint(matrix, point));
  return { photo, matte, shadow, matrix, inverse: inverseMatrix(matrix), corners, bounds: bounds(corners), visualBounds: bounds(visualCorners) };
}
