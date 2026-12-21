// Supabase en memoria para tests: implementa el subconjunto del query builder que usa el backend.
function createFakeSupabase(seed = {}) {
  const db = {};
  Object.entries(seed).forEach(([t, rows]) => { db[t] = rows.map((r) => ({ ...r })); });
  const table = (name) => (db[name] = db[name] || []);
  const rpcHandlers = {};
  const knownColumns = {};

  function builder(name) {
    const state = { op: 'select', filters: [], payload: null, single: null, order: null, limit: null, returning: false };
    const api = {
      select(cols) { if (state.op === 'select') state.cols = cols; else state.returning = true; return api; },
      insert(payload) { state.op = 'insert'; state.payload = payload; return api; },
      update(payload) { state.op = 'update'; state.payload = payload; return api; },
      delete() { state.op = 'delete'; return api; },
      eq(col, val) { state.filters.push((r) => r[col] === val || String(r[col]) === String(val)); return api; },
      gte(col, val) { state.filters.push((r) => r[col] >= val); return api; },
      // Como en Postgres: NULL no es distinto ni igual a nada.
      neq(col, val) { state.filters.push((r) => r[col] != null && r[col] !== val); return api; },
      is(col, val) { state.filters.push((r) => (val === null ? r[col] == null : r[col] === val)); return api; },
      order(col, opts = {}) { state.order = { col, asc: opts.ascending !== false }; return api; },
      limit(n) { state.limit = n; return api; },
      range(from, to) { state.range = [from, to]; return api; },
      single() { state.single = 'single'; return api; },
      maybeSingle() { state.single = 'maybe'; return api; },
      then(resolve, reject) { return Promise.resolve().then(run).then(resolve, reject); },
    };

    function run() {
      const rows = table(name);
      if ((state.op === 'insert' || state.op === 'update') && knownColumns[name]) {
        const items = Array.isArray(state.payload) ? state.payload : [state.payload];
        for (const it of items) for (const k of Object.keys(it)) {
          if (!knownColumns[name].has(k)) return { data: null, error: { code: 'PGRST204', message: `Could not find the '${k}' column of '${name}' in the schema cache` } };
        }
      }
      const match = (r) => state.filters.every((f) => f(r));
      let out;
      if (state.op === 'insert') {
        const items = (Array.isArray(state.payload) ? state.payload : [state.payload]).map((p) => ({
          id: p.id || require('crypto').randomUUID(), created_at: new Date().toISOString(), ...p,
        }));
        for (const it of items) {
          if (name === 'myia_page_config' && rows.some((r) => r.slug === it.slug)) {
            return { data: null, error: { code: '23505', message: 'duplicate slug' } };
          }
        }
        if (name === 'owner_notices' && items.some((it) => rows.some((r) => r.key === it.key))) {
          return { data: null, error: { code: '23505', message: 'duplicate key' } };
        }
        rows.push(...items);
        out = items;
      } else if (state.op === 'update') {
        out = rows.filter(match);
        out.forEach((r) => Object.assign(r, state.payload));
      } else if (state.op === 'delete') {
        out = rows.filter(match);
        db[name] = rows.filter((r) => !match(r));
      } else {
        out = rows.filter(match);
        if (state.order) {
          const { col, asc } = state.order;
          out = [...out].sort((a, b) => (a[col] > b[col] ? 1 : -1) * (asc ? 1 : -1));
        }
        if (state.range) out = out.slice(state.range[0], state.range[1] + 1);
        if (state.limit) out = out.slice(0, state.limit);
        if (state.cols && state.cols.trim() !== '*') {
          const keys = state.cols.split(',').map((c) => c.trim());
          out = out.map((r) => Object.fromEntries(keys.filter((k) => k in r).map((k) => [k, r[k]])));
        }
      }
      out = out.map((r) => ({ ...r }));
      if (state.single === 'single') {
        return out.length === 1 ? { data: out[0], error: null } : { data: null, error: { code: 'PGRST116', message: 'not single' } };
      }
      if (state.single === 'maybe') return { data: out[0] || null, error: null };
      return { data: out, error: null };
    }
    return api;
  }

  return {
    db,
    from: (name) => builder(name),
    rpc: async (fn, args) => (rpcHandlers[fn]
      ? rpcHandlers[fn](args, db)
      : { data: null, error: { code: 'PGRST202', message: `Could not find the function ${fn}` } }),
    onRpc(fn, handler) { rpcHandlers[fn] = handler; },
    setColumns(t, cols) { knownColumns[t] = new Set(cols); },
  };
}

module.exports = { createFakeSupabase };
