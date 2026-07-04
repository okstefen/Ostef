#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
#  Ostef AI — push-to-github.sh
#  One command to initialise git, make the first commit, create
#  the GitHub repo, and push — all from your terminal.
#
#  PREREQS:
#    • git installed        → https://git-scm.com
#    • GitHub CLI installed → https://cli.github.com   (recommended)
#      OR you create the empty repo manually on github.com first
#
#  USAGE:
#    ./push-to-github.sh                 # interactive — asks for repo name
#    ./push-to-github.sh ostef-ai        # pass repo name directly
#    ./push-to-github.sh ostef-ai public # name + visibility
# ═══════════════════════════════════════════════════════════════
set -e
cd "$(dirname "$0")"

REPO="${1:-ostef-ai}"
VISIBILITY="${2:-}"   # public | private  (auto-detected if empty)

# ── colours ──
G="\033[1;32m"; Y="\033[1;33m"; C="\033[1;36m"; R="\033[0m"

echo -e "${C}🎬 Ostef AI — GitHub exporter${R}"
echo ""

# ── 1. safety: ensure no secret is staged ──
echo -e "${Y}Step 1/5  — secret safety check${R}"
if [ -f .env ]; then
  echo "   .env exists locally (good — it's gitignored and will NOT be uploaded)."
fi
echo "   .gitignore present: $([ -f .gitignore ] && echo 'yes ✅' || echo 'NO ❌')"
echo ""

# ── 2. init git if needed ──
echo -e "${Y}Step 2/5  — git repository${R}"
if [ -d .git ]; then
  echo "   Existing git repo found. Adding new files."
else
  git init -q
  git branch -M main 2>/dev/null || true
  echo "   ✅ Initialised git repo on 'main'."
fi

# ── 3. stage + commit ──
echo -e "${Y}Step 3/5  — staging & committing${R}"
git add -A

# hard guard: abort if .env somehow got staged
if git diff --cached --name-only | grep -qx '.env'; then
  echo -e "${R}   ⛔ ABORTED: .env is staged! It contains your secret token.${R}"
  echo "   Run: git rm --cached .env  then re-run this script."
  exit 1
fi
STAGED=$(git diff --cached --name-only | wc -l | tr -d ' ')
echo "   Files staged: $STAGED"

# commit only if there's something new
if git diff --cached --quiet; then
  echo "   Nothing new to commit."
else
  git commit -q -m "🎬 Ostef AI v1.1 — cinematic AI video studio (mobile PWA + cloud deploy)"
  echo "   ✅ Committed."
fi
echo ""

# ── 4. create the GitHub repo ──
echo -e "${Y}Step 4/5  — create GitHub repo '${REPO}'${R}"
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  # visibility
  [ -z "$VISIBILITY" ] && read -rp "   Visibility [public/private] (default public): " VISIBILITY
  VISIBILITY="${VISIBILITY:-public}"
  if gh repo view "$REPO" >/dev/null 2>&1; then
    echo "   Repo '$REPO' already exists on GitHub — using it."
  else
    echo "   Creating ${VISIBILITY} repo via GitHub CLI…"
    gh repo create "$REPO" "--$VISIBILITY" --source=. --remote=origin --push
    echo -e "   ${G}✅ Created and pushed!${R}"
    echo ""
    echo -e "${G}════════════════════════════════════════════${R}"
    REPO_URL=$(gh repo view "$REPO" --json url -q .url 2>/dev/null || echo "")
    echo -e "${G}  🎉 Your repo: ${REPO_URL}${R}"
    echo -e "${G}════════════════════════════════════════════${R}"
    exit 0
  fi
else
  echo -e "   ${Y}GitHub CLI not authenticated (or not installed).${R}"
  echo "   → Create the repo manually first:"
  echo "       1. Go to https://github.com/new"
  echo "       2. Name it: ${REPO}"
  echo "       3. Do NOT add README/.gitignore/license (we have them)"
  echo "       4. Click Create repository"
  echo ""
  read -rp "   Paste your repo URL (or press Enter for default): " REPO_URL
  REPO_URL="${REPO_URL:-https://github.com/YOUR_USERNAME/${REPO}.git}"
fi
echo ""

# ── 5. push ──
echo -e "${Y}Step 5/5  — pushing to GitHub${R}"
git remote remove origin 2>/dev/null || true
git remote add origin "$REPO_URL"
git push -u origin main

echo ""
echo -e "${G}════════════════════════════════════════════${R}"
echo -e "${G}  🎉 Ostef AI pushed to GitHub!${R}"
echo -e "${G}  Repo: ${REPO_URL}${R}"
echo -e "${G}════════════════════════════════════════════${R}"
echo ""
echo "Next: deploy it — see DEPLOY.md (Render Blueprint recommended)."
