/* eslint-disable no-console */
/**
 * Ostef AI — Cinematic AI Video Maker
 * -----------------------------------------------------------
 * Backend engine:
 *   • Replicate-powered generation (Text→Video, Image→Video, Direction→Video)
 *   • Character profiles for consistent, recurring characters
 *   • Narration (text-to-speech) for clean audio
 *   • ffmpeg assembly of multi-scene movies (60s → 60min)
 *   • EDL / shot-list / timeline export
 *
 * Runs fully in DEMO mode without a Replicate token. Add a token to .env
 * to generate real cinematic video.
 */
import express from "express";
import cors from "cors";
import multer from "multer";
import Replicate from "replicate";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import os from "node:os";
import "dotenv/config";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const PORT = process.env.PORT || 4321;

// ---- directories -----------------------------------------------------------
// DATA_DIR lets cloud hosts mount a persistent disk (survives redeploy).
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
const DIRS = {
  uploads: path.join(DATA, "uploads"),
  clips: path.join(DATA, "clips"),
  audio: path.join(DATA, "audio"),
  renders: path.join(DATA, "renders"),
  characters: path.join(DATA, "characters"),
  projects: path.join(DATA, "projects"),
  exports: path.join(DATA, "exports"),
};
for (const d of Object.values(DIRS)) fs.mkdirSync(d, { recursive: true });

const PROJECT_FILE = path.join(DIRS.projects, "ostef.json");

// ---- app -------------------------------------------------------------------
const app = express();
const upload = multer({ dest: DIRS.uploads, limits: { fileSize: 60 * 1024 * 1024 } });
app.use(cors());
app.use(express.json({ limit: "50mb" }));

// Serve the studio UI
app.use(express.static(path.join(ROOT, "public")));
// Serve generated media
app.use("/media", express.static(DATA));

const execFileP = promisify(execFile);

// ---- helpers ---------------------------------------------------------------
const replicate = process.env.REPLICATE_API_TOKEN
  ? new Replicate({ auth: process.env.REPLICATE_API_TOKEN })
  : null;

async function ffmpegAvailable() {
  try {
    await execFileP("ffmpeg", ["-version"]);
    return true;
  } catch {
    return false;
  }
}

async function ffprobeDuration(file) {
  try {
    const { stdout } = await execFileP("ffprobe", [
      "-v", "error", "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1", file,
    ]);
    return parseFloat(stdout.trim()) || 0;
  } catch {
    return 0;
  }
}

async function downloadToFile(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status}) for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fsp.writeFile(dest, buf);
  return dest;
}

function fileToDataUri(file) {
  const b = fs.readFileSync(file);
  return `data:application/octet-stream;base64,${b.toString("base64")}`;
}

/** Normalise the many shapes a Replicate output can take into a list of URLs. */
function normalizeOutput(output) {
  if (!output) return [];
  if (typeof output === "string") return [output];
  if (Array.isArray(output)) return output.flatMap(normalizeOutput).filter(Boolean);
  if (typeof output === "object") {
    for (const k of ["video", "url", "default", "output", "mp4", "gif", "image"]) {
      if (typeof output[k] === "string") return [output[k]];
    }
  }
  return [];
}

async function loadProject() {
  try {
    return JSON.parse(await fsp.readFile(PROJECT_FILE, "utf8"));
  } catch {
    return { title: "Untitled Ostef Movie", scenes: [], meta: {}, updated: Date.now() };
  }
}
async function saveProject(p) {
  p.updated = Date.now();
  await fsp.writeFile(PROJECT_FILE, JSON.stringify(p, null, 2));
}

// ============================================================================
// MODEL ADAPTERS
// Each entry knows how to build the Replicate input for a given mode.
// `replicate.run("owner/model")` resolves the latest official version.
// ============================================================================
const MODELS = {
  "minimax/video-01": {
    label: "MiniMax Video-01 · Cinematic Text→Video (high quality)",
    modes: ["text", "direction"],
    build: (p) => ({ prompt: p.prompt, prompt_optimizer: true }),
  },
  "genmo/mochi-1": {
    label: "Genmo Mochi-1 · Text→Video (motion-rich)",
    modes: ["text", "direction"],
    build: (p) => ({ prompt: p.prompt, num_frames: 47 }),
  },
  "lightricks/ltx-video": {
    label: "LTX-Video · Fast Text/Image→Video",
    modes: ["text", "image", "direction"],
    build: (p) => {
      const o = { prompt: p.prompt };
      if (p.imageUrl) o.image_end_frame = p.imageUrl;
      return o;
    },
  },
  "stability-ai/stable-video-diffusion": {
    label: "Stable Video Diffusion · Image→Video",
    modes: ["image"],
    build: (p) => ({ input_image: p.imageUrl, motion_bucket_id: 127, fps: 8 }),
  },
  "wan-ai/wan-2.1-1.3b": {
    label: "Wan 2.1 · Text→Video",
    modes: ["text", "direction"],
    build: (p) => ({ prompt: p.prompt, size: "832*480", frame_num: 81 }),
  },
};

const DEFAULT_MODEL = "minimax/video-01";

// ============================================================================
// ROUTES
// ============================================================================

// ---- health / status -------------------------------------------------------
app.get("/api/health", async (_req, res) => {
  res.json({
    app: "Ostef AI",
    version: "1.0.0",
    ok: true,
    replicateConnected: !!replicate,
    ffmpeg: await ffmpegAvailable(),
    models: Object.fromEntries(
      Object.entries(MODELS).map(([id, m]) => [id, { label: m.label, modes: m.modes }])
    ),
    defaultModel: DEFAULT_MODEL,
  });
});

// ---- characters (consistent recurring cast) --------------------------------
app.get("/api/characters", async (_req, res) => {
  const files = (await fsp.readdir(DIRS.characters)).filter((f) => f.endsWith(".json"));
  const chars = await Promise.all(
    files.map(async (f) => JSON.parse(await fsp.readFile(path.join(DIRS.characters, f), "utf8")))
  );
  res.json(chars);
});

app.post("/api/characters", async (req, res) => {
  const { name, description, traits, seed, referenceUrl, imageData } = req.body || {};
  if (!name) return res.status(400).json({ error: "name is required" });
  const id = `char_${randomUUID().slice(0, 8)}`;
  let refPath = null;
  if (imageData) {
    refPath = path.join(DIRS.characters, `${id}.png`);
    const base64 = imageData.replace(/^data:image\/\w+;base64,/, "");
    await fsp.writeFile(refPath, Buffer.from(base64, "base64"));
    refPath = `/media/characters/${id}.png`;
  }
  const char = {
    id, name,
    description: description || "",
    traits: traits || {},
    seed: seed ?? Math.floor(Math.random() * 1_000_000),
    referenceUrl: referenceUrl || refPath,
    created: Date.now(),
  };
  await fsp.writeFile(path.join(DIRS.characters, `${id}.json`), JSON.stringify(char, null, 2));
  res.json(char);
});

app.delete("/api/characters/:id", async (req, res) => {
  const f = path.join(DIRS.characters, `${req.params.id}.json`);
  try { await fsp.unlink(f); } catch {}
  try { await fsp.unlink(f.replace(".json", ".png")); } catch {}
  res.json({ ok: true });
});

// ---- image upload (for image→video) ---------------------------------------
app.post("/api/upload", upload.single("image"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "no file" });
  res.json({
    url: `/media/uploads/${path.basename(req.file.path)}`,
    path: req.file.path,
    dataUri: fileToDataUri(req.file.path),
  });
});

// ---- GENERATE --------------------------------------------------------------
app.post("/api/generate", async (req, res) => {
  const {
    mode = "text",            // text | image | direction
    prompt = "",
    modelId = DEFAULT_MODEL,
    imageUrl,                 // URL or data URI (image→video)
    duration = 5,
    characterIds = [],
    aspect = "16:9",
    rawInput,                 // optional override JSON
  } = req.body || {};

  if (!prompt && mode !== "image") {
    return res.status(400).json({ error: "A prompt/direction is required." });
  }

  const model = MODELS[modelId] || MODELS[DEFAULT_MODEL];

  // ---------- DEMO MODE (no token) ----------
  if (!replicate) {
    return res.json({
      demo: true,
      message: "Demo render — add REPLICATE_API_TOKEN to .env to generate real cinematic video.",
      urls: [`/media/clips/demo_${Date.now()}.mp4`],
      prompt, modelId, mode, duration, aspect,
    });
  }

  // ---------- REAL GENERATION ----------
  try {
    let input;
    if (rawInput) {
      input = typeof rawInput === "string" ? JSON.parse(rawInput) : rawInput;
    } else {
      input = model.build({ prompt, imageUrl });
    }
    // Common tuning flags many models accept (ignored if unsupported)
    input = { ...input };
    if (aspect === "9:16") input.aspect_ratio = "9:16";
    else if (aspect === "1:1") input.aspect_ratio = "1:1";
    else input.aspect_ratio = "16:9";

    console.log(`[ostef] generating · ${modelId} · mode=${mode}`);
    const output = await replicate.run(modelId, { input });
    const urls = normalizeOutput(output);
    if (!urls.length) throw new Error("Model returned no media. Try another model or adjust the prompt.");

    // Download the first result locally so ffmpeg can stitch it later
    const localFiles = [];
    for (let i = 0; i < urls.length; i++) {
      const ext = (urls[i].split("?")[0].match(/\.(mp4|webm|mov|gif)$/i) || [".mp4"])[0];
      const dest = path.join(DIRS.clips, `clip_${Date.now()}_${i}${ext}`);
      try {
        await downloadToFile(urls[i], dest);
        localFiles.push(`/media/clips/${path.basename(dest)}`);
      } catch (e) {
        console.warn(`[ostef] could not cache clip locally: ${e.message}`);
      }
    }

    res.json({
      demo: false,
      urls,
      cached: localFiles,
      prompt, modelId, mode, duration, aspect,
    });
  } catch (err) {
    console.error("[ostef] generate error:", err.message);
    res.status(500).json({
      error: err.message || "Generation failed.",
      hint: "Try a different model, simplify the prompt, or pass rawInput with exact param names.",
    });
  }
});

// ---- NARRATION (clean audio) ----------------------------------------------
app.post("/api/narration", async (req, res) => {
  const { text = "", voice = "alloy" } = req.body || {};
  if (!text.trim()) return res.status(400).json({ error: "text is required" });

  if (!replicate) {
    return res.json({
      demo: true,
      message: "Demo narration — add REPLICATE_API_TOKEN to synthesise a real voice.",
      url: null, text,
    });
  }

  try {
    const tts = process.env.OSTEF_TTS_MODEL || "cjwbw/seamless-m4t";
    const out = await replicate.run(tts, {
      input: { text, tts_language: "English" },
    });
    const urls = normalizeOutput(out);
    if (!urls.length) throw new Error("TTS returned no audio.");
    const dest = path.join(DIRS.audio, `narr_${Date.now()}.wav`);
    await downloadToFile(urls[0], dest);
    res.json({ url: `/media/audio/${path.basename(dest)}`, text });
  } catch (err) {
    console.error("[ostef] narration error:", err.message);
    res.json({ demo: true, error: err.message, url: null, text });
  }
});

// ---- PROJECT state ---------------------------------------------------------
app.get("/api/project", async (_req, res) => res.json(await loadProject()));
app.post("/api/project", async (req, res) => {
  const p = req.body || { scenes: [] };
  await saveProject(p);
  res.json({ ok: true, updated: p.updated });
});

// ============================================================================
// RENDER — assemble scenes into one movie with ffmpeg
// ============================================================================
app.post("/api/render", async (req, res) => {
  const { scenes = [], title = "ostef_movie", aspect = "16:9", addNarration = true, music = null } = req.body || {};
  const haveFfmpeg = await ffmpegAvailable();
  if (!haveFfmpeg) {
    return res.status(400).json({
      error: "ffmpeg is not installed on this machine.",
      hint: "Install ffmpeg (https://ffmpeg.org/download.html) or use the EDL/Shot-list export instead.",
    });
  }

  const usable = scenes
    .map((s) => ({ ...s, src: (s.cached && s.cached[0]) || (s.urls && s.urls[0]) || s.url }))
    .filter((s) => s.src);

  if (!usable.length) {
    return res.status(400).json({
      error: "No generated scenes to render.",
      hint: "Generate at least one scene first. In demo mode without cached files, render needs local clips.",
    });
  }

  try {
    const [w, h] = aspect === "9:16" ? [1080, 1920] : aspect === "1:1" ? [1080, 1080] : [1920, 1080];
    const stamp = Date.now();
    const normDir = path.join(DIRS.renders, `norm_${stamp}`);
    await fsp.mkdir(normDir, { recursive: true });

    // 1) normalise each clip to identical codec/resolution/fps
    const normList = [];
    for (let i = 0; i < usable.length; i++) {
      const s = usable[i];
      const remote = s.src.startsWith("http");
      const inUrl = remote ? s.src : path.join(DATA, s.src.replace(/^\/media\//, ""));
      const out = path.join(normDir, `s${String(i).padStart(3, "0")}.mp4`);
      const vf = `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:black,fps=24,format=yuv420p`;

      // attach this scene's narration if present
      let narrationFile = null;
      if (addNarration && s.narrationUrl && !s.narrationUrl.includes("demo")) {
        narrationFile = path.join(DATA, s.narrationUrl.replace(/^\/media\//, ""));
      }
      try {
        const args = ["-y", "-i", inUrl];
        if (narrationFile && fs.existsSync(narrationFile)) args.push("-i", narrationFile);
        args.push("-vf", vf, "-r", "24", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p");
        if (narrationFile && fs.existsSync(narrationFile)) {
          args.push("-c:a", "aac", "-b:a", "192k", "-map", "0:v:0", "-map", "1:a:0", "-shortest");
        } else {
          args.push("-an");
        }
        args.push(out);
        await execFileP("ffmpeg", args, { maxBuffer: 20 * 1024 * 1024 });
        normList.push(out);
      } catch (e) {
        console.warn(`[ostef] normalise failed for scene ${i}: ${e.message}`);
      }
    }

    if (!normList.length) throw new Error("Could not normalise any scene clips. Check they are valid video files.");

    // 2) concat list
    const listFile = path.join(normDir, "list.txt");
    await fsp.writeFile(listFile, normList.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join("\n"));

    const outName = `${title.replace(/[^a-z0-9]+/gi, "_").toLowerCase() || "ostef"}_${stamp}.mp4`;
    const concatOut = path.join(DIRS.renders, outName);

    const concatArgs = ["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", concatOut];
    await execFileP("ffmpeg", concatArgs, { maxBuffer: 20 * 1024 * 1024 });

    // 3) optional background music bed
    let finalUrl = `/media/renders/${outName}`;
    if (music && /^https?:\/\//.test(music)) {
      const musFile = path.join(normDir, "music.src");
      try {
        await downloadToFile(music, musFile);
        const mixed = path.join(DIRS.renders, `mix_${outName}`);
        await execFileP("ffmpeg", [
          "-y", "-i", concatOut, "-i", musFile,
          "-filter_complex", "[1:a]volume=0.25,afade=t=in:st=0:d=2,afade=t=out:st=6:d=2[bg];[0:a][bg]amix=inputs=2:duration=first[a]",
          "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-shortest", mixed,
        ], { maxBuffer: 20 * 1024 * 1024 });
        finalUrl = `/media/renders/${path.basename(mixed)}`;
      } catch (e) {
        console.warn(`[ostef] music mix skipped: ${e.message}`);
      }
    }

    const totalDuration = await ffprobeDuration(path.join(DATA, finalUrl.replace(/^\/media\//, "")));
    res.json({
      ok: true,
      url: finalUrl,
      durationSec: totalDuration,
      sceneCount: normList.length,
    });
  } catch (err) {
    console.error("[ostef] render error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// EXPORT — EDL + shot list + timeline (CMX3600 + CSV + JSON)
// ============================================================================
app.post("/api/export/edl", async (req, res) => {
  const { scenes = [], title = "OSTEF_MOVIE", fps = 24 } = req.body || {};
  let t = 0;
  const ff = (sec) => {
    const f = Math.round((sec % 1) * fps);
    const s = Math.floor(sec) % 60;
    const m = Math.floor(sec / 60) % 60;
    const h = Math.floor(sec / 3600);
    const p = (n, l = 2) => String(n).padStart(l, "0");
    return `${p(h)}:${p(m)}:${p(s)}:${p(f, 2)}`;
  };

  // CMX3600 EDL
  const edl = [
    `TITLE: ${title}`,
    `FCM: NON-DROP FRAME`,
    "",
  ];
  const shotList = [["#", "EVENT", "CLIP", "IN", "OUT", "DURATION(s)", "MODE", "CAMERA", "LIGHTING", "PROMPT", "NARRATION"]];
  const timeline = [];

  scenes.forEach((s, i) => {
    const dur = Number(s.duration) || 5;
    const inTC = ff(t);
    const outTC = ff(t + dur);
    const evt = String(i + 1).padStart(3, "0");
    const clip = (s.name || `scene_${i + 1}`).toUpperCase().replace(/\s+/g, "_");
    edl.push(`${evt}  AX       AA/V  C        ${inTC} ${outTC} ${inTC} ${outTC}`);
    edl.push(`FROM CLIP NAME: ${clip}`);
    if (s.notes) edl.push(`COMMENT: ${s.notes}`);
    if (s.src) edl.push(`SOURCE FILE: ${s.src}`);
    edl.push("");

    shotList.push([
      String(i + 1), evt, clip, inTC, outTC, String(dur),
      s.mode || "", s.camera || "", s.lighting || "", (s.prompt || "").replace(/\n/g, " "), (s.narration || "").replace(/\n/g, " "),
    ]);
    timeline.push({
      index: i + 1, name: s.name || `Scene ${i + 1}`,
      in: inTC, out: outTC, duration: dur,
      mode: s.mode, camera: s.camera, lighting: s.lighting,
      prompt: s.prompt, narration: s.narration, src: s.src,
    });
    t += dur;
  });

  edl.push(`TOTAL DURATION: ${ff(t)}`);

  const stamp = Date.now();
  const base = title.replace(/[^a-z0-9]+/gi, "_").toLowerCase() || "ostef";
  const edlPath = path.join(DIRS.exports, `${base}_${stamp}.edl`);
  const csvPath = path.join(DIRS.exports, `${base}_shots_${stamp}.csv`);
  const jsonPath = path.join(DIRS.exports, `${base}_timeline_${stamp}.json`);

  await fsp.writeFile(edlPath, edl.join("\n"));
  await fsp.writeFile(csvPath, shotList.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"));
  await fsp.writeFile(jsonPath, JSON.stringify({ title, fps, totalDuration: t, timeline }, null, 2));

  res.json({
    ok: true,
    edl: `/media/exports/${path.basename(edlPath)}`,
    csv: `/media/exports/${path.basename(csvPath)}`,
    json: `/media/exports/${path.basename(jsonPath)}`,
    totalDuration: t,
  });
});

// ---- SPA fallback ----------------------------------------------------------
app.get("*", (_req, res) => res.sendFile(path.join(ROOT, "public", "index.html")));

function lanIp() {
  try {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] || []) {
        if (net.family === "IPv4" && !net.internal) return net.address;
      }
    }
  } catch {}
  return null;
}

app.listen(PORT, "0.0.0.0", () => {
  const ip = lanIp();
  console.log("");
  console.log("  ╔══════════════════════════════════════════════╗");
  console.log("  ║   🎬  OSTEF AI — Cinematic Video Studio      ║");
  console.log("  ╠══════════════════════════════════════════════╣");
  console.log(`  ║   💻 Computer: http://localhost:${PORT}        ║`);
  if (ip) console.log(`  ║   📱 Phone:    http://${ip}:${PORT}  (same WiFi) ║`);
  console.log(`  ║   Replicate:  ${replicate ? "✅ connected" : "⚪ demo mode (add token)"}            ║`);
  console.log("  ╚══════════════════════════════════════════════╝");
  console.log("");
});

export default app;
