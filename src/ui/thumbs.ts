// Pose thumbnails: the saved photo (when there is one, otherwise dark grey) with the skeleton drawn over it.
import { EDGES, MIN_CONF } from '../core/constants';

/** Keypoints 0-4 of PoseNet: nose, left eye, right eye, left ear, right ear. */
const FACE_KEYPOINTS = 5;

/**
 * Draws the skeleton: bones between keypoint pairs and a dot on each keypoint.
 * `at(i)` gives keypoint i as [x, y, score] in canvas pixels; `size` is the canvas side, for line widths.
 * `faceAlpha` is the opacity of the dots on the nose, eyes and ears (1 = as opaque as the other dots).
 */
export function drawSkeleton(
  c: CanvasRenderingContext2D,
  at: (i: number) => [number, number, number],
  size: number,
  faceAlpha = 1
): void {
  c.save();
  c.lineWidth = Math.max(2, size / 60);
  c.lineCap = 'round';
  c.strokeStyle = '#0af';
  for (const [a, b] of EDGES) {
    const p = at(a), q = at(b);
    if (p[2] >= MIN_CONF && q[2] >= MIN_CONF) {
      c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke();
    }
  }
  c.fillStyle = '#ff0';
  const r = Math.max(2.5, size / 40);
  for (let i = 0; i < 17; i++) {
    const p = at(i);
    if (p[2] >= MIN_CONF) {
      c.globalAlpha = i < FACE_KEYPOINTS ? faceAlpha : 1;
      c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.fill();
    }
  }
  c.restore();
}

/** Thumbnail of a sample: its photo, then the skeleton from its keypoints (normalised to 0..1). */
export function drawThumb(canvas: HTMLCanvasElement, kp: Float32Array, img: string | null): void {
  const S = canvas.width;
  const c = canvas.getContext('2d');
  if (!c) return;
  const bones = (): void => drawSkeleton(c, i => [(kp[i * 3] ?? 0) * S, (kp[i * 3 + 1] ?? 0) * S, kp[i * 3 + 2] ?? 0], S);
  c.fillStyle = '#111';
  c.fillRect(0, 0, S, S);
  if (!img) { bones(); return; }
  const im = new Image();
  im.onload = () => { c.drawImage(im, 0, 0, S, S); bones(); };
  im.onerror = bones;
  im.src = img;
}
