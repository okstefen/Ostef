# ─────────────────────────────────────────────────────────────
#  Ostef AI — production image
#  Bundles Node 20 + ffmpeg (for MP4 assembly) in one portable
#  image that runs identically on Render, Fly.io, Railway,
#  Docker, Kubernetes, etc.
# ─────────────────────────────────────────────────────────────
FROM node:20-bookworm-slim

# ffmpeg + ffprobe (needed for the in-app Render MP4 feature)
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# install deps first (better layer caching)
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

# copy app source
COPY . .

# defaults (overridden by the host platform)
ENV NODE_ENV=production
ENV PORT=4321
ENV DATA_DIR=/data

EXPOSE 4321

# persistent volume mount point for generated clips/renders
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.js"]
