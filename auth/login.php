<?php
/**
 * MasterInfo - Endpoint de Login
 * POST: { usuario: "...", senha: "..." } → { ok: true } ou { error: "..." }
 */

require_once __DIR__ . '/session.php';
require_once __DIR__ . '/credentials.php';

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Metodo nao permitido']);
    exit;
}

// ─── Rate limiting: 5 tentativas / 15 min por IP ───
// A tentativa e RESERVADA (count++) sob flock ANTES de validar a senha. Com o
// read-modify-write antigo (sem lock, incremento so apos a falha), uma rajada de
// requests paralelos lia o mesmo count e furava o teto de 5. Login OK zera o contador.
$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$rateFile = sys_get_temp_dir() . '/mi_login_' . md5($ip);

$rateFh = @fopen($rateFile, 'c+');
if ($rateFh === false) {
    // Fail-closed: sem contador nao ha protecao contra brute force.
    error_log('[login] rate-limit: nao foi possivel abrir ' . $rateFile);
    http_response_code(503);
    echo json_encode(['error' => 'Login indisponivel no momento. Tente novamente.']);
    exit;
}
flock($rateFh, LOCK_EX);
$rateRaw  = stream_get_contents($rateFh);
$rateData = ($rateRaw !== '' && $rateRaw !== false) ? json_decode($rateRaw, true) : null;
if (!is_array($rateData) || time() > ($rateData['reset'] ?? 0)) {
    $rateData = ['count' => 0, 'reset' => time() + 900];
}
$rateBlocked = (($rateData['count'] ?? 0) >= 5);
if (!$rateBlocked) {
    $rateData['count'] = ($rateData['count'] ?? 0) + 1;
    rewind($rateFh);
    ftruncate($rateFh, 0);
    fwrite($rateFh, json_encode($rateData));
    fflush($rateFh);
}
flock($rateFh, LOCK_UN);
fclose($rateFh);

if ($rateBlocked) {
    $wait = max(1, ($rateData['reset'] ?? time()) - time());
    http_response_code(429);
    header('Retry-After: ' . $wait);
    echo json_encode(['error' => "Muitas tentativas. Aguarde {$wait} segundos."]);
    exit;
}

// ─── Validar credenciais ───
$input = json_decode(file_get_contents('php://input'), true);
$user = trim($input['usuario'] ?? '');
$pass = $input['senha'] ?? '';

// Hash do usuario informado (null se nao existir). Usamos um hash dummy quando
// nao existe para que password_verify rode sempre e o tempo de resposta nao
// vaze quais usuarios sao validos (mitiga user enumeration por timing).
$storedHash = ADMIN_USERS[$user] ?? null;
$verifyHash = $storedHash ?? '$2y$12$0000000000000000000000000000000000000000000000000000u';

if ($storedHash === null || !password_verify($pass, $verifyHash)) {
    // Delay para dificultar brute force
    sleep(1);

    http_response_code(401);
    echo json_encode(['error' => 'Usuario ou senha invalidos']);
    exit;
}

// ─── Sucesso: iniciar sessao ───
file_put_contents($rateFile, json_encode(['count' => 0, 'reset' => time() + 900]), LOCK_EX);

if (session_status() === PHP_SESSION_NONE) session_start();
session_regenerate_id(true);

$_SESSION['admin_authenticated'] = true;
$_SESSION['admin_ip'] = $ip;
$_SESSION['admin_user'] = $user;
$_SESSION['last_regeneration'] = time();
$_SESSION['last_activity'] = time();
$_SESSION['csrf_token'] = bin2hex(random_bytes(32));

echo json_encode(['ok' => true]);
