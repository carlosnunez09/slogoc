// ═══════════════════════════════════════════════════════════════════════════
// /api/donations — fundraising goals + donor records.
// ═══════════════════════════════════════════════════════════════════════════
//
// GET (public)       — active goal + last 50 donors (for HomeTab + DonorsTab widgets)
// GET ?admin=1       — full goal/donor lists for the admin Donations tab
// POST               — create a new goal
// POST ?simulate=1   — insert a test donation (admin tool for testing)
// PATCH ?id=N        — update a goal (activating one auto-deactivates others)
// DELETE ?id=N       — remove goal or donor (?type=goal|donor)
//
// Note: this file uses a single `onRequest` dispatcher rather than the
// per-method onRequestGet/Post handlers (atypical for this codebase but
// it works fine). The dispatcher first checks auth on writes, then
// branches on method.

import { checkAdminPasscode } from './auth.js';

// Tiny helper for JSON responses. Shared shape with discord-ping.js.
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

export async function onRequest(context) {
  const { request, env } = context;
  const method = request.method.toUpperCase();
  const url = new URL(request.url);

  if (method === 'GET') {
    const adminView = url.searchParams.get('admin') === '1';
    if (adminView) {
      const auth = await checkAdminPasscode(request, env);
      if (!auth.authorized) return auth.response;
      return handleAdminGet(env);
    }
    return handlePublicGet(env);
  }

  // All write operations require admin
  const auth = await checkAdminPasscode(request, env);
  if (!auth.authorized) return auth.response;

  if (method === 'POST') return handlePost(request, env, url);
  if (method === 'PATCH') return handlePatch(request, env, url);
  if (method === 'DELETE') return handleDelete(env, url);

  return new Response('Method Not Allowed', { status: 405 });
}

// ─── Public GET ──────────────────────────────────────────────────────────────
// Returns active goal (with raised total) + last 50 donors (name/amount/date only)
async function handlePublicGet(env) {
  const goal = await env.DB.prepare(
    'SELECT * FROM DonationGoals WHERE active = 1 LIMIT 1'
  ).first();

  let raised = 0;
  if (goal) {
    const r = await env.DB.prepare(
      'SELECT COALESCE(SUM(amount), 0) AS total FROM Donations WHERE goal_id = ?'
    ).bind(goal.id).first();
    raised = r.total;
  }

  const { results: donors } = await env.DB.prepare(
    'SELECT donor_name, amount, created_at FROM Donations ORDER BY created_at DESC LIMIT 50'
  ).all();

  return json({ goal: goal ? { ...goal, raised } : null, donors });
}

// ─── Admin GET ───────────────────────────────────────────────────────────────
// Returns all goals + all donors (with goal_id, transaction id)
async function handleAdminGet(env) {
  const { results: goals } = await env.DB.prepare(
    'SELECT * FROM DonationGoals ORDER BY created_at DESC'
  ).all();

  // Attach raised total to each goal
  /// SUGGESTION: this loop runs one DB query per goal. With many archived
  /// goals it adds up. Replace with a single GROUP BY query:
  ///   SELECT goal_id, SUM(amount) AS total FROM Donations GROUP BY goal_id
  /// then merge the results into the goals array in-memory.
  for (const g of goals) {
    const r = await env.DB.prepare(
      'SELECT COALESCE(SUM(amount), 0) AS total FROM Donations WHERE goal_id = ?'
    ).bind(g.id).first();
    g.raised = r.total;
  }

  const { results: donors } = await env.DB.prepare(
    'SELECT * FROM Donations ORDER BY created_at DESC'
  ).all();

  return json({ goals, donors });
}

// ─── POST ─────────────────────────────────────────────────────────────────────
// ?simulate=1  → insert a test donor directly (dev only guard is on the frontend)
// otherwise    → create a new DonationGoal
async function handlePost(request, env, url) {
  const body = await request.json().catch(() => ({}));

  if (url.searchParams.get('simulate') === '1') {
    // Simulate donation for local dev testing
    const donorName = body.donor_name || 'Test Donor';
    const amount = parseFloat(body.amount) || 5;

    const goalRow = await env.DB.prepare(
      'SELECT id FROM DonationGoals WHERE active = 1 LIMIT 1'
    ).first();
    const goalId = goalRow ? goalRow.id : null;

    await env.DB.prepare(
      'INSERT INTO Donations (donor_name, amount, goal_id, kofi_transaction_id) VALUES (?, ?, ?, ?)'
    ).bind(donorName, amount, goalId, `sim-${Date.now()}`).run();

    return json({ ok: true });
  }

  // Create goal
  const { title, description, target_amount } = body;
  if (!title || !target_amount) {
    return json({ error: 'title and target_amount are required' }, 400);
  }

  const result = await env.DB.prepare(
    'INSERT INTO DonationGoals (title, description, target_amount) VALUES (?, ?, ?)'
  ).bind(title, description || null, parseFloat(target_amount)).run();

  return json({ ok: true, id: result.meta.last_row_id }, 201);
}

// ─── PATCH ────────────────────────────────────────────────────────────────────
// ?id=N  — update a goal (title/description/target_amount/active)
// activating a goal auto-deactivates all others
//
// The "deactivate all then activate one" pattern guarantees there's always
// at most one active goal. Public GET assumes this — it uses LIMIT 1 to
// pick the active goal. Two active goals would be a bug.
async function handlePatch(request, env, url) {
  const id = url.searchParams.get('id');
  if (!id) return json({ error: 'id required' }, 400);

  const body = await request.json().catch(() => ({}));

  if (body.active === 1) {
    // Deactivate all first, then activate the chosen one
    await env.DB.prepare('UPDATE DonationGoals SET active = 0').run();
  }

  const fields = [];
  const values = [];
  if (body.title !== undefined)         { fields.push('title = ?');         values.push(body.title); }
  if (body.description !== undefined)   { fields.push('description = ?');   values.push(body.description); }
  if (body.target_amount !== undefined) { fields.push('target_amount = ?'); values.push(parseFloat(body.target_amount)); }
  if (body.active !== undefined)        { fields.push('active = ?');        values.push(body.active ? 1 : 0); }

  if (fields.length === 0) return json({ error: 'nothing to update' }, 400);

  values.push(parseInt(id));
  await env.DB.prepare(
    `UPDATE DonationGoals SET ${fields.join(', ')} WHERE id = ?`
  ).bind(...values).run();

  return json({ ok: true });
}

// ─── DELETE ───────────────────────────────────────────────────────────────────
// ?id=N&type=goal  — delete a goal (donors are kept, goal_id set to NULL by FK)
// ?id=N&type=donor — delete a single donor record
async function handleDelete(env, url) {
  const id = url.searchParams.get('id');
  const type = url.searchParams.get('type') || 'goal';
  if (!id) return json({ error: 'id required' }, 400);

  if (type === 'donor') {
    await env.DB.prepare('DELETE FROM Donations WHERE id = ?').bind(parseInt(id)).run();
  } else {
    await env.DB.prepare('DELETE FROM DonationGoals WHERE id = ?').bind(parseInt(id)).run();
  }

  return json({ ok: true });
}
