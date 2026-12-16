// Pose thumbnails: the saved photo when there is one, otherwise the skeleton drawn on dark grey.
import { EDGES, MIN_CONF } from '../core/constants';

export function drawThumb(canvas: HTMLCanvasElement, kp: Float32Array, img: string | null): void {
  const S = canvas.width;
  const c = canvas.getContext('2d');
  if (!c) return;
  c.fillStyle = '#111';
  c.fillRect(0, 0, S, S);
  if (img) {
    // the saved frame already has the skeleton drawn on it
    const im = new Image();
    im.onload = () => c.drawImage(im, 0, 0, S, S);
    im.src = img;
    return;
  }
  const P = (i: number): [number, number, number] => [(kp[i * 3] ?? 0) * S, (kp[i * 3 + 1] ?? 0) * S, kp[i * 3 + 2] ?? 0];
  c.lineWidth = S / 60;
  c.strokeStyle = '#0af';
  for (const [a, b] of EDGES) {
    const p = P(a), q = P(b);
    if (p[2] >= MIN_CONF && q[2] >= MIN_CONF) {
      c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke();
    }
  }
  c.fillStyle = '#ff0';
  for (let i = 0; i < 17; i++) {
    const p = P(i);
    if (p[2] >= MIN_CONF) {
      c.beginPath(); c.arc(p[0], p[1], S / 40, 0, Math.PI * 2); c.fill();
    }
  }
}
