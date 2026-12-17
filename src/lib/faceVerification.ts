import type * as FaceApiTypes from '@vladmandic/face-api';

let faceApiModule: typeof FaceApiTypes | null = null;
let modelsLoaded = false;
let loadingPromise: Promise<boolean> | null = null;

async function getFaceApi(): Promise<typeof FaceApiTypes> {
  if (!faceApiModule) {
    faceApiModule = await import('@vladmandic/face-api');
  }
  return faceApiModule;
}

/**
 * Loads only the fast lightweight face models (~1 MB total, excluding the 6.4 MB recognition net)
 * so mobile and desktop browsers stay snappy and never hang.
 */
export async function loadFaceModels(timeoutMs = 12000): Promise<boolean> {
  if (modelsLoaded) return true;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      const work = (async () => {
        const faceapi = await getFaceApi();
        const modelUrl = '/models';
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(modelUrl),
          faceapi.nets.faceLandmark68TinyNet.loadFromUri(modelUrl),
          faceapi.nets.ageGenderNet.loadFromUri(modelUrl),
          faceapi.nets.faceExpressionNet.loadFromUri(modelUrl),
        ]);
        modelsLoaded = true;
        return true;
      })();

      const timeout = new Promise<boolean>((resolve) =>
        setTimeout(() => resolve(false), timeoutMs)
      );
      const ok = await Promise.race([work, timeout]);
      if (!ok) loadingPromise = null;
      return ok;
    } catch {
      loadingPromise = null;
      return false;
    }
  })();

  return loadingPromise;
}

export interface FaceAnalysisResult {
  detected: boolean;
  gender: 'female' | 'male';
  genderProbability: number;
  age: number;
  yawRatio: number;
  smileScore: number;
  descriptor: number[];
}

export async function analyzeFaceFromElement(
  input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement
): Promise<FaceAnalysisResult | null> {
  const ready = await loadFaceModels(10000);
  if (!ready) return null;

  try {
    const faceapi = await getFaceApi();
    const detection = await faceapi
      .detectSingleFace(
        input,
        new faceapi.TinyFaceDetectorOptions({ inputSize: 192, scoreThreshold: 0.35 })
      )
      .withFaceLandmarks(true)
      .withFaceExpressions()
      .withAgeAndGender();

    if (!detection) return null;

    const landmarks = detection.landmarks;
    const nose = landmarks.getNose()[3];
    const leftEye = landmarks.getLeftEye()[0];
    const rightEye = landmarks.getRightEye()[3];
    const eyeDist = Math.max(1, Math.abs(rightEye.x - leftEye.x));
    const noseMid = (leftEye.x + rightEye.x) / 2;
    const yawRatio = (nose.x - noseMid) / eyeDist;

    const smileScore = detection.expressions.happy || 0;
    const gender = detection.gender === 'female' ? 'female' : 'male';

    // Compact geometric landmark fingerprint (fast, no 6.4 MB net required)
    const pts = landmarks.positions.slice(0, 16).flatMap((p) => [
      Number((p.x / eyeDist).toFixed(2)),
      Number((p.y / eyeDist).toFixed(2)),
    ]);

    return {
      detected: true,
      gender,
      genderProbability: Number((detection.genderProbability || 0.88).toFixed(3)),
      age: Math.max(18, Math.min(75, Math.round(detection.age || 23))),
      yawRatio,
      smileScore,
      descriptor: pts,
    };
  } catch {
    return null;
  }
}

/**
 * Compresses an uploaded image file (NID, Passport, or Selfie) client-side
 * so uploads stay fast (<150 KB) even on slow mobile networks.
 */
export function compressImageFile(file: File, maxDim = 960, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
