<?php
// =============================================================================
// GitHub Webhook Handler for Somali American Hospital Management System
// URL: https://somaliamerican.somroyaltech.com/deploy-webhook.php
// =============================================================================

define('WEBHOOK_SECRET', 'SomaliAmerican2026SecOps!');
$logFile = '/home/user/web/somaliamerican.somroyaltech.com/public_html/deploy.log';

function logMsg($msg) {
    global $logFile;
    file_put_contents($logFile, date('[Y-m-d H:i:s] ') . $msg . "\n", FILE_APPEND);
}

$payload = file_get_contents('php://input');
$signature = $_SERVER['HTTP_X_HUB_SIGNATURE_256'] ?? '';
$secretParam = $_GET['secret'] ?? '';

$authorized = false;
if (!empty($secretParam) && hash_equals(WEBHOOK_SECRET, $secretParam)) {
    $authorized = true;
} elseif (!empty($signature)) {
    $expected = 'sha256=' . hash_hmac('sha256', $payload, WEBHOOK_SECRET);
    if (hash_equals($expected, $signature)) {
        $authorized = true;
    }
}

if (!$authorized) {
    http_response_code(403);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'Forbidden: Invalid signature or secret']);
    exit;
}

$data = json_decode($payload, true);
if (isset($data['zen'])) {
    header('Content-Type: application/json');
    echo json_encode(['status' => 'pong', 'zen' => $data['zen']]);
    exit;
}

if (isset($data['ref']) && $data['ref'] !== 'refs/heads/main') {
    header('Content-Type: application/json');
    echo json_encode(['status' => 'ignored', 'ref' => $data['ref'], 'reason' => 'Not main branch']);
    exit;
}

logMsg("GitHub Webhook triggered for commit: " . ($data['after'] ?? 'unknown'));

$script = '/home/user/web/somaliamerican.somroyaltech.com/private/app/deploy_update.sh';
$cmd = "bash $script >> $logFile 2>&1 &";

logMsg("Running cmd: $cmd | User: " . exec('whoami') . " | Exec exists: " . (function_exists('exec') ? 'yes' : 'no'));
$out = [];
$return_var = -1;
exec($cmd, $out, $return_var);
logMsg("Exec finished with return code: $return_var | Output: " . implode(" ", $out));

header('Content-Type: application/json');
echo json_encode([
    'status' => 'success',
    'message' => 'Automatic deployment initiated in background',
    'timestamp' => date('Y-m-d H:i:s')
]);
