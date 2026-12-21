const assert = require('assert');
const { proto } = require('@whiskeysockets/baileys');
const {
  normalizeDatabaseUrl,
  listSavedCoachIds,
  deleteCoachSession,
  usePostgresAuthState,
} = require('./postgresAuthState');

/**
 * In-memory SQL mock implementing the exact SQL queries used by postgresAuthState.js
 * so unit tests run deterministically offline AND verify batch SQL parameters.
 */
class MockPgDb {
  constructor() {
    /** @type {Map<string, {coach_id: string, category: string, key_id: string, data_value: string}>} */
    this.rows = new Map();
  }

  _pk(c, cat, id) {
    return `${c}::${cat}::${id}`;
  }

  async connect() {
    return {
      query: (sql, params) => this.query(sql, params),
      release: () => {},
    };
  }

  async query(sql, params = []) {
    const s = sql.replace(/\s+/g, ' ').trim();

    if (
      s.startsWith('CREATE TABLE') ||
      s.startsWith('CREATE INDEX') ||
      s === 'BEGIN' ||
      s === 'COMMIT' ||
      s === 'ROLLBACK'
    ) {
      return { rows: [] };
    }

    if (s.includes("WHERE category = 'creds' AND key_id = 'main'") && s.startsWith('SELECT coach_id')) {
      const out = [];
      for (const r of this.rows.values()) {
        if (r.category === 'creds' && r.key_id === 'main') {
          out.push({ coach_id: r.coach_id });
        }
      }
      return { rows: out };
    }

    if (s.includes("WHERE coach_id = $1 AND category = 'creds' AND key_id = 'main'")) {
      const rec = this.rows.get(this._pk(params[0], 'creds', 'main'));
      return { rows: rec ? [{ data_value: rec.data_value }] : [] };
    }

    if (s.startsWith("INSERT INTO whatsapp_auth_sessions") && s.includes("'creds', 'main'")) {
      const [coachId, val] = params;
      this.rows.set(this._pk(coachId, 'creds', 'main'), {
        coach_id: coachId,
        category: 'creds',
        key_id: 'main',
        data_value: val,
      });
      return { rows: [] };
    }

    if (s.startsWith('INSERT INTO whatsapp_auth_sessions') && !s.includes("'creds', 'main'")) {
      for (let i = 0; i < params.length; i += 4) {
        const [coachId, category, keyId, dataValue] = params.slice(i, i + 4);
        this.rows.set(this._pk(coachId, category, keyId), {
          coach_id: coachId,
          category,
          key_id: keyId,
          data_value: dataValue,
        });
      }
      return { rows: [] };
    }

    if (s.includes('key_id = ANY($3::text[])')) {
      const [coachId, category, ids] = params;
      const setIds = new Set(ids);
      const out = [];
      for (const r of this.rows.values()) {
        if (r.coach_id === coachId && r.category === category && setIds.has(r.key_id)) {
          out.push({ key_id: r.key_id, data_value: r.data_value });
        }
      }
      return { rows: out };
    }

    if (s.startsWith('SELECT key_id, data_value FROM whatsapp_auth_sessions WHERE coach_id = $1 AND category = $2')) {
      const [coachId, category] = params;
      const out = [];
      for (const r of this.rows.values()) {
        if (r.coach_id === coachId && r.category === category) {
          out.push({ key_id: r.key_id, data_value: r.data_value });
        }
      }
      return { rows: out };
    }

    if (s.startsWith('SELECT key_id FROM whatsapp_auth_sessions WHERE coach_id = $1 AND category = $2')) {
      const [coachId, category] = params;
      const out = [];
      for (const r of this.rows.values()) {
        if (r.coach_id === coachId && r.category === category) {
          out.push({ key_id: r.key_id });
        }
      }
      return { rows: out };
    }

    if (s.startsWith('DELETE FROM whatsapp_auth_sessions WHERE coach_id = $1 AND category = $2 AND key_id = $3')) {
      const [coachId, category, keyId] = params;
      this.rows.delete(this._pk(coachId, category, keyId));
      return { rows: [] };
    }

    if (s.startsWith("DELETE FROM whatsapp_auth_sessions WHERE coach_id = $1 AND category <> 'creds'")) {
      const [coachId] = params;
      for (const [k, r] of this.rows.entries()) {
        if (r.coach_id === coachId && r.category !== 'creds') {
          this.rows.delete(k);
        }
      }
      return { rows: [] };
    }

    if (s.startsWith('DELETE FROM whatsapp_auth_sessions WHERE coach_id = $1')) {
      const [coachId] = params;
      for (const [k, r] of this.rows.entries()) {
        if (r.coach_id === coachId) {
          this.rows.delete(k);
        }
      }
      return { rows: [] };
    }

    throw new Error(`Unhandled SQL in test mock: ${s}`);
  }
}

async function runTests() {
  // 1. normalizeDatabaseUrl: SQLAlchemy +psycopg & Supabase sslmode
  const norm1 = normalizeDatabaseUrl(
    'postgresql+psycopg://postgres.abc:secret@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=require'
  );
  assert.strictEqual(
    norm1.connectionString,
    'postgresql://postgres.abc:secret@aws-0-sa-east-1.pooler.supabase.com:6543/postgres'
  );
  assert.deepStrictEqual(norm1.ssl, { rejectUnauthorized: false });

  const normLocal = normalizeDatabaseUrl('postgresql+psycopg2://postgres:pass@localhost:5432/fitness_db');
  assert.strictEqual(normLocal.connectionString, 'postgresql://postgres:pass@localhost:5432/fitness_db');
  assert.strictEqual(normLocal.ssl, false);

  // 2. Creds initialization, Buffer preservation across cold restart
  const db = new MockPgDb();
  const coachA = '6be7689f-3562-44be-b375-5133d7238671';
  const coachB = '11111111-2222-3333-4444-555555555555';

  // Before saveCreds, listSavedCoachIds is empty (no ghost unlinked sessions)
  assert.deepStrictEqual(await listSavedCoachIds(db), []);

  const auth1 = await usePostgresAuthState(coachA, db);
  assert.ok(Buffer.isBuffer(auth1.state.creds.noiseKey.private) || auth1.state.creds.noiseKey.private instanceof Uint8Array);
  const origPubBytes = Buffer.from(auth1.state.creds.signedIdentityKey.public);
  auth1.state.creds.me = { id: '5492644517903:12@s.whatsapp.net', name: 'Profe' };
  await auth1.saveCreds();

  assert.deepStrictEqual(await listSavedCoachIds(db), [coachA]);

  // Simulate container sleep/destroy and cold wake-up!
  const authReloaded = await usePostgresAuthState(coachA, db);
  assert.strictEqual(authReloaded.state.creds.me.id, '5492644517903:12@s.whatsapp.net');
  assert.deepStrictEqual(
    Buffer.from(authReloaded.state.creds.signedIdentityKey.public),
    origPubBytes,
    'Cryptographic Buffer keys must survive PostgreSQL JSON roundtrip intact'
  );

  // 3. Signal keys set/get/delete/list/clear + prefix isolation ('sender-key' vs 'sender-key-memory')
  const sampleBuf = Buffer.from([1, 2, 3, 254, 255]);
  await authReloaded.state.keys.set({
    'pre-key': {
      '1': { private: sampleBuf, public: sampleBuf },
      '2': { private: sampleBuf, public: sampleBuf },
    },
    'sender-key': { 'group1::user1': { chain: sampleBuf } },
    'sender-key-memory': { 'group1::user1': { seen: true } },
    'app-state-sync-key': {
      'key/with/slashes': {
        keyData: Buffer.from([9, 8, 7, 6]),
        timestamp: 1700000000,
      },
    },
  });

  // Isolation from coachB
  const authB = await usePostgresAuthState(coachB, db);
  assert.deepStrictEqual(await authB.state.keys.get('pre-key', ['1', '2']), {});

  // Read back pre-keys with Buffers intact
  const preKeys = await authReloaded.state.keys.get('pre-key', ['1', '2', '999']);
  assert.ok(preKeys['1'] && preKeys['2'] && !preKeys['999']);
  assert.deepStrictEqual(Buffer.from(preKeys['1'].private), sampleBuf);

  // No prefix collision between sender-key and sender-key-memory
  const skIds = [];
  for await (const id of authReloaded.state.keys.listIds('sender-key')) {
    skIds.push(id);
  }
  assert.deepStrictEqual(skIds, ['group1::user1']);

  // app-state-sync-key returns proper protobuf AppStateSyncKeyData instance that encodes cleanly
  const appSync = await authReloaded.state.keys.get('app-state-sync-key', ['key/with/slashes']);
  assert.ok(appSync['key/with/slashes']);
  assert.deepStrictEqual(Buffer.from(appSync['key/with/slashes'].keyData), Buffer.from([9, 8, 7, 6]));
  const encoded = proto.Message.AppStateSyncKeyData.encode(appSync['key/with/slashes']).finish();
  assert.ok(encoded && encoded.length > 0);

  // Delete pre-key '1' via null in set()
  await authReloaded.state.keys.set({ 'pre-key': { '1': null } });
  const afterDel = await authReloaded.state.keys.get('pre-key', ['1', '2']);
  assert.strictEqual(afterDel['1'], undefined);
  assert.ok(afterDel['2']);

  // clear() wipes keys but keeps creds
  await authReloaded.state.keys.clear();
  assert.deepStrictEqual(await authReloaded.state.keys.get('pre-key', ['2']), {});
  assert.deepStrictEqual(await listSavedCoachIds(db), [coachA]);

  // deleteCoachSession wipes everything including creds
  await deleteCoachSession(coachA, db);
  assert.deepStrictEqual(await listSavedCoachIds(db), []);

  console.log('ALL POSTGRES AUTH STATE TESTS PASSED (6/6)!');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
