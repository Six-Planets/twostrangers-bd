import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'node_modules', '@vladmandic', 'face-api', 'model');
const destDir = path.join(rootDir, 'public', 'models');

const prefixes = [
  'tiny_face_detector_model',
  'face_landmark_68_tiny_model',
  'age_gender_model',
  'face_expression_model',
  'face_recognition_model',
];

if (!fs.existsSync(srcDir)) {
  console.warn('[copy-models] Source model directory not found yet:', srcDir);
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });
const files = fs.readdirSync(srcDir);
let copied = 0;

for (const file of files) {
  if (prefixes.some((p) => file.startsWith(p))) {
    fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
    copied++;
  }
}

console.log(`[copy-models] Copied ${copied} face-api model files to public/models`);
