# Two Strangers — Full-Stack Replica + Phase 2

Complete full-stack replica of **Two Strangers** (`https://twostrangers.bd/`) with persistent SQLite chat history, real-time Socket.IO matchmaking, WebRTC voice & video calls, voice messages, Tinder-style Face Verification (`@vladmandic/face-api`), TrueLove dating mode (opposite verified gender matching), and the Female Verified **Chat to Earn** reward system.

## Quick Start (Localhost)

```bash
npm install
npm run build
npm start
```

Open `http://localhost:3001` in your browser.

For hot-reloading development:
```bash
npm run dev
```

## Production Deployment

- **Docker**: `docker compose up -d --build`
- **Render / Railway / Fly.io**: Uses `render.yaml` or `Dockerfile` (`npm install && npm run build`, start `node server/index.js`).
