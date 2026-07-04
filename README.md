# 🎬 Ostef AI — Cinematic Video Maker

**Ostef Viral Video Maker** (short name **Ostef AI**) is a self-hosted, downloadable
web studio for generating Hollywood-style cinematic videos with AI.

> Generate 60-second viral shorts **or** assemble up to **60-minute** features by
> chaining AI clips on a unified timeline — with **consistent recurring
> characters**, pro **camera direction**, **Hollywood lighting** and **clean audio**.

<p>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-f5c451?style=flat-square"></a>
  <img alt="Ostef AI" src="https://img.shields.io/badge/Ostef-AI-f5c451?style=flat-square">
  <img alt="platform" src="https://img.shields.io/badge/platform-Web_+_Mobile_PWA-5ad1e6?style=flat-square">
  <img alt="engine" src="https://img.shields.io/badge/engine-Replicate-5cd9a0?style=flat-square">
  <img alt="Node" src="https://img.shields.io/badge/node-%3E%3D18-8a93ab?style=flat-square">
  <img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-5cd9a0?style=flat-square">
</p>

<!-- Replace these with your own screenshots once you have them -->
<table>
  <tr>
    <td width="50%" align="center"><b>💻 Desktop Studio</b><br><sub>(screenshot placeholder)</sub></td>
    <td width="50%" align="center"><b>📱 Mobile PWA</b><br><sub>(screenshot placeholder)</sub></td>
  </tr>
</table>

---

## ✨ Features

| Capability | What it does |
|---|---|
| **3 generation modes** | **Text → Video**, **Image → Video**, **Direction → Video** (pick shot type, camera move, lighting & mood) |
| **Consistency Engine** | Define a character once (name, traits, **locked seed**, reference image) and reuse them across every scene |
| **Cinematic presets** | 10 lighting styles, 12 camera moves, 10 shot types, 10 moods — auto-composed into a graded prompt |
| **Clean audio** | Per-scene **narration / voiceover** (text-to-speech) + optional background music bed |
| **Long-form assembly** | Auto-stitch every scene into one MP4 (normalised to 24fps, fixed resolution) with **ffmpeg** |
| **Timeline export** | CMX3600 **EDL** + CSV shot list + JSON timeline for Premiere / DaVinci / Final Cut / CapCut |
| **Multi-model** | MiniMax Video-01, Genmo Mochi-1, LTX-Video, Stable Video Diffusion, Wan 2.1 |
| **Demo mode** | Runs fully with **no API key** — add a token later for real cinematic output |

---

## 🚀 Quick start

### 1. Requirements
- **Node.js 18+** — https://nodejs.org
- **ffmpeg** *(only needed for in-app MP4 render; EDL export works without it)* — https://ffmpeg.org/download.html
- A free **Replicate API token** — https://replicate.com  →  *Account → API tokens*

### 2. Install & run

**macOS / Linux**
```bash
cd ostef-ai
./start.sh
```

**Windows**
```bat
cd ostef-ai
start.bat
```

Or manually:
```bash
cd ostef-ai
npm install
cp .env.example .env      # Windows: copy .env.example .env
# edit .env and paste your REPLICATE_API_TOKEN
npm start
```

Then open **http://localhost:4321**

> Without a token the studio opens in **Demo Mode** — every button works and you
> can design your whole movie; just add a token to generate real video.

---

## 📱 Use it on your phone (installable PWA)

Ostef AI is a **mobile-first installable web app** — it runs on your phone over
WiFi, with a bottom thumb-nav, large tap targets and an app icon.

1. **Start the server** on your computer (see above). The terminal prints two
   addresses — one for the computer, one for the phone:
   ```
   💻 Computer: http://localhost:4321
   📱 Phone:    http://192.168.x.x:4321   (same WiFi)
   ```
2. **Make sure your phone is on the same WiFi** as the computer.
3. **Open the `📱 Phone` address** in your phone's browser.
4. **Install it as an app:**
   - **iPhone (Safari):** Share → *Add to Home Screen*. It launches fullscreen
     with the Ostef icon and the status bar styled to match.
   - **Android (Chrome):** menu → *Add to Home screen / Install app*.

**Notes**
- The computer must stay on and running the server while you use the phone app.
- For the *automatic* "Install app" prompt on Android, HTTPS is required; over
  plain WiFi the *Add to Home screen* shortcut works in all browsers.
- To use Ostef from **anywhere** (not just your WiFi), deploy it to any host
  with HTTPS (Render, Railway, Fly.io, Vercel + a small Node server). Ask and I
  can set that up.


---

## 🎯 How to make a movie

1. **Build your cast** — *Characters* tab → name, description, **locked seed**, optional reference image.
2. **Direct a scene** — *Studio* tab → choose **Text / Image / Direction**, pick camera, lighting, mood, attach recurring characters, write narration, then **⚡ Generate**.
3. **Repeat** — add scenes until you hit your target length (the timeline readout tracks total time).
4. **Assemble** — *Render & Export* tab → **Render MP4** (stitches with ffmpeg) **and/or** **Export EDL** (for your editor).

---

## 🧩 Configuration (`.env`)

```env
REPLICATE_API_TOKEN=        # required for real video
OSTEF_TTS_MODEL=            # optional custom narration model
PORT=4321                   # studio port
```

---

## 🗂️ Project layout

```
ostef-ai/
├── server/index.js     # Express engine: generate, characters, render, export
├── public/
│   ├── index.html      # Studio UI
│   ├── styles.css      # Cinematic theme
│   └── app.js          # Front-end logic
├── data/               # generated clips, audio, renders, exports (gitignored)
├── projects/           # saved project JSON (gitignored)
├── start.sh / start.bat
└── .env.example
```

---

## ❓ FAQ

**Does it really make 60-minute movies?**
AI video models produce short clips (a few seconds each). Ostef chains many of them
and assembles them on one timeline — so a 60-min feature = hundreds of directed
scenes stitched together. The longer the movie, the more scenes (and Replicate
credits) you'll use.

**Why are my characters consistent?**
The consistency engine locks each character's description + seed + reference into a
profile and re-injects it into every scene prompt that selects that character.

**Render says "ffmpeg missing"?**
Install ffmpeg, or use the **Export EDL** route which needs no ffmpeg.

---

## 📜 License
MIT © Ostef — see [LICENSE](LICENSE).

---

## 🤝 Contributing
Pull requests are welcome! See [CONTRIBUTING.md](.github/CONTRIBUTING.md).
Found a bug or have an idea? Open an [issue](../../issues).
Security issue? See [SECURITY.md](.github/SECURITY.md) — please report privately.
