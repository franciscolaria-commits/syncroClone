const { Pool } = require('pg');
const { initAuthCreds, BufferJSON, proto } = require('@whiskeysockets/baileys');

/**
 * Normaliza DATABASE_URL para el driver `pg` de Node.js:
 * - Convierte `postgresql+psycopg://` o `postgresql+psycopg2://` a `postgresql://`
 *   (para poder reutilizar la misma URL del backend FastAPI/SQLAlchemy).
 * - Determina si requiere SSL (cualquier host que no sea localhost / 127.0.0.1)
 *   y remueve `sslmode` del query string para evitar que `pg-connection-string`
 *   sobreescriba `ssl: { rejectUnauthorized: false }` con verificación estricta de CA
 *   (que falla con SELF_SIGNED_CERT_IN_CHAIN en Supabase / Render).
 */
function normalizeDatabaseUrl(rawUrl) {
  if (!rawUrl || !String(rawUrl).trim()) return null;

  let cleaned = String(rawUrl)
    .trim()
    .replace(/^postgresql\+psycopg2?:\/\//i, 'postgresql://')
    .replace(/^postgres\+psycopg2?:\/\//i, 'postgresql://');

  let isLocal = false;
  try {
    const parsed = new URL(cleaned);
    const host = (parsed.hostname || '').toLowerCase();
    isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    if (!isLocal && parsed.searchParams.has('sslmode')) {
      const mode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
      if (mode === 'disable') {
        isLocal = true;
      } else {
        parsed.searchParams.delete('sslmode');
        cleaned = parsed.toString();
      }
    }
  } catch (_) {
    // Si falla el parseo con URL, mantener string limpio
  }

  return {
    connectionString: cleaned,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  };
}

let sharedPool = null;
let schemaEnsured = false;

function getPool() {
  if (sharedPool) return sharedPool;
  const cfg = normalizeDatabaseUrl(process.env.DATABASE_URL);
  if (!cfg) return null;

  sharedPool = new Pool({
    connectionString: cfg.connectionString,
    ssl: cfg.ssl,
    max: parseInt(process.env.PG_POOL_MAX || '3', 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
  });

  sharedPool.on('error', (err) => {
    console.error('[WA-DB] Error en conexión inactiva del pool PostgreSQL:', err.message);
  });

  return sharedPool;
}

async function ensureAuthTable(db = getPool()) {
  if (!db) return false;
  if (schemaEnsured && db === sharedPool) return true;

  await db.query(`
    CREATE TABLE IF NOT EXISTS whatsapp_auth_sessions (
      coach_id TEXT NOT NULL,
      category TEXT NOT NULL,
      key_id TEXT NOT NULL,
      data_value TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (coach_id, category, key_id)
    )
  `);
  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_wa_auth_coach_category
    ON whatsapp_auth_sessions (coach_id, category)
  `);

  if (db === sharedPool) {
    schemaEnsured = true;
  }
  return true;
}

async function listSavedCoachIds(db = getPool()) {
  if (!db) return [];
  await ensureAuthTable(db);
  const res = await db.query(
    `SELECT coach_id FROM whatsapp_auth_sessions WHERE category = 'creds' AND key_id = 'main'`
  );
  return res.rows.map((r) => r.coach_id);
}

async function deleteCoachSession(coachId, db = getPool()) {
  if (!db) return;
  await ensureAuthTable(db);
  await db.query(`DELETE FROM whatsapp_auth_sessions WHERE coach_id = $1`, [String(coachId)]);
}

function serializeValue(val) {
  return JSON.stringify(val, BufferJSON.replacer);
}

function deserializeValue(raw, type) {
  if (raw === null || raw === undefined) return null;
  let parsed = JSON.parse(raw, BufferJSON.reviver);
  if (type === 'app-state-sync-key' && parsed) {
    parsed = proto.Message.AppStateSyncKeyData.fromObject(parsed);
  }
  return parsed;
}

/**
 * Adaptador de autenticación de Baileys respaldado por PostgreSQL.
 * Implementa la interfaz completa de `SignalKeyStore` de Baileys (`get`, `set`, `clear`, `list`, `listIds`).
 */
async function usePostgresAuthState(coachId, db = getPool()) {
  if (!db) {
    throw new Error('PostgreSQL pool no configurado (falta DATABASE_URL).');
  }

  const cid = String(coachId);
  await ensureAuthTable(db);

  // Cargar o inicializar creds
  const credsRes = await db.query(
    `SELECT data_value FROM whatsapp_auth_sessions WHERE coach_id = $1 AND category = 'creds' AND key_id = 'main'`,
    [cid]
  );

  const creds =
    credsRes.rows.length > 0
      ? deserializeValue(credsRes.rows[0].data_value, 'creds')
      : initAuthCreds();

  const saveCreds = async () => {
    const serialized = serializeValue(creds);
    await db.query(
      `INSERT INTO whatsapp_auth_sessions (coach_id, category, key_id, data_value, updated_at)
       VALUES ($1, 'creds', 'main', $2, NOW())
       ON CONFLICT (coach_id, category, key_id)
       DO UPDATE SET data_value = EXCLUDED.data_value, updated_at = NOW()`,
      [cid, serialized]
    );
  };

  // Persistir creds iniciales si recién se crearon? No: solo persistimos cuando Baileys emite
  // `creds.update` (tras vincular QR) para no dejar sesiones fantasma sin escanear en la BDD.

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {};
          if (!Array.isArray(ids) || ids.length === 0) return data;

          const strIds = ids.map(String);
          const res = await db.query(
            `SELECT key_id, data_value
             FROM whatsapp_auth_sessions
             WHERE coach_id = $1 AND category = $2 AND key_id = ANY($3::text[])`,
            [cid, String(type), strIds]
          );

          for (const row of res.rows) {
            const val = deserializeValue(row.data_value, type);
            if (val !== null && val !== undefined) {
              data[row.key_id] = val;
            }
          }
          return data;
        },

        set: async (data) => {
          const upserts = [];
          const deletions = [];

          for (const category of Object.keys(data || {})) {
            const entries = data[category] || {};
            for (const id of Object.keys(entries)) {
              const value = entries[id];
              if (value !== null && value !== undefined && value !== false) {
                upserts.push({
                  category: String(category),
                  keyId: String(id),
                  serialized: serializeValue(value),
                });
              } else {
                deletions.push({
                  category: String(category),
                  keyId: String(id),
                });
              }
            }
          }

          if (upserts.length === 0 && deletions.length === 0) return;

          const client = typeof db.connect === 'function' ? await db.connect() : null;
          const runner = client || db;

          try {
            if (client) await runner.query('BEGIN');

            if (upserts.length > 0) {
              // Batch multi-row upsert
              const values = [];
              const placeholders = upserts.map((item, idx) => {
                const base = idx * 4;
                values.push(cid, item.category, item.keyId, item.serialized);
                return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, NOW())`;
              });

              await runner.query(
                `INSERT INTO whatsapp_auth_sessions (coach_id, category, key_id, data_value, updated_at)
                 VALUES ${placeholders.join(', ')}
                 ON CONFLICT (coach_id, category, key_id)
                 DO UPDATE SET data_value = EXCLUDED.data_value, updated_at = NOW()`,
                values
              );
            }

            for (const del of deletions) {
              await runner.query(
                `DELETE FROM whatsapp_auth_sessions WHERE coach_id = $1 AND category = $2 AND key_id = $3`,
                [cid, del.category, del.keyId]
              );
            }

            if (client) await runner.query('COMMIT');
          } catch (err) {
            if (client) {
              try {
                await runner.query('ROLLBACK');
              } catch (_) {
                // ignore rollback failure
              }
            }
            throw err;
          } finally {
            if (client) client.release();
          }
        },

        clear: async () => {
          await db.query(
            `DELETE FROM whatsapp_auth_sessions WHERE coach_id = $1 AND category <> 'creds'`,
            [cid]
          );
        },

        list: async function* (type) {
          const res = await db.query(
            `SELECT key_id, data_value FROM whatsapp_auth_sessions WHERE coach_id = $1 AND category = $2`,
            [cid, String(type)]
          );
          for (const row of res.rows) {
            const val = deserializeValue(row.data_value, type);
            if (val !== null && val !== undefined) {
              yield [row.key_id, val];
            }
          }
        },

        listIds: async function* (type) {
          const res = await db.query(
            `SELECT key_id FROM whatsapp_auth_sessions WHERE coach_id = $1 AND category = $2`,
            [cid, String(type)]
          );
          for (const row of res.rows) {
            yield row.key_id;
          }
        },
      },
    },
    saveCreds,
  };
}

module.exports = {
  normalizeDatabaseUrl,
  getPool,
  ensureAuthTable,
  listSavedCoachIds,
  deleteCoachSession,
  usePostgresAuthState,
};
