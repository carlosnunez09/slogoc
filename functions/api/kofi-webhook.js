// ═══════════════════════════════════════════════════════════════════════════
// /api/kofi-webhook — receives donation events from Ko-fi.
// ═══════════════════════════════════════════════════════════════════════════
//
// Ko-fi sends donation/subscription events as multipart/form-data with a
// JSON-stringified `data` field. We:
//   1. Verify Ko-fi's secret token (KOFI_VERIFICATION_TOKEN)
//   2. Skip non-Donation events (subscriptions/shop orders)
//   3. Attach the donation to the currently active goal (if any)
//   4. Insert via "INSERT OR IGNORE" to make the call idempotent —
//      Ko-fi retries on failure, so getting the same transaction twice
//      shouldn't double-count.
//
// We always return 200 OK to Ko-fi unless the payload is malformed/invalid,
// even for "skipped" types — otherwise Ko-fi keeps retrying.

/**
 * POST /api/kofi-webhook
 * Receives Ko-fi donation webhooks. Verifies the token, then records the donor.
 * Only processes type "Donation" — subscriptions/shop orders are acknowledged and ignored.
 */
export async function onRequestPost(context) {
  const { request, env } = context;

  let form;
  try {
    form = await request.formData();
  } catch {
    return new Response('Bad Request', { status: 400 });
  }

  const raw = form.get('data');
  if (!raw) return new Response('Bad Request', { status: 400 });

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return new Response('Bad Request', { status: 400 });
  }

  // Verify Ko-fi token
  if (data.verification_token !== env.KOFI_VERIFICATION_TOKEN) {
    return new Response('Unauthorized', { status: 401 });
  }

  // Only record one-time donations
  if (data.type !== 'Donation') {
    console.log('[kofi-webhook] skipping type:', data.type);
    return new Response('OK', { status: 200 });
  }

  const donorName = data.from_name || 'Anonymous';
  const amount = parseFloat(data.amount) || 0;
  const kofiTransactionId = data.kofi_transaction_id || null;
  const message = data.message || null;

  // Attach to active goal if one exists
  const goalRow = await env.DB.prepare(
    'SELECT id FROM DonationGoals WHERE active = 1 LIMIT 1'
  ).first();
  const goalId = goalRow ? goalRow.id : null;

  await env.DB.prepare(
    'INSERT OR IGNORE INTO Donations (donor_name, amount, goal_id, kofi_transaction_id, message) VALUES (?, ?, ?, ?, ?)'
  ).bind(donorName, amount, goalId, kofiTransactionId, message).run();

  return new Response('OK', { status: 200 });
}
