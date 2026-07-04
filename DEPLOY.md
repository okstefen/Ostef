# 🚀 Ostef AI — Deployment Guide

Deploy Ostef AI to the cloud so you (and anyone you share the link with) can make
cinematic videos from a phone, anywhere. Free tiers are enough to get started.

> **TL;DR — easiest path:** push the code to GitHub → deploy on **Render** with the
> included `render.yaml` Blueprint → add your Replicate token → done. ~5 minutes.

---

## 0. Before you start

You need:
- The **Ostef AI** code on **GitHub** (a public or private repo).
- A free **Replicate API token** → https://replicate.com/account/api-tokens
  (this is the only secret — paste it where noted below).

**Push to GitHub** (if you haven't):
```bash
cd ostef-ai
git init
git add .
git commit -m "Ostef AI — cinematic video studio"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/ostef-ai.git
git push -u origin main
```

> ⚠️ Confirm `.gitignore` keeps `.env` and `data/` out of git (it already does).
> **Never commit your Replicate token.** Add it as a secret on the host instead.

---

## 1. Render (recommended · free tier · Docker)

Render reads `render.yaml` and builds everything, including ffmpeg.

1. Go to **https://dashboard.render.com** → sign in with GitHub.
2. **New +** → **Blueprint** → select your `ostef-ai` repo.
3. Render detects `render.yaml` and creates the `ostef-ai` web service + a 1GB
   persistent disk automatically.
4. Apply → wait for the build (~2–4 min first time).
5. **Add your token:** Dashboard → your `ostef-ai` service → **Environment** →
   **Add Environment Variable**:
   - Key: `REPLICATE_API_TOKEN`
   - Value: `r8_...` (your token)
6. Render redeploys. Open the URL it gives you, e.g.
   `https://ostef-ai.onrender.com` — done!

**Install on your phone:** open the URL in mobile Safari/Chrome →
*Add to Home Screen*. Because it's now HTTPS, the full PWA install works, including
the "Install app" prompt on Android.

**Render free tier notes:**
- The service spins down after 15 min idle (first request after that takes ~30s
  to wake it). For always-on, upgrade to the **Starter** plan (~$7/mo).
- The 1GB disk is free and persists your generated clips across deploys.

---

## 2. Fly.io (alternative · generous free allowance)

1. Install the Fly CLI: https://fly.io/docs/hands-on/install-flyctl/
2. From the `ostef-ai` folder:
   ```bash
   fly auth login
   fly launch            # it sees fly.toml; say NO when it offers to tweak the Dockerfile
   fly secrets set REPLICATE_API_TOKEN=r8_xxx
   fly volumes create ostef_data --size 1
   fly deploy
   fly apps open
   ```
3. You'll get a URL like `https://ostef-ai.fly.dev`.

---

## 3. Railway / Any Docker host

The included `Dockerfile` runs anywhere that speaks Docker (Railway, DigitalOcean
App Platform, Google Cloud Run, a VPS, etc.):
- Expose port **4321** (or set `PORT`).
- Mount a persistent volume at **`/data`** (or set `DATA_DIR`).
- Set env vars: `REPLICATE_API_TOKEN` (required for real video), `PORT`, `DATA_DIR`.

---

## 4. Local tunnel — instant public URL (temporary)

Want a public link *right now* without deploying? From the `ostef-ai` folder:
```bash
npm install
PORT=4321 node server/index.js &
npx localtunnel --port 4321     # prints a https://xxx.loca.lt URL
```
Caveats: it dies when your computer sleeps/shuts down, and localtunnel shows a
warning page to first-time visitors. Use a real deploy (above) for anything
permanent.

---

## 5. Environment variables reference

| Variable | Required? | Purpose |
|---|---|---|
| `REPLICATE_API_TOKEN` | **Yes** for real video | Your Replicate API token |
| `PORT` | No (default `4321`) | Port the server listens on |
| `DATA_DIR` | No (default `./data`) | Persistent storage path; mount a disk here on cloud |
| `OSTEF_TTS_MODEL` | No | Custom narration (TTS) model on Replicate |

---

## 6. Updating after deployment

Just `git push` — Render/Fly auto-redeploy from your `main` branch
(`autoDeploy: true` in render.yaml). Your generated clips and projects stay on the
persistent disk.

Happy filmmaking 🎬
