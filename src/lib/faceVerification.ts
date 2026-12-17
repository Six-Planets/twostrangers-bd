import type * as FaceApiTypes from '@vladmandic/face-api';

let faceApiModule: typeof FaceApiTypes | null = null;
let modelsLoaded = false;
let loadingPromise: Promise<void> | null = null;

async function getFaceApi(): Promise<typeof FaceApiTypes> {
  if (!faceApiModule) {
    faceApiModule = await import('@vladmandic/face-api');
  }
  return faceApiModule;
}

export async function loadFaceModels(): Promise<void> {
  if (modelsLoaded) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const faceapi = await getFaceApi();
    const modelUrl = '/models';
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(modelUrl),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri(modelUrl),
      faceapi.nets.ageGenderNet.loadFromUri(modelUrl),
      faceapi.nets.faceExpressionNet.loadFromUri(modelUrl),
      faceapi.nets.faceRecognitionNet.loadFromUri(modelUrl),
    ]);
    modelsLoaded = true;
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
  await loadFaceModels();
  const faceapi = await getFaceApi();
  const detection = await faceapi
    .detectSingleFace(input, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 }))
    .withFaceLandmarks(true)
    .withFaceExpressions()
    .withAgeAndGender()
    .withFaceDescriptor();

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

  return {
    detected: true,
    gender,
    genderProbability: Number(detection.genderProbability.toFixed(3)),
    age: Math.max(18, Math.min(75, Math.round(detection.age || 22))),
    yawRatio,
    smileScore,
    descriptor: Array.from(detection.descriptor).slice(0, 32),
  };
}
