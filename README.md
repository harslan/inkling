# Inkling

> A living sketchbook where your hand-drawn doodle wakes up, sees what you draw, talks back in real time, and roams the page.

**Live Demo:** [https://inkling-lilac.vercel.app](https://inkling-lilac.vercel.app) *(try free while demo credits last, or bring your own Gemini API key—stored strictly in browser `localStorage`)*

https://github.com/user-attachments/assets/ca57a1e4-3baf-42be-96c2-b9b8223b8333


## What It Does

- **Real-Time Voice & Canvas Vision (Gemini Live)**: Click **Wake Up ✨** to extract your ink strokes into a living sprite connected to Gemini Live. Inkling sees the sketchbook in real time, hears your microphone, talks back with low-latency voice (with full barge-in support), and bounces rhythmically in sync with its own speech.
- **Pixar-Style Procedural Physics**: Continuous squash-and-stretch breathing, expressive gaze-tracking eyes that blink and follow your pen, buoyant anticipation-and-hop walking with ink-dust puffs, emotion micro-animations (`happy`, `curious`, `panicked`, `grumpy`, `shivering`, `proud`, `sleepy`), and a physical drop-shadow grounded on the paper.
- **Tactile Physical Interactions**:
  - **Eraser Panic**: Switch to the Eraser near Inkling and it panics with wide eyes, flying sweat drops, and a frantic sprint across the page.
  - **Pick Up & Drag**: Grab Inkling directly off the paper, dangle it in mid-air above its grounded shadow, and drop it back down with a squishy thud.
  - **Ink-Wall Collision & Cage Escape**: Draw a box around Inkling and it bonks into your ink walls, paces around, and squeezes out the moment you erase a doorway.
- **Living Doodle Effects**: Draw a raincloud, coffee mug, campfire, or heart and Inkling brings it to life with animated ink effects (`rain`, `steam`, `fire`, `sparkles`, `hearts`, `zzz`).
- **Inkling Draws Back, Rides Props & Solves Math**: Ask Inkling to sketch a horse, rocket, skateboard, boat, or house—it waddles over, sketches it stroke-by-stroke, leaps on, and rides or blasts off across the page. Silently write a math problem like `2 + 3` and it answers out loud and hand-writes `= 5` in ink.
- **Synthesized Paper & Studio SFX**: Procedural Web Audio pencil scratches, wake-up chimes, bonks, and footsteps (no external MP3 assets), plus `H` **Clean Studio Mode** for clean screen recordings and full Apple Pencil / touch support.

## Quickstart

```bash
git clone https://github.com/harslan/inkling.git
cd inkling
npm install
cp .env.example .env.local
```

Add your Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) to `.env.local`:

```env
NEXT_PUBLIC_GEMINI_API_KEY=your_gemini_api_key_here
```

Then start the dev server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), sketch a little creature (or pick one from the **Starter Doodles** tray), and click **Wake Up ✨**.

> **Bring Your Own Key (No `.env.local` required):** If `NEXT_PUBLIC_GEMINI_API_KEY` isn't set, clicking **Wake Up ✨** (or the key icon in the toolbar) opens a paper-styled prompt where you can paste your Gemini API key directly in the browser. It is saved strictly in `localStorage` and connects directly to Google's Gemini Live API—never sent to any backend.

> **Optional Hosted Demo Credits (Vercel):** Production deployments can sponsor short, 2-minute zero-friction demo sessions without exposing an API key in the client bundle by setting server-only `GEMINI_API_KEY` plus Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `DEMO_MAX_SESSIONS`, `DEMO_MAX_PER_IP`). `/api/token` mints a single-use, 2.5-minute Gemini Live ephemeral token locked to Inkling's model & system prompt, and falls back seamlessly to the BYOK modal once caps are reached. Local clones need zero Redis setup.

## Tech Stack

- **Framework**: Next.js (App Router, React 19, TypeScript, Tailwind CSS)
- **Rendering & Physics**: Single HiDPI HTML5 2D `<canvas>` running at 60 FPS with dual World + Character layers
- **AI & Realtime Voice/Vision**: `@google/genai` Gemini Live API (bidirectional WebSocket with 16kHz `AudioWorklet` mic capture, 24kHz Web Audio playback queue, canvas JPEG frame streaming, and non-blocking tool calling)
- **Audio & SFX**: Web Audio API procedural sound synthesizer (pencil scratch, wake-up chime, footsteps, bonks, thuds)

## License

[MIT](./LICENSE)
