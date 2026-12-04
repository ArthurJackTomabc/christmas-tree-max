import { HandLandmarker, FilesetResolver } from './vendor/mediapipe/vision_bundle.mjs';

const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export class GestureController {
  constructor({ video, overlay, onUpdate, onError, onStatus }) {
    this.video = video;
    this.overlay = overlay;
    this.ctx = overlay ? overlay.getContext('2d') : null;
    this.onUpdate = onUpdate || (() => {});
    this.onError = onError || (() => {});
    this.onStatus = onStatus || (() => {});
    this.landmarker = null;
    this.stream = null;
    this.running = false;
    this.raf = 0;
    this.lastTime = -1;
    this.pinchLatch = false;
  }

  async loadModel() {
    if (this.landmarker) return;
    this.onStatus('正在加载本地手势模型…');
    let fileset = await FilesetResolver.forVisionTasks('./vendor/mediapipe/wasm');

    const config = {
      modelAssetPath: './hand_landmarker.task',
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
    };

    try {
      this.landmarker = await HandLandmarker.createFromOptions(fileset, { ...config, delegate: 'GPU' });
    } catch {
      // GPU 上下文失败时重新获取 WASM 文件集，再用 CPU 回退
      fileset = await FilesetResolver.forVisionTasks('./vendor/mediapipe/wasm');
      this.landmarker = await HandLandmarker.createFromOptions(fileset, { ...config, delegate: 'CPU' });
    }
  }

  async start() {
    try {
      if (!window.isSecureContext) {
        throw new Error('摄像头需要 HTTPS 或 localhost 安全上下文，当前页面不安全');
      }
      await this.loadModel();
      this.onStatus('正在请求摄像头…');

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('当前浏览器不支持摄像头访问');
      }

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch (err) {
        // 部分移动端浏览器对 facingMode/ideal 约束挑剔，降级为基础摄像头请求
        if (err?.name === 'OverconstrainedError' || err?.name === 'NotFoundError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw err;
        }
      }
      this.stream = stream;

      this.video.srcObject = this.stream;
      await this.video.play();

      if (this.overlay) {
        this.overlay.width = this.video.videoWidth || 640;
        this.overlay.height = this.video.videoHeight || 480;
      }

      this.running = true;
      this.lastTime = -1;
      this.onStatus('手势识别已开启');
      this.loop(performance.now());
      return true;
    } catch (err) {
      this.stop();
      this.onError(err);
      return false;
    }
  }

  loop(t) {
    if (!this.running) return;
    this.raf = requestAnimationFrame((next) => this.loop(next));

    if (this.video.readyState < 2 || this.video.currentTime === this.lastTime) return;
    this.lastTime = this.video.currentTime;

    let results;
    try {
      results = this.landmarker.detectForVideo(this.video, t);
    } catch (err) {
      this.onError(err);
      this.stop();
      return;
    }

    const state = this.classify(results);
    this.onUpdate(state);
    this.draw(state.landmarks || null);
  }

  classify(results) {
    const landmarks = results?.landmarks?.[0] || null;
    if (!landmarks) {
      this.pinchLatch = false;
      return {
        present: false, landmarks: null, count: 0, openness: 0,
        mode: 'idle', palmX: 0.5, palmY: 0.5, pinch: false, pinchEdge: false,
        pinchX: 0.5, pinchY: 0.5, point: false,
      };
    }

    const tips = [8, 12, 16, 20];
    const pips = [6, 10, 14, 18];
    const wrist = landmarks[0];
    let count = 0;
    for (let i = 0; i < tips.length; i++) {
      if (dist(landmarks[tips[i]], wrist) > dist(landmarks[pips[i]], wrist) * 1.12) count++;
    }

    const palmIds = [0, 5, 9, 13, 17];
    const palm = palmIds.reduce(
      (acc, id) => ({ x: acc.x + landmarks[id].x / palmIds.length, y: acc.y + landmarks[id].y / palmIds.length }),
      { x: 0, y: 0 },
    );

    const pinchNow = dist(landmarks[4], landmarks[8]) < 0.055;
    const pinchEdge = pinchNow && !this.pinchLatch;
    this.pinchLatch = pinchNow;
    const pinchPoint = {
      x: (landmarks[4].x + landmarks[8].x) / 2,
      y: (landmarks[4].y + landmarks[8].y) / 2,
    };

    let mode = 'idle';
    if (count <= 1) mode = 'fist';
    else if (count >= 4) mode = 'open';

    return {
      present: true,
      landmarks,
      count,
      openness: clamp(count / 4),
      mode,
      palmX: clamp(1 - palm.x),
      palmY: clamp(palm.y),
      pinch: pinchNow,
      pinchEdge,
      pinchX: clamp(1 - pinchPoint.x),
      pinchY: clamp(pinchPoint.y),
      point: count === 1 && dist(landmarks[8], wrist) > dist(landmarks[6], wrist) * 1.25,
    };
  }

  draw(landmarks) {
    if (!this.ctx) return;
    const { width: w, height: h } = this.overlay;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    if (!landmarks) return;

    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(231, 194, 122, 0.82)';
    ctx.fillStyle = 'rgba(255, 244, 214, 0.95)';
    for (const [a, b] of CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(landmarks[a].x * w, landmarks[a].y * h);
      ctx.lineTo(landmarks[b].x * w, landmarks[b].y * h);
      ctx.stroke();
    }
    for (const p of landmarks) {
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.video) this.video.srcObject = null;
    if (this.ctx && this.overlay) this.ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
  }
}
