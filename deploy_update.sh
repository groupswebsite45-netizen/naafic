#!/bin/bash
# =============================================================================
# Automated Webhook Continuous Deployment Script
# Somali American Hospital Management System
# =============================================================================

export PATH="/home/user/.local/node/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
export PM2_HOME="/home/user/web/somaliamerican.somroyaltech.com/private/.pm2"
APP_DIR="/home/user/web/somaliamerican.somroyaltech.com/private/app"
WEB_DIR="/home/user/web/somaliamerican.somroyaltech.com/public_html"
LOG_FILE="$WEB_DIR/deploy.log"

echo "==========================================================" >> "$LOG_FILE"
echo "=== [$(date)] Instant Webhook Deployment Started ===" >> "$LOG_FILE"

cd "$APP_DIR" || exit 1

# 1. Fetch latest changes from GitHub
echo "[1/5] Fetching code from origin main..." >> "$LOG_FILE"
git fetch origin main >> "$LOG_FILE" 2>&1
git reset --hard origin/main >> "$LOG_FILE" 2>&1

# 2. Copy/symlink webhook and assets to public_html
cp "$APP_DIR/deploy-webhook.php" "$WEB_DIR/deploy-webhook.php" 2>/dev/null || true
ln -sfn "$APP_DIR/.next/static" "$WEB_DIR/_next/static" 2>/dev/null || true

# 3. Prisma generate
echo "[2/5] Generating Prisma client..." >> "$LOG_FILE"
npx prisma generate >> "$LOG_FILE" 2>&1

# 4. Build Next.js
echo "[3/5] Compiling Next.js application..." >> "$LOG_FILE"
rm -rf .next >> "$LOG_FILE" 2>&1
npm run build >> "$LOG_FILE" 2>&1

# 5. Reload PM2 process smoothly
echo "[4/5] Reloading PM2 process 'hospital-system'..." >> "$LOG_FILE"
pm2 restart hospital-system >> "$LOG_FILE" 2>&1 || pm2 start npm --name "hospital-system" --cwd "$APP_DIR" -- run start -- -p 3002 >> "$LOG_FILE" 2>&1
pm2 save >> "$LOG_FILE" 2>&1

# 6. Verify health
echo "[5/5] Verifying health on Port 3002..." >> "$LOG_FILE"
sleep 2
STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3002/login)
echo "=== [$(date)] Deployment Finished! Port 3002 Status: $STATUS ===" >> "$LOG_FILE"
