#!/usr/bin/env node
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const APP_URL = process.env.DEMO_URL || "http://localhost:3004?demo=1";
const PROJECT_ROOT = process.cwd();
const TMP_DIR = path.join(PROJECT_ROOT, "tmp");
const RAW_WEBM_PATH = path.join(TMP_DIR, "inkling-raw.webm");
const OUTPUT_MP4_PATH = path.join(PROJECT_ROOT, "inkling-launch-demo.mp4");

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function findChromeExecutable() {
  const macChrome =
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  if (fs.existsSync(macChrome)) return macChrome;

  const cacheDir = path.join(os.homedir(), "Library/Caches/ms-playwright");
  if (fs.existsSync(cacheDir)) {
    const entries = fs
      .readdirSync(cacheDir)
      .filter((d) => d.startsWith("chromium-"))
      .sort()
      .reverse();
    for (const dir of entries) {
      const candidates = [
        path.join(cacheDir, dir, "chrome-mac/Chromium.app/Contents/MacOS/Chromium"),
        path.join(
          cacheDir,
          dir,
          "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
        ),
      ];
      for (const c of candidates) {
        if (fs.existsSync(c)) return c;
      }
    }
  }
  return undefined;
}

async function getDemoState(page) {
  return page.evaluate(() => window.__inklingDemo?.getState() ?? null);
}

/**
 * Draws an unmistakable fluffy 4-puff scalloped storybook raincloud centered at (cx, cy).
 * Uses crisp inward valley pinches so quadratic pen smoothing preserves every fluffy puff!
 */
async function drawRaincloud(page, cx, cy) {
  // 1. Fluffy scalloped cloud top (left-to-right across 4 distinct rounded puffs)
  await page.evaluate(
    async ({ pts, dur }) => window.__inklingDemo?.drawHumanStroke(pts, dur),
    {
      pts: [
        [cx - 86, cy + 16],
        [cx - 102, cy + 4],
        [cx - 98, cy - 16],
        [cx - 78, cy - 28],
        [cx - 58, cy - 22],
        [cx - 50, cy - 12],
        [cx - 50, cy - 24],
        [cx - 38, cy - 48],
        [cx - 12, cy - 56],
        [cx + 12, cy - 44],
        [cx + 18, cy - 26],
        [cx + 22, cy - 38],
        [cx + 46, cy - 46],
        [cx + 68, cy - 34],
        [cx + 72, cy - 16],
        [cx + 80, cy - 22],
        [cx + 98, cy - 12],
        [cx + 102, cy + 8],
        [cx + 84, cy + 18],
      ],
      dur: 460,
    }
  );
  await sleep(30);
  // 2. Gently scalloped puffy cloud bottom connecting right-to-left
  await page.evaluate(
    async ({ pts, dur }) => window.__inklingDemo?.drawHumanStroke(pts, dur),
    {
      pts: [
        [cx + 84, cy + 18],
        [cx + 56, cy + 25],
        [cx + 30, cy + 17],
        [cx + 2, cy + 26],
        [cx - 28, cy + 17],
        [cx - 58, cy + 25],
        [cx - 86, cy + 16],
      ],
      dur: 220,
    }
  );
}

function probeMedia(filePath) {
  const out = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels",
      "-of",
      "json",
      filePath,
    ],
    { encoding: "utf8" }
  );
  return JSON.parse(out);
}

function runLoudnormMeasure(filePath) {
  let stderr = "";
  try {
    stderr = execFileSync(
      "sh",
      [
        "-c",
        `ffmpeg -hide_banner -i "${filePath}" -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1`,
      ],
      { encoding: "utf8" }
    );
  } catch (e) {
    stderr = String(e.stdout || e.stderr || "");
  }
  const match = stderr.match(/\{\s*"input_i"[\s\S]*?\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

/**
 * Builds keep-segments from raw duration and cloud-latency dead-air spans so every
 * voice line, stroke, drag, and rocket flight stays 100% real-time 1.0x while dead TTFB freezes are removed.
 */
function buildKeepSegments(totalSec, cutSpans) {
  const sorted = cutSpans
    .map(([s, e]) => [Math.max(0, s), Math.min(totalSec, e)])
    .filter(([s, e]) => e - s > 0.35)
    .sort((a, b) => a[0] - b[0]);

  const merged = [];
  for (const span of sorted) {
    if (merged.length === 0 || span[0] > merged[merged.length - 1][1]) {
      merged.push([...span]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], span[1]);
    }
  }

  const keeps = [];
  let cursor = 0;
  for (const [cutS, cutE] of merged) {
    if (cutS - cursor > 0.08) {
      keeps.push([cursor, cutS]);
    }
    cursor = cutE;
  }
  if (totalSec - cursor > 0.08) {
    keeps.push([cursor, totalSec]);
  }
  return keeps.length > 0 ? keeps : [[0, totalSec]];
}

function masterWithTwoPassFfmpeg(
  rawWebmPath,
  outputMp4Path,
  measuredSec,
  cutSpans = []
) {
  const tightPath = path.join(TMP_DIR, "inkling-tight.mp4");
  const keeps = buildKeepSegments(measuredSec, cutSpans);
  let sourceForLoudnorm = rawWebmPath;
  let effectiveDuration = measuredSec;

  if (keeps.length > 1) {
    const trimmedTotal = keeps.reduce((sum, [s, e]) => sum + (e - s), 0);
    console.log(
      `[Director] Tightening ${keeps.length - 1} cloud-latency wait gap(s): ${measuredSec.toFixed(2)}s -> ~${trimmedTotal.toFixed(2)}s (100% real-time 1.0x voice & action)...`
    );

    const filterParts = [];
    const concatInputs = [];
    keeps.forEach(([s, e], i) => {
      filterParts.push(
        `[0:v]trim=start=${s.toFixed(3)}:end=${e.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`
      );
      filterParts.push(
        `[0:a]atrim=start=${s.toFixed(3)}:end=${e.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`
      );
      concatInputs.push(`[v${i}][a${i}]`);
    });
    filterParts.push(
      `${concatInputs.join("")}concat=n=${keeps.length}:v=1:a=1[vout][aout]`
    );

    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-v",
        "error",
        "-i",
        rawWebmPath,
        "-filter_complex",
        filterParts.join(";"),
        "-map",
        "[vout]",
        "-map",
        "[aout]",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        "10",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "pcm_s16le",
        "-ar",
        "48000",
        tightPath,
      ],
      { stdio: "inherit" }
    );
    sourceForLoudnorm = tightPath;
    const tightProbe = probeMedia(tightPath);
    effectiveDuration = Number(tightProbe.format?.duration || trimmedTotal);
  }

  console.log(
    "[Director] Pass 1: Measuring loudness for two-pass -14 LUFS mastering..."
  );
  const stats = runLoudnormMeasure(sourceForLoudnorm);
  if (stats) {
    console.log(
      `[Director] Measured audio: I=${stats.input_i} LUFS, TP=${stats.input_tp} dBTP, LRA=${stats.input_lra} LU`
    );
  }

  const fadeStart = Math.max(0.5, effectiveDuration - 0.28);

  const loudnormFilter =
    stats && Number.isFinite(Number(stats.input_i))
      ? `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${stats.input_i}:measured_TP=${stats.input_tp}:measured_LRA=${stats.input_lra}:measured_thresh=${stats.input_thresh}:offset=${stats.target_offset}:linear=true:print_format=summary`
      : "loudnorm=I=-14:TP=-1.5:LRA=11";

  const audioFilter = `${loudnormFilter},afade=t=out:st=${fadeStart.toFixed(2)}:d=0.25`;

  console.log(
    `[Director] Pass 2: Mastering (~${effectiveDuration.toFixed(2)}s) -> ${outputMp4Path} (1920x1080 @ 60fps, libx264 crf 17 slow, -14 LUFS linear, 0.25s fade-out)...`
  );

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      sourceForLoudnorm,
      "-vf",
      "scale=1920:1080:flags=lanczos,fps=60",
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      "17",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      "-af",
      audioFilter,
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      outputMp4Path,
    ],
    { stdio: "inherit" }
  );

  if (fs.existsSync(tightPath)) {
    fs.unlinkSync(tightPath);
  }
}

async function main() {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const executablePath = findChromeExecutable();
  console.log("[Director] Launching browser:", executablePath || "default chromium");

  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: [
      "--autoplay-policy=no-user-gesture-required",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
      "--mute-audio",
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 2,
  });

  const page = await context.newPage();

  page.on("console", (msg) => {
    const txt = msg.text();
    if (txt.startsWith("[Inkling Voice]")) {
      process.stdout.write(txt.replace("[Inkling Voice] ", ""));
    }
  });
  page.on("pageerror", (err) => {
    console.error("[PageError]", err.message);
  });

  console.log(`[Director] Opening ${APP_URL}...`);
  await page.goto(APP_URL, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => Boolean(window.__inklingDemo), null, {
    timeout: 15000,
  });

  // Pre-connect Gemini Live & unlock shared audio bus before Frame 1 (zero stray dots!)
  console.log(
    '[Director] Clearing page & pre-connecting Gemini Live for "Terrible Landlord"...'
  );
  await page.evaluate(async () => {
    window.__inklingDemo?.clearPage();
    await window.__inklingDemo?.preconnectLive();
  });
  await sleep(160);

  // =========================================================================
  // BEAT 1 — EMPTY LEASE (0:00 – 0:04)
  // Frame 1 starts mid-stroke on Goofy Blob -> Wake Up -> reacts to empty page!
  // =========================================================================
  await page.evaluate(() => {
    window.__inklingDemo?.setFallbackCaption(
      "Wait... I'm alive on a totally empty page?!"
    );
    window.__inklingDemo?.spawnStarterDoodle("goofy-blob", 0.44, 0.6);
  });
  // Let the first few strokes render so Frame 1 starts mid-stroke with zero dead air
  await sleep(130);

  const recStart = Date.now();
  const nowSec = () => (Date.now() - recStart) / 1000;
  const mark = () => `${nowSec().toFixed(1)}s`;
  const deadAirCutSpans = [];

  const waitSpeechAndTrackDeadAir = async (
    maxMs,
    keepLeadSec = 0.28,
    keepPreVoiceSec = 0.14
  ) => {
    const waitStartSec = nowSec();
    const res = await page.evaluate(
      (limit) => window.__inklingDemo?.waitForInklingSpeechDone(limit),
      maxMs
    );
    const waitedSec = (res?.waitedBeforeSpeechMs ?? 0) / 1000;
    if (res?.spoke && waitedSec > keepLeadSec + keepPreVoiceSec + 0.4) {
      const cutStart = waitStartSec + keepLeadSec;
      const cutEnd = waitStartSec + waitedSec - keepPreVoiceSec;
      if (cutEnd - cutStart > 0.38) {
        deadAirCutSpans.push([cutStart, cutEnd]);
      }
    }
    return res;
  };

  console.log(
    `\n[Director 0.0s] BEAT 1 — EMPTY LEASE: Frame 1 mid-stroke Goofy Blob + Wake Up!`
  );
  await page.evaluate(() => {
    window.__inklingDemo?.startRecording();
  });

  // Finish Goofy Blob's self-sketching animation, then wake it up over pre-connected Live!
  await sleep(740);
  await page.evaluate(async () => {
    await window.__inklingDemo?.wakeUp();
  });

  await waitSpeechAndTrackDeadAir(5200, 0.4, 0.12);
  let st = await getDemoState(page);
  console.log(
    `\n[Director ${mark()}] Beat 1 done. Live=${st?.live.state}, turns=${st?.live.turnCount}`
  );

  // =========================================================================
  // BEAT 2 — LEAKY ROOF (0:04 – 0:09)
  // Silently sketch a fluffy raincloud right above Inkling + pouring cobalt rain!
  // =========================================================================
  console.log(
    `\n[Director ${mark()}] BEAT 2 — LEAKY ROOF: Drawing raincloud right over Goofy Blob...`
  );
  st = await getDemoState(page);
  const bx = Math.max(260, Math.min(920, Math.round(st?.character?.x ?? 560)));
  const by = Math.max(360, Math.min(540, Math.round(st?.character?.y ?? 485)));
  const cloudY = Math.max(92, by - 255);

  await page.evaluate(() => {
    window.__inklingDemo?.clearInklingCaption();
    window.__inklingDemo?.setFallbackCaption(
      "Seriously?! A raincloud right over my head?!"
    );
    window.__inklingDemo?.selectColor("#1C1917");
  });

  await drawRaincloud(page, bx, cloudY);
  await page.evaluate(() => window.__inklingDemo?.hidePointer());

  // Pour bold cobalt ink rain directly onto Goofy Blob while it shivers & complains
  await page.evaluate(
    ({ rx, ry }) => {
      window.__inkling?.spawnEffect({
        effect: "rain",
        x: rx,
        y: ry,
        duration_ms: 4800,
      });
      window.__inkling?.setEmotion("shivering");
      window.__inklingDemo?.triggerUserTurn(
        "[SYSTEM EVENT: The human just sketched a raincloud right above your head and it's pouring ink rain on you! Shiver and complain in ONE super short, funny sentence (max 8 words)!]",
        false
      );
    },
    {
      rx: Math.round((bx / 1280) * 1000),
      ry: Math.round(((cloudY + 22) / 720) * 1000),
    }
  );

  await waitSpeechAndTrackDeadAir(5200, 0.65, 0.14);
  console.log(`\n[Director ${mark()}] Beat 2 done.`);

  // =========================================================================
  // BEAT 3 — MID-AIR DANGLE (0:09 – 0:14)
  // Grab Inkling, carry it CLEAR OF THE CLOUD into open right space, dangle high
  // above its grounded shadow UNTIL it finishes yelling "Don't drop me!", then DROP IT!
  // =========================================================================
  console.log(
    `\n[Director ${mark()}] BEAT 3 — MID-AIR DANGLE: Lifting & dangling Goofy Blob in open space...`
  );
  await page.evaluate(() => {
    window.__inklingDemo?.clearInklingCaption();
    window.__inklingDemo?.setFallbackCaption(
      "Hey! Put me down—I have terrible vertigo!"
    );
  });

  const dragStartSec = nowSec();
  const dragRes = await page.evaluate(async () => {
    const res = await window.__inklingDemo?.dragInkling(260, -20, 1750, true);
    window.__inklingDemo?.hidePointer();
    return res;
  });
  const dragWaitedSec = (dragRes?.waitedBeforeSpeechMs ?? 0) / 1000;
  // If Gemini took >1.4s to start speaking while dangling, trim excess middle wait while preserving full lift + dangle!
  if (dragRes?.spoke && dragWaitedSec > 1.4) {
    const cutS = dragStartSec + 0.95;
    const cutE = dragStartSec + 0.2 + dragWaitedSec - 0.14;
    if (cutE - cutS > 0.4) {
      deadAirCutSpans.push([cutS, cutE]);
    }
  }

  // Let the big 88px squishy drop landing bounce & dust puffs shine for 0.65s!
  await sleep(650);
  console.log(`\n[Director ${mark()}] Beat 3 done.`);

  // =========================================================================
  // BEAT 4 — ERASER PANIC (0:14 – 0:18)
  // Switch to Eraser and swoop directly toward Inkling so it panics & sprints away!
  // =========================================================================
  console.log(
    `\n[Director ${mark()}] BEAT 4 — ERASER PANIC: Chasing Goofy Blob with the Eraser!`
  );
  await page.evaluate(() => {
    window.__inklingDemo?.clearInklingCaption();
    window.__inklingDemo?.setFallbackCaption(
      "Whoa—put that eraser down! Don't erase me!"
    );
    window.__inklingDemo?.selectTool("eraser");
  });

  // Start the Eraser visibly off to the upper-right, swoop in slightly slower, and linger/chase
  // for an extra ~0.65s so muted viewers unmistakably see the pink block eraser chasing Inkling!
  st = await getDemoState(page);
  const startEx = (st?.character?.x ?? 800) > 600 ? 1080 : 200;
  const startEy = Math.max(150, Math.round((st?.character?.y ?? 480) - 115));
  await page.evaluate(
    async ({ x, y }) => window.__inklingDemo?.movePointer(x, y, 280),
    { x: startEx, y: startEy }
  );

  for (let pass = 0; pass < 4; pass++) {
    st = await getDemoState(page);
    const kx = Math.round(st?.character?.x ?? 560);
    const ky = Math.round((st?.character?.y ?? 480) - 56);
    const chaseSide = startEx > 600 ? 44 : -44;
    await page.evaluate(
      async ({ x, y }) => window.__inklingDemo?.movePointer(x, y, 360),
      { x: kx + chaseSide, y: Math.max(170, ky - 22) }
    );
    await sleep(pass === 3 ? 280 : 180);
  }

  await page.evaluate(() => {
    window.__inklingDemo?.selectTool("pen");
    window.__inklingDemo?.hidePointer();
  });
  await waitSpeechAndTrackDeadAir(5200, 0.25, 0.12);
  console.log(`\n[Director ${mark()}] Beat 4 done.`);

  // =========================================================================
  // BEAT 5 — THE EVICTION: GETAWAY ROCKET (0:18 – 0:25)
  // Hidden stage direction (no "You:" top caption) -> Inkling quits & blasts off in a rocket!
  // =========================================================================
  console.log(
    `\n[Director ${mark()}] BEAT 5 — THE EVICTION: Moving to a better notebook via Getaway Rocket!`
  );
  st = await getDemoState(page);
  // Place rocket launchpad cleanly on the lower-left so it blasts diagonally up & off the top-right edge!
  const rocketNormX = 265;
  const rocketNormY = 745;

  await page.evaluate(
    ({ rx, ry }) => {
      window.__inklingDemo?.clearInklingCaption();
      window.__inklingDemo?.setFallbackCaption(
        "Worst landlord ever! I'm moving to a better notebook!"
      );
      window.__inklingDemo?.triggerUserTurn(
        `[SYSTEM EVENT: You've had enough of this terrible landlord! Declare in ONE punchy sentence (max 9 words) that you're moving to a better notebook, then immediately call draw_doodle({ preset: 'rocket', mount: true, label: 'Getaway Rocket', x: ${rx}, y: ${ry}, scale: 1.06 }) and fly away!]`,
        false
      );
    },
    { rx: rocketNormX, ry: rocketNormY }
  );

  // Wait up to 3.4s for Gemini to start speaking & call draw_doodle; track any initial cloud wait
  const beat5WaitStart = nowSec();
  let beat5FirstActiveSec = null;
  let rocketActive = false;
  const rWait = Date.now();
  while (Date.now() - rWait < 3400) {
    st = await getDemoState(page);
    if (
      beat5FirstActiveSec === null &&
      (st?.live.isSpeaking || st?.character?.isDrawingDoodle)
    ) {
      beat5FirstActiveSec = nowSec();
    }
    if (st?.character?.isDrawingDoodle || st?.character?.isMounted) {
      rocketActive = true;
      break;
    }
    await sleep(75);
  }

  if (
    beat5FirstActiveSec !== null &&
    beat5FirstActiveSec - beat5WaitStart > 0.72
  ) {
    deadAirCutSpans.push([beat5WaitStart + 0.25, beat5FirstActiveSec - 0.14]);
  }

  if (!rocketActive) {
    await page.evaluate(
      ({ rx, ry }) => {
        window.__inkling?.drawDoodle({
          label: "Getaway Rocket",
          preset: "rocket",
          x: rx,
          y: ry,
          scale: 1.06,
          mount: true,
          color: "#1C1917",
        });
      },
      { rx: rocketNormX, ry: rocketNormY }
    );
  }

  // Wait for Inkling to finish sketching the rocket & IMMEDIATELY leap inside (zero 3s stall!)
  const mountStart = Date.now();
  let sawDrawingRocket = false;
  while (Date.now() - mountStart < 5500) {
    st = await getDemoState(page);
    if (st?.character?.isMounted) break;
    if (st?.character?.isDrawingDoodle) {
      sawDrawingRocket = true;
    } else if (sawDrawingRocket) {
      // Rocket strokes just finished—if Gemini omitted mount:true, leap in right away!
      await page.evaluate(() => {
        window.__inkling?.mountLastProp();
      });
    }
    await sleep(70);
  }

  // BLAST OFF smoothly UP and COMPLETELY OFF the top-right edge of the sketchbook with blazing spark trail!
  await page.evaluate(() => {
    const cur = window.__inklingDemo?.getState().character;
    if (cur?.isMounted) {
      window.__inkling?.walkTo(1620, -260, true);
    }
  });

  // Deterministically wait until the rocket & Inkling have zoomed COMPLETELY off the top-right edge,
  // then hold 450ms on the lingering fiery spark trail before cutting!
  const flyStart = Date.now();
  while (Date.now() - flyStart < 4800) {
    st = await getDemoState(page);
    const cxFly = st?.character?.x ?? 0;
    const cyFly = st?.character?.y ?? 720;
    if (cxFly > 1360 || cyFly < -40) {
      break;
    }
    await sleep(65);
  }
  await sleep(450);

  const measuredSec = nowSec();
  console.log(
    `\n[Director ${mark()}] Cutting on peak rocket blast-off! Dead-air cut spans: ${JSON.stringify(
      deadAirCutSpans.map(([s, e]) => [+s.toFixed(2), +e.toFixed(2)])
    )}`
  );
  const recorded = await page.evaluate(() =>
    window.__inklingDemo?.stopRecordingAndReturnBase64()
  );

  await browser.close();

  if (!recorded || !recorded.base64) {
    throw new Error("DemoRecorder returned empty WebM data.");
  }

  const webmBuf = Buffer.from(recorded.base64, "base64");
  fs.writeFileSync(RAW_WEBM_PATH, webmBuf);
  console.log(
    `[Director] Saved raw WebM (${(webmBuf.length / (1024 * 1024)).toFixed(2)} MB) to ${RAW_WEBM_PATH}`
  );

  // Two-pass FFmpeg X-ready mastering (1080p, 60fps, -14 LUFS, 0.25s fade-out)
  masterWithTwoPassFfmpeg(
    RAW_WEBM_PATH,
    OUTPUT_MP4_PATH,
    measuredSec,
    deadAirCutSpans
  );

  const finalInfo = probeMedia(OUTPUT_MP4_PATH);
  const finalLoudness = runLoudnormMeasure(OUTPUT_MP4_PATH);
  const videoStream = finalInfo.streams?.find((s) => s.codec_type === "video");
  const audioStream = finalInfo.streams?.find((s) => s.codec_type === "audio");
  const durationSec = Number(finalInfo.format?.duration || 0);
  const sizeMb = Number(finalInfo.format?.size || 0) / (1024 * 1024);

  console.log('\n✅ Mastered "Terrible Landlord":', OUTPUT_MP4_PATH);
  console.log(`   Duration : ${durationSec.toFixed(2)}s`);
  console.log(`   Size     : ${sizeMb.toFixed(2)} MB`);
  console.log(
    `   Video    : ${videoStream?.codec_name} ${videoStream?.width}x${videoStream?.height} @ ${videoStream?.r_frame_rate}`
  );
  console.log(
    `   Audio    : ${audioStream?.codec_name} ${audioStream?.sample_rate}Hz (${audioStream?.channels}ch)`
  );
  if (finalLoudness) {
    console.log(
      `   Loudness : ${finalLoudness.input_i} LUFS (True Peak: ${finalLoudness.input_tp} dBTP, LRA: ${finalLoudness.input_lra} LU)`
    );
  }
}

main().catch((err) => {
  console.error("[Director] Fatal error:", err);
  process.exit(1);
});
