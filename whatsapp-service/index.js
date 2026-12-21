require('dotenv').config();
const express = require('express');
const { SessionManager } = require('./sessionManager');

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = parseInt(process.env.PORT || '3001', 10);
const API_SECRET = process.env.WHATSAPP_SERVICE_SECRET || 'dev-whatsapp-secret';

const manager = new SessionManager();

function requireApiKey(req, res, next) {
  const key = req.header('X-API-Key');
  if (!key || key !== API_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'syncro-whatsapp-service',
    storage: manager.isUsingDatabase() ? 'postgres' : 'filesystem',
  });
});

app.get('/sessions/:coachId/status', requireApiKey, async (req, res) => {
  const { coachId } = req.params;
  try {
    const status = await manager.waitUntilSettled(coachId, 8000);
    res.json(status);
  } catch (_) {
    res.json(manager.getStatus(coachId));
  }
});

app.post('/sessions/:coachId/connect', requireApiKey, async (req, res) => {
  const { coachId } = req.params;
  try {
    const status = await manager.initSession(coachId);
    res.json(status);
  } catch (err) {
    console.error(`[WA] connect error for ${coachId}:`, err);
    res.status(500).json({ error: err.message || 'Error iniciando sesión' });
  }
});

app.post('/sessions/:coachId/disconnect', requireApiKey, async (req, res) => {
  const { coachId } = req.params;
  try {
    const status = await manager.disconnectSession(coachId);
    res.json(status);
  } catch (err) {
    console.error(`[WA] disconnect error for ${coachId}:`, err);
    res.status(500).json({ error: err.message || 'Error desconectando sesión' });
  }
});

app.post('/sessions/:coachId/send', requireApiKey, async (req, res) => {
  const { coachId } = req.params;
  const { phone, message } = req.body || {};

  if (!phone || !message) {
    return res.status(400).json({ error: 'phone y message son obligatorios' });
  }

  try {
    const result = await manager.sendMessage(coachId, phone, message);
    res.json(result);
  } catch (err) {
    const statusMap = {
      SESSION_DISCONNECTED: 503,
      INVALID_PHONE: 400,
      NOT_ON_WHATSAPP: 404,
    };
    const httpStatus = statusMap[err.code] || 500;
    res.status(httpStatus).json({
      ok: false,
      code: err.code || 'SEND_FAILED',
      error: err.message || 'Error enviando mensaje',
    });
  }
});

app.listen(PORT, async () => {
  console.log(
    `[WA] syncro-whatsapp-service escuchando en http://localhost:${PORT} (storage=${
      manager.isUsingDatabase() ? 'postgres' : 'filesystem'
    })`
  );
  await manager.restoreExistingSessions();
});
