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

  // Remove leading 00 international prefix
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  // Argentina: local 10 digits (area + number) -> 549 + digits
  if (digits.length === 10 && !digits.startsWith('54')) {
    digits = `549${digits}`;
  } else if (digits.startsWith('54') && !digits.startsWith('549') && digits.length === 12) {
    // 54 + 10 digits -> 549 + 10 digits (mobile)
    digits = `549${digits.slice(2)}`;
  }

  return digits;
}

class SessionManager {
  constructor() {
    /** @type {Map<string, object>} */
    this.sessions = new Map();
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
      };
    }
    return {
      status: state.status,
      qr_base64: state.status === 'qr_ready' ? state.qrBase64 : null,
      phone_number: state.phoneNumber,
      last_error: state.lastError,
    };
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

    const sessionDir = this._getSessionDir(coachId);
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true });
    }

    const { state: authState, saveCreds } = await useMultiFileAuthState(sessionDir);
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

    socket.ev.on('creds.update', saveCreds);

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
        const rawId = socket.user?.id || '';
        state.phoneNumber = rawId.split(':')[0].split('@')[0] || null;
        console.log(`[WA] Sesión conectada para entrenador ${coachId} (${state.phoneNumber || 'desconocido'})`);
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
          state.lastError = isLoggedOut ? 'Sesión cerrada desde el teléfono.' : null;
          this._clearSessionFiles(coachId);
          return;
        }

        // Auto-reconnect with bounded backoff
        if (state.reconnectAttempts < 5) {
          state.reconnectAttempts += 1;
          state.status = 'connecting';
          const delayMs = Math.min(3000 * state.reconnectAttempts, 15000);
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
          state.lastError = 'No se pudo reconectar tras varios intentos. Volvé a escanear el QR.';
        }
      }
    });

    return this.getStatus(coachId);
  }

  async sendMessage(coachId, rawPhone, text) {
    const state = this.sessions.get(coachId);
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

    // Si es el propio número y Baileys conoce el JID/LID de la sesión, normalizarlo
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
    this._clearSessionFiles(coachId);
    return this.getStatus(coachId);
  }

  _clearSessionFiles(coachId) {
    const dir = this._getSessionDir(coachId);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  async restoreExistingSessions() {
    if (!fs.existsSync(SESSIONS_DIR)) return;
    const entries = fs.readdirSync(SESSIONS_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const credsPath = path.join(SESSIONS_DIR, entry.name, 'creds.json');
        if (fs.existsSync(credsPath)) {
          console.log(`[WA] Restaurando sesión existente: ${entry.name}`);
          this.initSession(entry.name).catch((err) => {
            console.error(`[WA] Error restaurando sesión ${entry.name}:`, err.message);
          });
        }
      }
    }
  }
}

module.exports = { SessionManager, normalizePhone };
