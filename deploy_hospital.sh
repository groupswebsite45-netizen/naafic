#!/bin/bash
# =============================================================================
# Automated Deployment Script for Somali American Hospital Management System
# Domain: https://somaliamerican.somroyaltech.com
# Port: 3002 (Dedicated PM2 Process)
# =============================================================================
export PATH="/home/user/.local/node/bin:/usr/local/bin:/usr/bin:/bin:$PATH"

APP_DIR="/home/user/web/somaliamerican.somroyaltech.com/private/app"
WEB_DIR="/home/user/web/somaliamerican.somroyaltech.com/public_html"

echo "=== 1. Starting Deployment at $(date) ==="

mkdir -p "$APP_DIR"
cd "$APP_DIR"

# 2. Sync Repository
echo "=== 2. Syncing Repository from GitHub ==="
if [ ! -d ".git" ]; then
    git init .
    git remote add origin https://${GITHUB_USER:-YOUR_GITHUB_USER}:${GITHUB_TOKEN:-YOUR_GITHUB_TOKEN}@github.com/groupswebsite45-netizen/naafic.git
else
    git remote set-url origin https://${GITHUB_USER:-YOUR_GITHUB_USER}:${GITHUB_TOKEN:-YOUR_GITHUB_TOKEN}@github.com/groupswebsite45-netizen/naafic.git
fi

git fetch origin main
git reset --hard origin/main

# 3. Import Database
echo "=== 3. Importing Database into user_hospital_db ==="
if [ -f "hospital_db_clean.sql" ]; then
    mysql -u user_hospital_user -pIntelligent098 user_hospital_db < hospital_db_clean.sql || true
    echo "Database import finished!"
fi

# 4. Configure Production Environment
echo "=== 4. Setting up .env.production ==="
cat > .env << 'ENVEOF'
PORT=3002
NODE_ENV=production
DATABASE_URL="mysql://user_hospital_user:Intelligent098@localhost:3306/user_hospital_db?connection_limit=30&pool_timeout=30"
JWT_SECRET="09d25e094faa6ca2556c818166b7a9563b93f7099f6f0f4caa6cf63b88e8d3e7"
RESEND_API_KEY="${RESEND_API_KEY:-YOUR_RESEND_API_KEY}"
MAIL_FROM="Somali American Hospital <onboarding@resend.dev>"
NEXT_PUBLIC_APP_URL="https://somaliamerican.somroyaltech.com"
NEXT_TELEMETRY_DISABLED=1
ENVEOF

# 5. Build Application
echo "=== 5. Installing Dependencies & Building ==="
export PATH="/home/user/.local/node/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
export PM2_HOME="/home/user/web/somaliamerican.somroyaltech.com/private/.pm2"
mkdir -p "$PM2_HOME"

which node npm pm2
npm install --production=false
npx prisma generate
rm -rf .next
npm run build

# 6. PM2 Daemon on Port 3002
echo "=== 6. Launching on PM2 Port 3002 ==="
export PM2_HOME="/home/user/web/somaliamerican.somroyaltech.com/private/.pm2"
pm2 delete hospital-system 2>/dev/null || true
pm2 start npm --name "hospital-system" --cwd "$APP_DIR" -- run start -- -p 3002
sleep 3
pm2 status
pm2 save

# Ensure port 3002 is responding, if PM2 failed for any reason, launch background process
if ! curl -s http://127.0.0.1:3002 > /dev/null 2>&1; then
    echo "PM2 not responding yet, verifying background runner..."
    pkill -f "next-server.*3002" 2>/dev/null || true
    nohup "$APP_DIR/node_modules/.bin/next" start -p 3002 > "$APP_DIR/server.log" 2>&1 &
    sleep 3
fi

# 7. Configure Web Root & Reverse Proxy
echo "=== 7. Configuring Web Root Reverse Proxy ==="
cd "$WEB_DIR"

cat > .htaccess << 'HTACCESSEOF'
DirectoryIndex index.php
DirectorySlash Off

<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteBase /
    RewriteCond %{REQUEST_FILENAME} -f
    RewriteRule ^ - [L]
    RewriteRule ^ index.php [L,QSA]
</IfModule>
HTACCESSEOF

cat > index.php << 'PHPEOF'
<?php
// Reverse Proxy to PM2 Port 3002
$targetPort = 3002;
$targetHost = '127.0.0.1';
$requestUri = $_SERVER['REQUEST_URI'];
$method = $_SERVER['REQUEST_METHOD'];

$ch = curl_init();
curl_setopt($ch, CURLOPT_URL, "http://$targetHost:$targetPort$requestUri");
curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_HEADER, true);
curl_setopt($ch, CURLOPT_FOLLOWLOCATION, false);
curl_setopt($ch, CURLOPT_TIMEOUT, 60);

// Forward Headers
$headers = [];
foreach (getallheaders() as $key => $val) {
    if (strtolower($key) !== 'host') {
        $headers[] = "$key: $val";
    }
}
$headers[] = "Host: " . $_SERVER['HTTP_HOST'];
$headers[] = "X-Forwarded-For: " . ($_SERVER['REMOTE_ADDR'] ?? '');
$headers[] = "X-Forwarded-Proto: " . (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http');
curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);

// Forward Body for POST/PUT/PATCH
if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'])) {
    $body = file_get_contents('php://input');
    curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
}

$response = curl_exec($ch);
if ($response === false) {
    http_response_code(502);
    echo "<h1>502 Bad Gateway</h1><p>Hospital application on port $targetPort is starting up or unavailable: " . htmlspecialchars(curl_error($ch)) . "</p>";
    exit;
}

$headerSize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$headerStr = substr($response, 0, $headerSize);
$bodyStr = substr($response, $headerSize);

http_response_code($httpCode);

// Send response headers
foreach (explode("\r\n", $headerStr) as $headerLine) {
    if (!empty($headerLine) && !stripos($headerLine, 'Transfer-Encoding:') && !stripos($headerLine, 'HTTP/')) {
        header($headerLine, false);
    }
}

echo $bodyStr;
PHPEOF

# Symlink static assets for speed
mkdir -p _next
rm -rf _next/static
ln -sfn "$APP_DIR/.next/static" _next/static

# Status check
cat > status.php << 'STATUSEOF'
<?php
header('Content-Type: application/json');
$ch = curl_init('http://127.0.0.1:3002');
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_TIMEOUT, 3);
$res = curl_exec($ch);
$code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);
echo json_encode([
    'hospital_system' => 'online',
    'port_3002_http_status' => $code,
    'timestamp' => date('Y-m-d H:i:s')
]);
STATUSEOF

echo "=== Deployment Finished Successfully at $(date) ==="
