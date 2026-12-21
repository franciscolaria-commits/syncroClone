const fs = require('fs');
const path = require('path');
const pino = require('pino');
const QRCode = require('qrcode');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  jidNormalizedUser,
} = require('@whiskeysockets/baileys');
const {
  getPool,
  ensureAuthTable,
  listSavedCoachIds,
  deleteCoachSession,
  usePostgresAuthState,
} = require('./postgresAuthState');

const SESSIONS_DIR = process.env.SESSIONS_DIR
  ? path.resolve(process.env.SESSIONS_DIR)
  : path.resolve(__dirname, 'sessions');

if (!fs.existsSync(SESSIONS_DIR)) {
  fs.mkdirSync(SESSIONS_DIR, { recursive: true });
}

const logger = pino({ level: process.env.LOG_LEVEL || 'warn' });

/**
 * Normalize phone number to digits suitable for WhatsApp JID.
 * Handles common Argentina mobile formats (adding 549 if 10 local digits).
 */
function normalizePhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  if (digits.length === 10 && !digits.startsWith('54')) {
    digits = `549${digits}`;
  } else if (digits.startsWith('54') && !digits.startsWith('549') && digits.length === 12) {
    digits = `549${digits.slice(2)}`;
  }

  return digits;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class SessionManager {
  constructor() {
    /** @type {Map<string, object>} */
    this.sessions = new Map();
    this.restorePromise = null;
  }

  isUsingDatabase() {
    return Boolean(getPool());
  }

  _getSessionDir(coachId) {
    const safeId = String(coachId).replace(/[^a-zA-Z0-9_-]/g, '');
    return path.join(SESSIONS_DIR, safeId);
  }

  _getOrCreateState(coachId) {
    if (!this.sessions.has(coachId)) {
      this.sessions.set(coachId, {
        coachId,
        socket: null,
        status: 'disconnected', // 'disconnected' | 'connecting' | 'qr_ready' | 'connected'
        qrBase64: null,
        phoneNumber: null,
        lastError: null,
        reconnectAttempts: 0,
        manualDisconnect: false,
        hasRegisteredCreds: false,
      });
    }
    return this.sessions.get(coachId);
  }

  getStatus(coachId) {
    const state = this.sessions.get(coachId);
    if (!state) {
      return {
        status: 'disconnected',
        qr_base64: null,
        phone_number: null,
        last_error: null,
        storage: this.isUsingDatabase() ? 'postgres' : 'filesystem',
      };
    }
    return {
      status: state.status,
      qr_base64: state.status === 'qr_ready' ? state.qrBase64 : null,
      phone_number: state.phoneNumber,
      last_error: state.lastError,
      storage: this.isUsingDatabase() ? 'postgres' : 'filesystem',
    };
  }

  /**
   * Espera brevemente si el contenedor recién despertó (cold start en Render Free)
   * y una sesión con credenciales ya registradas en PostgreSQL está reconectando.
   */
  async waitUntilSettled(coachId, timeoutMs = 10000) {
    if (this.restorePromise) {
      try {
        await Promise.race([this.restorePromise, sleep(3000)]);
      } catch (_) {
        // ignore
      }
    }

    const state = this.sessions.get(coachId);
    if (!state || !state.hasRegisteredCreds || state.status !== 'connecting') {
      return this.getStatus(coachId);
    }

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (state.status !== 'connecting') break;
      await sleep(250);
    }
    return this.getStatus(coachId);
  }

  async _loadAuthState(coachId) {
    if (this.isUsingDatabase()) {
      return usePostgresAuthState(coachId);
    }
    const sessionDir = this._getSessionDir(coachId);
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true });
    }
    return useMultiFileAuthState(sessionDir);
  }

  async _clearPersistedSession(coachId) {
    if (this.isUsingDatabase()) {
      try {
        await deleteCoachSession(coachId);
      } catch (err) {
        console.error(`[WA-DB] Error eliminando sesión de ${coachId} en PostgreSQL:`, err.message);
      }
    }
    const dir = this._getSessionDir(coachId);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  async initSession(coachId) {
    const state = this._getOrCreateState(coachId);

    if (state.status === 'connected' && state.socket) {
      return this.getStatus(coachId);
    }

    if (state.socket) {
      try {
        state.socket.ev.removeAllListeners();
        state.socket.end(undefined);
      } catch (_) {
        // ignore cleanup error
      }
      state.socket = null;
    }

    state.manualDisconnect = false;
    state.status = 'connecting';
    state.lastError = null;
    state.qrBase64 = null;

    const { state: authState, saveCreds } = await this._loadAuthState(coachId);
    state.hasRegisteredCreds = Boolean(authState?.creds?.me?.id || authState?.creds?.registered);
    if (authState?.creds?.me?.id && !state.phoneNumber) {
      state.phoneNumber = String(authState.creds.me.id).split(':')[0].split('@')[0] || null;
    }

    let version;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
    } catch (_) {
      version = undefined;
    }

    const socket = makeWASocket({
      version,
      auth: authState,
      logger,
      printQRInTerminal: false,
      browser: ['Syncro', 'Chrome', '1.0.0'],
      markOnlineOnConnect: false,
    });

    state.socket = socket;

    socket.ev.on('creds.update', async () => {
      try {
        await saveCreds();
        if (authState?.creds?.me?.id) {
          state.hasRegisteredCreds = true;
        }
      } catch (err) {
        console.error(`[WA] Error guardando creds para ${coachId}:`, err.message);
      }
    });

    socket.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          state.qrBase64 = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
          state.status = 'qr_ready';
          state.lastError = null;
        } catch (err) {
          state.lastError = `Error generando QR: ${err.message}`;
        }
      }

      if (connection === 'open') {
        state.status = 'connected';
        state.qrBase64 = null;
        state.lastError = null;
        state.reconnectAttempts = 0;
        state.hasRegisteredCreds = true;
        const rawId = socket.user?.id || authState?.creds?.me?.id || '';
        state.phoneNumber = rawId.split(':')[0].split('@')[0] || null;
        console.log(
          `[WA] Sesión conectada para entrenador ${coachId} (${state.phoneNumber || 'desconocido'}) [storage=${
            this.isUsingDatabase() ? 'postgres' : 'filesystem'
          }]`
        );
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const isLoggedOut = statusCode === DisconnectReason.loggedOut;
        console.log(`[WA] Sesión cerrada para ${coachId}. Código: ${statusCode}. Manual: ${state.manualDisconnect}`);

        state.socket = null;
        state.qrBase64 = null;

        if (state.manualDisconnect || isLoggedOut) {
          state.status = 'disconnected';
          state.phoneNumber = null;
          state.hasRegisteredCreds = false;
          state.lastError = isLoggedOut ? 'Sesión cerrada desde el teléfono.' : null;
          await this._clearPersistedSession(coachId);
          return;
        }

        // Auto-reconnect with bounded backoff (sin borrar credenciales de PostgreSQL)
        if (state.reconnectAttempts < 8) {
          state.reconnectAttempts += 1;
          state.status = 'connecting';
          const delayMs = Math.min(2500 * state.reconnectAttempts, 15000);
          setTimeout(() => {
            if (!state.manualDisconnect) {
              this.initSession(coachId).catch((err) => {
                state.status = 'disconnected';
                state.lastError = err.message;
              });
            }
          }, delayMs);
        } else {
          state.status = 'disconnected';
          state.lastError = 'No se pudo reconectar tras varios intentos. Tocá actualizar o revinculá si cerraste sesión.';
        }
      }
    });

    return this.getStatus(coachId);
  }

  async sendMessage(coachId, rawPhone, text) {
    await this.waitUntilSettled(coachId, 10000);
    let state = this.sessions.get(coachId);

    // Si hay credenciales en PostgreSQL pero la sesión quedó en disconnected por hipo de red, intentar levantarla una vez
    if ((!state || state.status === 'disconnected') && this.isUsingDatabase()) {
      const savedIds = await listSavedCoachIds().catch(() => []);
      if (savedIds.includes(coachId)) {
        await this.initSession(coachId);
        await this.waitUntilSettled(coachId, 10000);
        state = this.sessions.get(coachId);
      }
    }

    if (!state || state.status !== 'connected' || !state.socket) {
      const err = new Error('SESSION_DISCONNECTED');
      err.code = 'SESSION_DISCONNECTED';
      throw err;
    }

    const phone = normalizePhone(rawPhone);
    if (!phone) {
      const err = new Error('INVALID_PHONE');
      err.code = 'INVALID_PHONE';
      throw err;
    }

    const jid = jidNormalizedUser(`${phone}@s.whatsapp.net`);
    const ownPhone = state.phoneNumber ? normalizePhone(state.phoneNumber) : null;
    let targetJid = jid;

    if (ownPhone && phone === ownPhone && state.socket.user?.id) {
      targetJid = jidNormalizedUser(state.socket.user.id);
    } else {
      const check = await state.socket.onWhatsApp(jid);
      targetJid = check && check[0]?.exists ? jidNormalizedUser(check[0].jid) : null;

      if (!targetJid) {
        const err = new Error(`El número ${phone} no está registrado en WhatsApp.`);
        err.code = 'NOT_ON_WHATSAPP';
        throw err;
      }
    }

    try {
      const result = await state.socket.sendMessage(targetJid, { text: String(text) });
      return {
        ok: true,
        message_id: result?.key?.id || null,
        phone,
        jid: targetJid,
      };
    } catch (err) {
      console.error(`[WA] Error enviando mensaje a ${targetJid} (coach ${coachId}):`, err);
      throw err;
    }
  }

  async disconnectSession(coachId) {
    const state = this.sessions.get(coachId);
    if (state) {
      state.manualDisconnect = true;
      state.hasRegisteredCreds = false;
      if (state.socket) {
        try {
          await state.socket.logout();
        } catch (_) {
          try {
            state.socket.end(undefined);
          } catch (__) {
            // ignore
          }
        }
        state.socket = null;
      }
      state.status = 'disconnected';
      state.qrBase64 = null;
      state.phoneNumber = null;
      state.lastError = null;
      state.reconnectAttempts = 0;
    }
    await this._clearPersistedSession(coachId);
    return this.getStatus(coachId);
  }

  async restoreExistingSessions() {
    const run = async () => {
      if (this.isUsingDatabase()) {
        try {
          await ensureAuthTable();
          const coachIds = await listSavedCoachIds();
          console.log(`[WA-DB] PostgreSQL activo. Sesiones encontradas para restaurar: ${coachIds.length}`);
          for (const coachId of coachIds) {
            console.log(`[WA-DB] Restaurando sesión desde PostgreSQL: ${coachId}`);
            this.initSession(coachId).catch((err) => {
              console.error(`[WA-DB] Error restaurando sesión ${coachId}:`, err.message);
            });
          }
          return;
        } catch (err) {
          console.error('[WA-DB] Error consultando PostgreSQL al restaurar sesiones:', err.message);
        }
      }

      if (!fs.existsSync(SESSIONS_DIR)) return;
      const entries = fs.readdirSync(SESSIONS_DIR, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory()) {
          const credsPath = path.join(SESSIONS_DIR, entry.name, 'creds.json');
          if (fs.existsSync(credsPath)) {
            console.log(`[WA] Restaurando sesión desde disco: ${entry.name}`);
            this.initSession(entry.name).catch((err) => {
              console.error(`[WA] Error restaurando sesión ${entry.name}:`, err.message);
            });
          }
        }
      }
    };

    this.restorePromise = run().finally(() => {
      this.restorePromise = null;
    });
    return this.restorePromise;
  }
}

module.exports = { SessionManager, normalizePhone };
