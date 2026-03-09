var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// .wrangler/tmp/bundle-hLUYuS/checked-fetch.js
var urls = /* @__PURE__ */ new Set();
function checkURL(request, init) {
  const url = request instanceof URL ? request : new URL(
    (typeof request === "string" ? new Request(request, init) : request).url
  );
  if (url.port && url.port !== "443" && url.protocol === "https:") {
    if (!urls.has(url.toString())) {
      urls.add(url.toString());
      console.warn(
        `WARNING: known issue with \`fetch()\` requests to custom HTTPS ports in published Workers:
 - ${url.toString()} - the custom port will be ignored when the Worker is published using the \`wrangler deploy\` command.
`
      );
    }
  }
}
__name(checkURL, "checkURL");
globalThis.fetch = new Proxy(globalThis.fetch, {
  apply(target, thisArg, argArray) {
    const [request, init] = argArray;
    checkURL(request, init);
    return Reflect.apply(target, thisArg, argArray);
  }
});

// .wrangler/tmp/pages-IJcnbr/functionsWorker-0.20932745568248778.mjs
var __defProp2 = Object.defineProperty;
var __name2 = /* @__PURE__ */ __name((target, value) => __defProp2(target, "name", { value, configurable: true }), "__name");
var urls2 = /* @__PURE__ */ new Set();
function checkURL2(request, init) {
  const url = request instanceof URL ? request : new URL(
    (typeof request === "string" ? new Request(request, init) : request).url
  );
  if (url.port && url.port !== "443" && url.protocol === "https:") {
    if (!urls2.has(url.toString())) {
      urls2.add(url.toString());
      console.warn(
        `WARNING: known issue with \`fetch()\` requests to custom HTTPS ports in published Workers:
 - ${url.toString()} - the custom port will be ignored when the Worker is published using the \`wrangler deploy\` command.
`
      );
    }
  }
}
__name(checkURL2, "checkURL");
__name2(checkURL2, "checkURL");
globalThis.fetch = new Proxy(globalThis.fetch, {
  apply(target, thisArg, argArray) {
    const [request, init] = argArray;
    checkURL2(request, init);
    return Reflect.apply(target, thisArg, argArray);
  }
});
async function onRequestGet(context) {
  const { env, params } = context;
  const { filename } = params;
  if (!filename) {
    return new Response("Missing filename", { status: 400 });
  }
  if (filename.includes("..") || filename.startsWith("/")) {
    return new Response("Invalid path", { status: 400 });
  }
  try {
    const object = await env.MEDIA_BUCKET.get(filename);
    if (object === null) {
      return new Response("Image Not Found", { status: 404 });
    }
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    return new Response(object.body, { headers });
  } catch (e) {
    return new Response(e.message, { status: 500 });
  }
}
__name(onRequestGet, "onRequestGet");
__name2(onRequestGet, "onRequestGet");
async function onRequestGet2(context) {
  const { env, params } = context;
  const pathArray = params.path;
  if (!pathArray || pathArray.length === 0) {
    return new Response("Missing filename", { status: 400 });
  }
  const decodedKey = pathArray.map((seg) => decodeURIComponent(seg)).join("/");
  const rawKey = pathArray.join("/");
  if (decodedKey.includes("..") || decodedKey.startsWith("/")) {
    return new Response("Invalid path", { status: 400 });
  }
  try {
    let object = await env.MEDIA_BUCKET.get(decodedKey);
    if (object === null && rawKey !== decodedKey) {
      object = await env.MEDIA_BUCKET.get(rawKey);
    }
    if (object === null) {
      return new Response("Image Not Found: " + decodedKey, { status: 404 });
    }
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    return new Response(object.body, { headers });
  } catch (e) {
    return new Response(e.message, { status: 500 });
  }
}
__name(onRequestGet2, "onRequestGet2");
__name2(onRequestGet2, "onRequestGet");
async function checkRateLimit(request, env) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown-ip";
  const kvKey = `ratelimit:${ip}`;
  let attempts = await env.RATE_LIMITS.get(kvKey);
  attempts = attempts ? parseInt(attempts, 10) : 0;
  if (attempts >= 5) {
    return { isBlocked: true, ip, kvKey, attempts };
  }
  return { isBlocked: false, ip, kvKey, attempts };
}
__name(checkRateLimit, "checkRateLimit");
__name2(checkRateLimit, "checkRateLimit");
async function recordFailedAttempt(env, kvKey, currentAttempts) {
  await env.RATE_LIMITS.put(kvKey, (currentAttempts + 1).toString(), { expirationTtl: 900 });
}
__name(recordFailedAttempt, "recordFailedAttempt");
__name2(recordFailedAttempt, "recordFailedAttempt");
async function clearFailedAttempts(env, kvKey) {
  await env.RATE_LIMITS.delete(kvKey);
}
__name(clearFailedAttempts, "clearFailedAttempts");
__name2(clearFailedAttempts, "clearFailedAttempts");
async function checkAdminPasscode(request, env) {
  const rateLimit = await checkRateLimit(request, env);
  if (rateLimit.isBlocked) {
    return {
      authorized: false,
      response: new Response(JSON.stringify({ error: "Too many failed attempts. Try again in 15 minutes." }), {
        status: 429,
        headers: { "Content-Type": "application/json" }
      })
    };
  }
  const passcode = request.headers.get("x-admin-passcode");
  if (!passcode || passcode !== env.ADMIN_PASSCODE) {
    await recordFailedAttempt(env, rateLimit.kvKey, rateLimit.attempts);
    return {
      authorized: false,
      response: new Response(JSON.stringify({ error: "Unauthorized: Invalid Admin Passcode" }), {
        status: 401,
        headers: { "Content-Type": "application/json" }
      })
    };
  }
  await clearFailedAttempts(env, rateLimit.kvKey);
  return { authorized: true };
}
__name(checkAdminPasscode, "checkAdminPasscode");
__name2(checkAdminPasscode, "checkAdminPasscode");
async function onRequestGet3(context) {
  const { env } = context;
  try {
    const { results } = await env.DB.prepare("SELECT * FROM Artworks ORDER BY id DESC").all();
    const artworks = results.map((art) => {
      let r2Key = art.filename;
      if (r2Key.startsWith("/assets/watermarked/")) {
        r2Key = r2Key.replace("/assets/watermarked/", "");
      }
      const encodedKey = r2Key.split("/").map((seg) => encodeURIComponent(seg)).join("/");
      return {
        ...art,
        tags: art.tags ? JSON.parse(art.tags) : [],
        url: `/api/image/${encodedKey}`
      };
    });
    return new Response(JSON.stringify(artworks), {
      headers: { "Content-Type": "application/json" },
      status: 200
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500
    });
  }
}
__name(onRequestGet3, "onRequestGet3");
__name2(onRequestGet3, "onRequestGet");
async function onRequestDelete({ request, env }) {
  try {
    const rateLimit = await checkRateLimit(request, env);
    if (rateLimit.isBlocked) {
      return new Response(JSON.stringify({ error: "Too many failed attempts. Try again in 15 minutes." }), { status: 429 });
    }
    const passcode = request.headers.get("x-admin-passcode");
    if (!passcode || passcode !== env.ADMIN_PASSCODE) {
      await recordFailedAttempt(env, rateLimit.kvKey, rateLimit.attempts);
      return new Response(JSON.stringify({ error: "Unauthorized: Invalid Admin Passcode" }), { status: 401 });
    }
    await clearFailedAttempts(env, rateLimit.kvKey);
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return new Response(JSON.stringify({ error: "ID is required" }), { status: 400 });
    }
    const artwork = await env.DB.prepare("SELECT * FROM Artworks WHERE id = ?").bind(id).first();
    if (!artwork) {
      return new Response(JSON.stringify({ error: "Artwork not found" }), { status: 404 });
    }
    let r2Key = artwork.filename;
    if (r2Key.startsWith("/assets/watermarked/")) {
      r2Key = r2Key.replace("/assets/watermarked/", "");
    }
    await env.MEDIA_BUCKET.delete(r2Key);
    await env.DB.prepare("DELETE FROM Artworks WHERE id = ?").bind(id).run();
    return new Response(JSON.stringify({ success: true }), {
      headers: { "Content-Type": "application/json" },
      status: 200
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}
__name(onRequestDelete, "onRequestDelete");
__name2(onRequestDelete, "onRequestDelete");
async function onRequestPatch({ request, env }) {
  try {
    const rateLimit = await checkRateLimit(request, env);
    if (rateLimit.isBlocked) {
      return new Response(JSON.stringify({ error: "Too many failed attempts. Try again in 15 minutes." }), { status: 429 });
    }
    const passcode = request.headers.get("x-admin-passcode");
    if (!passcode || passcode !== env.ADMIN_PASSCODE) {
      await recordFailedAttempt(env, rateLimit.kvKey, rateLimit.attempts);
      return new Response(JSON.stringify({ error: "Unauthorized: Invalid Admin Passcode" }), { status: 401 });
    }
    await clearFailedAttempts(env, rateLimit.kvKey);
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return new Response(JSON.stringify({ error: "ID is required" }), { status: 400 });
    }
    const { caption, tags } = await request.json();
    const result = await env.DB.prepare(
      "UPDATE Artworks SET caption = ?, tags = ? WHERE id = ? RETURNING *"
    ).bind(caption ?? "", JSON.stringify(tags ?? []), id).first();
    if (!result) {
      return new Response(JSON.stringify({ error: "Artwork not found" }), { status: 404 });
    }
    return new Response(JSON.stringify({ success: true, artwork: result }), {
      headers: { "Content-Type": "application/json" },
      status: 200
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}
__name(onRequestPatch, "onRequestPatch");
__name2(onRequestPatch, "onRequestPatch");
async function onRequestGet4(context) {
  const { env } = context;
  try {
    const { results } = await env.DB.prepare("SELECT * FROM BlogPosts ORDER BY created_at DESC").all();
    return new Response(JSON.stringify(results), {
      headers: { "Content-Type": "application/json" },
      status: 200
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500
    });
  }
}
__name(onRequestGet4, "onRequestGet4");
__name2(onRequestGet4, "onRequestGet");
async function onRequestPost({ request, env }) {
  try {
    const rateLimit = await checkRateLimit(request, env);
    if (rateLimit.isBlocked) {
      return new Response(JSON.stringify({ error: `Too many failed attempts. Try again in 15 minutes.` }), { status: 429 });
    }
    const passcode = request.headers.get("x-admin-passcode");
    if (!passcode || passcode !== env.ADMIN_PASSCODE) {
      await recordFailedAttempt(env, rateLimit.kvKey, rateLimit.attempts);
      return new Response(JSON.stringify({ error: "Unauthorized: Invalid Admin Passcode" }), { status: 401 });
    }
    await clearFailedAttempts(env, rateLimit.kvKey);
    const { title, content } = await request.json();
    if (!title || !content) {
      return new Response(JSON.stringify({ error: "Title and content are required" }), { status: 400 });
    }
    const result = await env.DB.prepare(
      "INSERT INTO BlogPosts (title, content) VALUES (?, ?) RETURNING *"
    ).bind(title, content).first();
    return new Response(JSON.stringify(result), {
      headers: { "Content-Type": "application/json" },
      status: 201
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}
__name(onRequestPost, "onRequestPost");
__name2(onRequestPost, "onRequestPost");
async function onRequestDelete2({ request, env }) {
  try {
    const rateLimit = await checkRateLimit(request, env);
    if (rateLimit.isBlocked) {
      return new Response(JSON.stringify({ error: `Too many failed attempts. Try again in 15 minutes.` }), { status: 429 });
    }
    const passcode = request.headers.get("x-admin-passcode");
    if (!passcode || passcode !== env.ADMIN_PASSCODE) {
      await recordFailedAttempt(env, rateLimit.kvKey, rateLimit.attempts);
      return new Response(JSON.stringify({ error: "Unauthorized: Invalid Admin Passcode" }), { status: 401 });
    }
    await clearFailedAttempts(env, rateLimit.kvKey);
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return new Response(JSON.stringify({ error: "ID is required" }), { status: 400 });
    }
    await env.DB.prepare("DELETE FROM BlogPosts WHERE id = ?").bind(id).run();
    return new Response(JSON.stringify({ success: true }), {
      headers: { "Content-Type": "application/json" },
      status: 200
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}
__name(onRequestDelete2, "onRequestDelete2");
__name2(onRequestDelete2, "onRequestDelete");
async function onRequestPatch2({ request, env }) {
  try {
    const rateLimit = await checkRateLimit(request, env);
    if (rateLimit.isBlocked) {
      return new Response(JSON.stringify({ error: "Too many failed attempts. Try again in 15 minutes." }), { status: 429 });
    }
    const passcode = request.headers.get("x-admin-passcode");
    if (!passcode || passcode !== env.ADMIN_PASSCODE) {
      await recordFailedAttempt(env, rateLimit.kvKey, rateLimit.attempts);
      return new Response(JSON.stringify({ error: "Unauthorized: Invalid Admin Passcode" }), { status: 401 });
    }
    await clearFailedAttempts(env, rateLimit.kvKey);
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return new Response(JSON.stringify({ error: "ID is required" }), { status: 400 });
    }
    const { title, content } = await request.json();
    if (!title || !content) {
      return new Response(JSON.stringify({ error: "Title and content are required" }), { status: 400 });
    }
    const result = await env.DB.prepare(
      "UPDATE BlogPosts SET title = ?, content = ? WHERE id = ? RETURNING *"
    ).bind(title, content, id).first();
    if (!result) {
      return new Response(JSON.stringify({ error: "Post not found" }), { status: 404 });
    }
    return new Response(JSON.stringify({ success: true, post: result }), {
      headers: { "Content-Type": "application/json" },
      status: 200
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}
__name(onRequestPatch2, "onRequestPatch2");
__name2(onRequestPatch2, "onRequestPatch");
var PRICING = {
  headshot: "$25",
  halfbody: "$40",
  fullbody: "$60",
  reference_sheet: "$80",
  other: "Custom"
};
var TYPE_LABELS = {
  headshot: "Headshot / Bust",
  halfbody: "Half Body",
  fullbody: "Full Body",
  reference_sheet: "Reference Sheet",
  other: "Other"
};
async function sendEmails(env, { name, email, commission_type, description, price, commissionId, discord }) {
  try {
    if (!env.MAILCHANNELS_API_KEY) {
      console.log("MAILCHANNELS_API_KEY not set \u2014 skipping email.");
      return;
    }
    const typeLabel = TYPE_LABELS[commission_type] || commission_type;
    const descPreview = description.length > 200 ? description.substring(0, 200) + "\u2026" : description;
    const fromEmail = "commissions@slogoc.com";
    const ownerEmail = env.OWNER_EMAIL || fromEmail;
    const headers = {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${env.MAILCHANNELS_API_KEY}`
    };
    const customerRes = await fetch("https://api.mailchannels.net/tx/v1/send", {
      method: "POST",
      headers,
      body: JSON.stringify({
        personalizations: [{
          to: [{ email, name }],
          reply_to: { email, name }
        }],
        from: { email: fromEmail, name: "Slogoc Commissions" },
        subject: `Commission Request Received \u2014 #${commissionId}`,
        content: [{
          type: "text/html",
          value: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:2rem;">
    <div style="background:#2a2a2a;border:1px solid #444;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#3a3a6a,#2a2a4a);padding:1.5rem 2rem;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:1.3rem;">Commission Request Received</h1>
        <p style="color:#aaaaff;margin:0.5rem 0 0;font-size:0.9rem;">Reference #${commissionId}</p>
      </div>
      <div style="padding:1.5rem 2rem;color:#ccc;">
        <p style="margin:0 0 1rem;">Hi <strong style="color:#fff;">${name}</strong>,</p>
        <p style="margin:0 0 1.5rem;">Thank you for your commission request! Here's a summary:</p>
        <table style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:0.5rem 0;color:#888;width:110px;">Type</td><td style="padding:0.5rem 0;color:#fff;">${typeLabel}</td></tr>
          <tr><td style="padding:0.5rem 0;color:#888;">Price</td><td style="padding:0.5rem 0;color:#aaaaff;font-weight:bold;">${price}</td></tr>
          <tr><td style="padding:0.5rem 0;color:#888;vertical-align:top;">Description</td><td style="padding:0.5rem 0;color:#ddd;">${descPreview}</td></tr>
        </table>
        <div style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid #444;">
          <p style="color:#aaa;font-size:0.85rem;margin:0;">I'll review your request and get back to you soon. Feel free to reply to this email with any questions.</p>
        </div>
      </div>
    </div>
    <p style="text-align:center;color:#666;font-size:0.75rem;margin-top:1rem;">Slogoc Commissions</p>
  </div>
</body></html>`
        }]
      })
    });
    if (!customerRes.ok) {
      const errText = await customerRes.text();
      console.error(`MailChannels customer email failed [${customerRes.status}]:`, errText);
    } else {
      console.log(`MailChannels: receipt sent to ${email}`);
    }
    const ownerRes = await fetch("https://api.mailchannels.net/tx/v1/send", {
      method: "POST",
      headers,
      body: JSON.stringify({
        personalizations: [{
          to: [{ email: ownerEmail }],
          reply_to: { email, name }
        }],
        from: { email: fromEmail, name: "Slogoc Commissions" },
        subject: `New Commission #${commissionId} \u2014 ${typeLabel} from ${name}`,
        content: [{
          type: "text/html",
          value: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:2rem;">
    <div style="background:#2a2a2a;border:1px solid #444;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#4a2a2a,#3a1a1a);padding:1.5rem 2rem;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:1.3rem;">New Commission Request</h1>
        <p style="color:#ffaaaa;margin:0.5rem 0 0;font-size:0.9rem;">Reference #${commissionId}</p>
      </div>
      <div style="padding:1.5rem 2rem;color:#ccc;">
        <table style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:0.4rem 0;color:#888;width:110px;">Name</td><td style="padding:0.4rem 0;color:#fff;">${name}</td></tr>
          <tr><td style="padding:0.4rem 0;color:#888;">Reply-to</td><td style="padding:0.4rem 0;color:#aaaaff;">${email}</td></tr>
          ${discord ? `<tr><td style="padding:0.4rem 0;color:#888;">Discord</td><td style="padding:0.4rem 0;color:#fff;">${discord}</td></tr>` : ""}
          <tr><td style="padding:0.4rem 0;color:#888;">Type</td><td style="padding:0.4rem 0;color:#fff;">${typeLabel}</td></tr>
          <tr><td style="padding:0.4rem 0;color:#888;">Price</td><td style="padding:0.4rem 0;color:#aaaaff;font-weight:bold;">${price}</td></tr>
          <tr><td style="padding:0.4rem 0;color:#888;vertical-align:top;">Description</td><td style="padding:0.4rem 0;color:#ddd;">${description}</td></tr>
        </table>
        <div style="margin-top:1.5rem;text-align:center;">
          <a href="https://slogoc.com/#admin" style="background:#aaaaff;color:#111;padding:0.7rem 1.5rem;border-radius:6px;text-decoration:none;font-weight:bold;">View in Admin Dashboard</a>
        </div>
      </div>
    </div>
  </div>
</body></html>`
        }]
      })
    });
    if (!ownerRes.ok) {
      const errText = await ownerRes.text();
      console.error(`MailChannels owner email failed [${ownerRes.status}]:`, errText);
    } else {
      console.log(`MailChannels: owner notification sent to ${ownerEmail}`);
    }
  } catch (err) {
    console.error("Failed to send emails:", err.message);
  }
}
__name(sendEmails, "sendEmails");
__name2(sendEmails, "sendEmails");
async function onRequestPost2({ request, env }) {
  try {
    const ip = request.headers.get("cf-connecting-ip") || "unknown-ip";
    const rateLimitKey = `commission_ratelimit:${ip}`;
    let submissions = await env.RATE_LIMITS.get(rateLimitKey);
    submissions = submissions ? parseInt(submissions, 10) : 0;
    if (submissions >= 3) {
      return new Response(JSON.stringify({
        error: "You have submitted too many requests. Please try again later."
      }), { status: 429, headers: { "Content-Type": "application/json" } });
    }
    const formData = await request.formData();
    const name = formData.get("name");
    const email = formData.get("email");
    const discord = formData.get("discord");
    const commission_type = formData.get("commission_type");
    const description = formData.get("description");
    const website = formData.get("website");
    if (website) {
      return new Response(JSON.stringify({ success: true, id: 0 }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (!name || !email || !commission_type || !description) {
      return new Response(JSON.stringify({
        error: "Missing required fields: name, email, commission_type, description"
      }), { status: 400, headers: { "Content-Type": "application/json" } });
    }
    if (!email.includes("@") || !email.includes(".")) {
      return new Response(JSON.stringify({
        error: "Please provide a valid email address."
      }), { status: 400, headers: { "Content-Type": "application/json" } });
    }
    const price = PRICING[commission_type] || "Custom";
    const result = await env.DB.prepare(
      `INSERT INTO Commissions (name, email, discord, commission_type, description, reference_urls, budget, ip_address)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      name,
      email,
      discord || null,
      commission_type,
      description,
      null,
      // images uploaded next, keyed by this ID
      price,
      // store price in budget column
      ip
    ).run();
    const commissionId = result.meta.last_row_id;
    const referenceKeys = [];
    for (let i = 0; i < 10; i++) {
      const file = formData.get(`ref_image_${i}`);
      if (!file || typeof file === "string") continue;
      if (file.size > 50 * 1024 * 1024) continue;
      const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const key = `commissions/${commissionId}/${i}-${safeName}`;
      const arrayBuffer = await file.arrayBuffer();
      await env.MEDIA_BUCKET.put(key, arrayBuffer, {
        httpMetadata: { contentType: file.type }
      });
      referenceKeys.push(key);
    }
    if (referenceKeys.length > 0) {
      await env.DB.prepare(
        `UPDATE Commissions SET reference_urls = ? WHERE id = ?`
      ).bind(JSON.stringify(referenceKeys), commissionId).run();
    }
    await env.RATE_LIMITS.put(rateLimitKey, (submissions + 1).toString(), { expirationTtl: 3600 });
    await sendEmails(env, {
      name,
      email,
      discord,
      commission_type,
      description,
      price,
      commissionId
    });
    return new Response(JSON.stringify({
      success: true,
      id: commissionId
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
__name(onRequestPost2, "onRequestPost2");
__name2(onRequestPost2, "onRequestPost");
async function onRequestGet5({ request, env }) {
  try {
    const auth = await checkAdminPasscode(request, env);
    if (!auth.authorized) return auth.response;
    const url = new URL(request.url);
    const statusFilter = url.searchParams.get("status");
    let query;
    let params = [];
    if (statusFilter) {
      query = "SELECT * FROM Commissions WHERE status = ? ORDER BY created_at DESC";
      params = [statusFilter];
    } else {
      query = "SELECT * FROM Commissions ORDER BY created_at DESC";
    }
    const stmt = env.DB.prepare(query);
    const { results } = params.length > 0 ? await stmt.bind(...params).all() : await stmt.all();
    const commissions = results.map((c) => ({
      ...c,
      reference_urls: c.reference_urls ? JSON.parse(c.reference_urls) : []
    }));
    return new Response(JSON.stringify(commissions), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
__name(onRequestGet5, "onRequestGet5");
__name2(onRequestGet5, "onRequestGet");
async function onRequestPatch3({ request, env }) {
  try {
    const auth = await checkAdminPasscode(request, env);
    if (!auth.authorized) return auth.response;
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return new Response(JSON.stringify({ error: "Commission ID is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }
    const body = await request.json();
    const { status, admin_notes } = body;
    const updates = [];
    const values = [];
    if (status !== void 0) {
      const validStatuses = ["pending", "accepted", "in_progress", "completed", "declined"];
      if (!validStatuses.includes(status)) {
        return new Response(JSON.stringify({
          error: `Invalid status. Must be one of: ${validStatuses.join(", ")}`
        }), { status: 400, headers: { "Content-Type": "application/json" } });
      }
      updates.push("status = ?");
      values.push(status);
    }
    if (admin_notes !== void 0) {
      updates.push("admin_notes = ?");
      values.push(admin_notes);
    }
    if (updates.length === 0) {
      return new Response(JSON.stringify({ error: "Nothing to update. Provide status and/or admin_notes." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }
    updates.push("updated_at = datetime('now')");
    values.push(id);
    const result = await env.DB.prepare(
      `UPDATE Commissions SET ${updates.join(", ")} WHERE id = ? RETURNING *`
    ).bind(...values).first();
    if (!result) {
      return new Response(JSON.stringify({ error: "Commission not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }
    return new Response(JSON.stringify({ success: true, commission: result }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
__name(onRequestPatch3, "onRequestPatch3");
__name2(onRequestPatch3, "onRequestPatch");
async function onRequestGet6({ request, env }) {
  try {
    const query = `
            SELECT id, name, commission_type, status, created_at 
            FROM Commissions 
            WHERE status IN ('pending', 'accepted', 'in_progress')
            ORDER BY created_at DESC
        `;
    const stmt = env.DB.prepare(query);
    const { results } = await stmt.all();
    return new Response(JSON.stringify(results), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
__name(onRequestGet6, "onRequestGet6");
__name2(onRequestGet6, "onRequestGet");
async function onRequestPost3({ request, env }) {
  try {
    const rateLimit = await checkRateLimit(request, env);
    if (rateLimit.isBlocked) {
      return new Response(JSON.stringify({ error: `Too many failed attempts. Try again in 15 minutes.` }), { status: 429 });
    }
    const passcode = request.headers.get("x-admin-passcode");
    if (!passcode || passcode !== env.ADMIN_PASSCODE) {
      await recordFailedAttempt(env, rateLimit.kvKey, rateLimit.attempts);
      return new Response(JSON.stringify({ error: "Unauthorized: Invalid Admin Passcode" }), { status: 401 });
    }
    await clearFailedAttempts(env, rateLimit.kvKey);
    const formData = await request.formData();
    const file = formData.get("image");
    const caption = formData.get("caption") || "";
    const tags = formData.get("tags") || "[]";
    if (!file) {
      return new Response(JSON.stringify({ error: "No image uploaded" }), { status: 400 });
    }
    if (file.size > 20 * 1024 * 1024) {
      return new Response(JSON.stringify({ error: "File too large (20MB max)" }), { status: 413 });
    }
    const arrayBuffer = await file.arrayBuffer();
    const tagsArray = JSON.parse(tags);
    let yearFolder = (/* @__PURE__ */ new Date()).getFullYear().toString();
    const yearMatch = tagsArray.find((t) => /^\d{4}$/.test(t));
    if (yearMatch) {
      yearFolder = yearMatch;
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
    const filename = `${yearFolder}/${Date.now()}-${safeName}`;
    await env.MEDIA_BUCKET.put(filename, arrayBuffer, {
      httpMetadata: { contentType: file.type }
    });
    const result = await env.DB.prepare(
      "INSERT INTO Artworks (filename, caption, tags) VALUES (?, ?, ?) RETURNING *"
    ).bind(filename, caption, tags).first();
    return new Response(JSON.stringify(result), {
      headers: { "Content-Type": "application/json" },
      status: 201
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}
__name(onRequestPost3, "onRequestPost3");
__name2(onRequestPost3, "onRequestPost");
async function onRequestGet7(context) {
  const { request } = context;
  const url = new URL(request.url);
  const origin = url.origin;
  const pages = [
    "/"
  ];
  let sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`;
  for (const page of pages) {
    sitemap += `
    <url>
        <loc>${origin}${page}</loc>
        <changefreq>daily</changefreq>
        <priority>1.0</priority>
    </url>`;
  }
  sitemap += `
</urlset>`;
  return new Response(sitemap, {
    headers: {
      "Content-Type": "application/xml;charset=UTF-8"
    }
  });
}
__name(onRequestGet7, "onRequestGet7");
__name2(onRequestGet7, "onRequestGet");
var routes = [
  {
    routePath: "/api/image/:filename",
    mountPath: "/api/image",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet]
  },
  {
    routePath: "/api/image/:path*",
    mountPath: "/api/image",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet2]
  },
  {
    routePath: "/api/art",
    mountPath: "/api",
    method: "DELETE",
    middlewares: [],
    modules: [onRequestDelete]
  },
  {
    routePath: "/api/art",
    mountPath: "/api",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet3]
  },
  {
    routePath: "/api/art",
    mountPath: "/api",
    method: "PATCH",
    middlewares: [],
    modules: [onRequestPatch]
  },
  {
    routePath: "/api/blog",
    mountPath: "/api",
    method: "DELETE",
    middlewares: [],
    modules: [onRequestDelete2]
  },
  {
    routePath: "/api/blog",
    mountPath: "/api",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet4]
  },
  {
    routePath: "/api/blog",
    mountPath: "/api",
    method: "PATCH",
    middlewares: [],
    modules: [onRequestPatch2]
  },
  {
    routePath: "/api/blog",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost]
  },
  {
    routePath: "/api/commissions",
    mountPath: "/api",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet5]
  },
  {
    routePath: "/api/commissions",
    mountPath: "/api",
    method: "PATCH",
    middlewares: [],
    modules: [onRequestPatch3]
  },
  {
    routePath: "/api/commissions",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost2]
  },
  {
    routePath: "/api/queue",
    mountPath: "/api",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet6]
  },
  {
    routePath: "/api/upload",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost3]
  },
  {
    routePath: "/sitemap.xml",
    mountPath: "/",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet7]
  }
];
function lexer(str) {
  var tokens = [];
  var i = 0;
  while (i < str.length) {
    var char = str[i];
    if (char === "*" || char === "+" || char === "?") {
      tokens.push({ type: "MODIFIER", index: i, value: str[i++] });
      continue;
    }
    if (char === "\\") {
      tokens.push({ type: "ESCAPED_CHAR", index: i++, value: str[i++] });
      continue;
    }
    if (char === "{") {
      tokens.push({ type: "OPEN", index: i, value: str[i++] });
      continue;
    }
    if (char === "}") {
      tokens.push({ type: "CLOSE", index: i, value: str[i++] });
      continue;
    }
    if (char === ":") {
      var name = "";
      var j = i + 1;
      while (j < str.length) {
        var code = str.charCodeAt(j);
        if (
          // `0-9`
          code >= 48 && code <= 57 || // `A-Z`
          code >= 65 && code <= 90 || // `a-z`
          code >= 97 && code <= 122 || // `_`
          code === 95
        ) {
          name += str[j++];
          continue;
        }
        break;
      }
      if (!name)
        throw new TypeError("Missing parameter name at ".concat(i));
      tokens.push({ type: "NAME", index: i, value: name });
      i = j;
      continue;
    }
    if (char === "(") {
      var count = 1;
      var pattern = "";
      var j = i + 1;
      if (str[j] === "?") {
        throw new TypeError('Pattern cannot start with "?" at '.concat(j));
      }
      while (j < str.length) {
        if (str[j] === "\\") {
          pattern += str[j++] + str[j++];
          continue;
        }
        if (str[j] === ")") {
          count--;
          if (count === 0) {
            j++;
            break;
          }
        } else if (str[j] === "(") {
          count++;
          if (str[j + 1] !== "?") {
            throw new TypeError("Capturing groups are not allowed at ".concat(j));
          }
        }
        pattern += str[j++];
      }
      if (count)
        throw new TypeError("Unbalanced pattern at ".concat(i));
      if (!pattern)
        throw new TypeError("Missing pattern at ".concat(i));
      tokens.push({ type: "PATTERN", index: i, value: pattern });
      i = j;
      continue;
    }
    tokens.push({ type: "CHAR", index: i, value: str[i++] });
  }
  tokens.push({ type: "END", index: i, value: "" });
  return tokens;
}
__name(lexer, "lexer");
__name2(lexer, "lexer");
function parse(str, options) {
  if (options === void 0) {
    options = {};
  }
  var tokens = lexer(str);
  var _a = options.prefixes, prefixes = _a === void 0 ? "./" : _a, _b = options.delimiter, delimiter = _b === void 0 ? "/#?" : _b;
  var result = [];
  var key = 0;
  var i = 0;
  var path = "";
  var tryConsume = /* @__PURE__ */ __name2(function(type) {
    if (i < tokens.length && tokens[i].type === type)
      return tokens[i++].value;
  }, "tryConsume");
  var mustConsume = /* @__PURE__ */ __name2(function(type) {
    var value2 = tryConsume(type);
    if (value2 !== void 0)
      return value2;
    var _a2 = tokens[i], nextType = _a2.type, index = _a2.index;
    throw new TypeError("Unexpected ".concat(nextType, " at ").concat(index, ", expected ").concat(type));
  }, "mustConsume");
  var consumeText = /* @__PURE__ */ __name2(function() {
    var result2 = "";
    var value2;
    while (value2 = tryConsume("CHAR") || tryConsume("ESCAPED_CHAR")) {
      result2 += value2;
    }
    return result2;
  }, "consumeText");
  var isSafe = /* @__PURE__ */ __name2(function(value2) {
    for (var _i = 0, delimiter_1 = delimiter; _i < delimiter_1.length; _i++) {
      var char2 = delimiter_1[_i];
      if (value2.indexOf(char2) > -1)
        return true;
    }
    return false;
  }, "isSafe");
  var safePattern = /* @__PURE__ */ __name2(function(prefix2) {
    var prev = result[result.length - 1];
    var prevText = prefix2 || (prev && typeof prev === "string" ? prev : "");
    if (prev && !prevText) {
      throw new TypeError('Must have text between two parameters, missing text after "'.concat(prev.name, '"'));
    }
    if (!prevText || isSafe(prevText))
      return "[^".concat(escapeString(delimiter), "]+?");
    return "(?:(?!".concat(escapeString(prevText), ")[^").concat(escapeString(delimiter), "])+?");
  }, "safePattern");
  while (i < tokens.length) {
    var char = tryConsume("CHAR");
    var name = tryConsume("NAME");
    var pattern = tryConsume("PATTERN");
    if (name || pattern) {
      var prefix = char || "";
      if (prefixes.indexOf(prefix) === -1) {
        path += prefix;
        prefix = "";
      }
      if (path) {
        result.push(path);
        path = "";
      }
      result.push({
        name: name || key++,
        prefix,
        suffix: "",
        pattern: pattern || safePattern(prefix),
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    var value = char || tryConsume("ESCAPED_CHAR");
    if (value) {
      path += value;
      continue;
    }
    if (path) {
      result.push(path);
      path = "";
    }
    var open = tryConsume("OPEN");
    if (open) {
      var prefix = consumeText();
      var name_1 = tryConsume("NAME") || "";
      var pattern_1 = tryConsume("PATTERN") || "";
      var suffix = consumeText();
      mustConsume("CLOSE");
      result.push({
        name: name_1 || (pattern_1 ? key++ : ""),
        pattern: name_1 && !pattern_1 ? safePattern(prefix) : pattern_1,
        prefix,
        suffix,
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    mustConsume("END");
  }
  return result;
}
__name(parse, "parse");
__name2(parse, "parse");
function match(str, options) {
  var keys = [];
  var re = pathToRegexp(str, keys, options);
  return regexpToFunction(re, keys, options);
}
__name(match, "match");
__name2(match, "match");
function regexpToFunction(re, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.decode, decode = _a === void 0 ? function(x) {
    return x;
  } : _a;
  return function(pathname) {
    var m = re.exec(pathname);
    if (!m)
      return false;
    var path = m[0], index = m.index;
    var params = /* @__PURE__ */ Object.create(null);
    var _loop_1 = /* @__PURE__ */ __name2(function(i2) {
      if (m[i2] === void 0)
        return "continue";
      var key = keys[i2 - 1];
      if (key.modifier === "*" || key.modifier === "+") {
        params[key.name] = m[i2].split(key.prefix + key.suffix).map(function(value) {
          return decode(value, key);
        });
      } else {
        params[key.name] = decode(m[i2], key);
      }
    }, "_loop_1");
    for (var i = 1; i < m.length; i++) {
      _loop_1(i);
    }
    return { path, index, params };
  };
}
__name(regexpToFunction, "regexpToFunction");
__name2(regexpToFunction, "regexpToFunction");
function escapeString(str) {
  return str.replace(/([.+*?=^!:${}()[\]|/\\])/g, "\\$1");
}
__name(escapeString, "escapeString");
__name2(escapeString, "escapeString");
function flags(options) {
  return options && options.sensitive ? "" : "i";
}
__name(flags, "flags");
__name2(flags, "flags");
function regexpToRegexp(path, keys) {
  if (!keys)
    return path;
  var groupsRegex = /\((?:\?<(.*?)>)?(?!\?)/g;
  var index = 0;
  var execResult = groupsRegex.exec(path.source);
  while (execResult) {
    keys.push({
      // Use parenthesized substring match if available, index otherwise
      name: execResult[1] || index++,
      prefix: "",
      suffix: "",
      modifier: "",
      pattern: ""
    });
    execResult = groupsRegex.exec(path.source);
  }
  return path;
}
__name(regexpToRegexp, "regexpToRegexp");
__name2(regexpToRegexp, "regexpToRegexp");
function arrayToRegexp(paths, keys, options) {
  var parts = paths.map(function(path) {
    return pathToRegexp(path, keys, options).source;
  });
  return new RegExp("(?:".concat(parts.join("|"), ")"), flags(options));
}
__name(arrayToRegexp, "arrayToRegexp");
__name2(arrayToRegexp, "arrayToRegexp");
function stringToRegexp(path, keys, options) {
  return tokensToRegexp(parse(path, options), keys, options);
}
__name(stringToRegexp, "stringToRegexp");
__name2(stringToRegexp, "stringToRegexp");
function tokensToRegexp(tokens, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.strict, strict = _a === void 0 ? false : _a, _b = options.start, start = _b === void 0 ? true : _b, _c = options.end, end = _c === void 0 ? true : _c, _d = options.encode, encode = _d === void 0 ? function(x) {
    return x;
  } : _d, _e = options.delimiter, delimiter = _e === void 0 ? "/#?" : _e, _f = options.endsWith, endsWith = _f === void 0 ? "" : _f;
  var endsWithRe = "[".concat(escapeString(endsWith), "]|$");
  var delimiterRe = "[".concat(escapeString(delimiter), "]");
  var route = start ? "^" : "";
  for (var _i = 0, tokens_1 = tokens; _i < tokens_1.length; _i++) {
    var token = tokens_1[_i];
    if (typeof token === "string") {
      route += escapeString(encode(token));
    } else {
      var prefix = escapeString(encode(token.prefix));
      var suffix = escapeString(encode(token.suffix));
      if (token.pattern) {
        if (keys)
          keys.push(token);
        if (prefix || suffix) {
          if (token.modifier === "+" || token.modifier === "*") {
            var mod = token.modifier === "*" ? "?" : "";
            route += "(?:".concat(prefix, "((?:").concat(token.pattern, ")(?:").concat(suffix).concat(prefix, "(?:").concat(token.pattern, "))*)").concat(suffix, ")").concat(mod);
          } else {
            route += "(?:".concat(prefix, "(").concat(token.pattern, ")").concat(suffix, ")").concat(token.modifier);
          }
        } else {
          if (token.modifier === "+" || token.modifier === "*") {
            throw new TypeError('Can not repeat "'.concat(token.name, '" without a prefix and suffix'));
          }
          route += "(".concat(token.pattern, ")").concat(token.modifier);
        }
      } else {
        route += "(?:".concat(prefix).concat(suffix, ")").concat(token.modifier);
      }
    }
  }
  if (end) {
    if (!strict)
      route += "".concat(delimiterRe, "?");
    route += !options.endsWith ? "$" : "(?=".concat(endsWithRe, ")");
  } else {
    var endToken = tokens[tokens.length - 1];
    var isEndDelimited = typeof endToken === "string" ? delimiterRe.indexOf(endToken[endToken.length - 1]) > -1 : endToken === void 0;
    if (!strict) {
      route += "(?:".concat(delimiterRe, "(?=").concat(endsWithRe, "))?");
    }
    if (!isEndDelimited) {
      route += "(?=".concat(delimiterRe, "|").concat(endsWithRe, ")");
    }
  }
  return new RegExp(route, flags(options));
}
__name(tokensToRegexp, "tokensToRegexp");
__name2(tokensToRegexp, "tokensToRegexp");
function pathToRegexp(path, keys, options) {
  if (path instanceof RegExp)
    return regexpToRegexp(path, keys);
  if (Array.isArray(path))
    return arrayToRegexp(path, keys, options);
  return stringToRegexp(path, keys, options);
}
__name(pathToRegexp, "pathToRegexp");
__name2(pathToRegexp, "pathToRegexp");
var escapeRegex = /[.+?^${}()|[\]\\]/g;
function* executeRequest(request) {
  const requestPath = new URL(request.url).pathname;
  for (const route of [...routes].reverse()) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult) {
      for (const handler of route.middlewares.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: mountMatchResult.path
        };
      }
    }
  }
  for (const route of routes) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: true
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult && route.modules.length) {
      for (const handler of route.modules.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: matchResult.path
        };
      }
      break;
    }
  }
}
__name(executeRequest, "executeRequest");
__name2(executeRequest, "executeRequest");
var pages_template_worker_default = {
  async fetch(originalRequest, env, workerContext) {
    let request = originalRequest;
    const handlerIterator = executeRequest(request);
    let data = {};
    let isFailOpen = false;
    const next = /* @__PURE__ */ __name2(async (input, init) => {
      if (input !== void 0) {
        let url = input;
        if (typeof input === "string") {
          url = new URL(input, request.url).toString();
        }
        request = new Request(url, init);
      }
      const result = handlerIterator.next();
      if (result.done === false) {
        const { handler, params, path } = result.value;
        const context = {
          request: new Request(request.clone()),
          functionPath: path,
          next,
          params,
          get data() {
            return data;
          },
          set data(value) {
            if (typeof value !== "object" || value === null) {
              throw new Error("context.data must be an object");
            }
            data = value;
          },
          env,
          waitUntil: workerContext.waitUntil.bind(workerContext),
          passThroughOnException: /* @__PURE__ */ __name2(() => {
            isFailOpen = true;
          }, "passThroughOnException")
        };
        const response = await handler(context);
        if (!(response instanceof Response)) {
          throw new Error("Your Pages function should return a Response");
        }
        return cloneResponse(response);
      } else if ("ASSETS") {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      } else {
        const response = await fetch(request);
        return cloneResponse(response);
      }
    }, "next");
    try {
      return await next();
    } catch (error) {
      if (isFailOpen) {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      }
      throw error;
    }
  }
};
var cloneResponse = /* @__PURE__ */ __name2((response) => (
  // https://fetch.spec.whatwg.org/#null-body-status
  new Response(
    [101, 204, 205, 304].includes(response.status) ? null : response.body,
    response
  )
), "cloneResponse");
var drainBody = /* @__PURE__ */ __name2(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
__name2(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name2(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    return Response.json(error, {
      status: 500,
      headers: { "MF-Experimental-Error-Stack": "true" }
    });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = pages_template_worker_default;
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
__name2(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
__name2(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");
__name2(__facade_invoke__, "__facade_invoke__");
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  static {
    __name(this, "___Facade_ScheduledController__");
  }
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  static {
    __name2(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name2(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name2(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
__name2(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name2((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name2((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
__name2(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;

// node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody2 = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default2 = drainBody2;

// node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError2(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError2(e.cause)
  };
}
__name(reduceError2, "reduceError");
var jsonError2 = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError2(e);
    return Response.json(error, {
      status: 500,
      headers: { "MF-Experimental-Error-Stack": "true" }
    });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default2 = jsonError2;

// .wrangler/tmp/bundle-hLUYuS/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__2 = [
  middleware_ensure_req_body_drained_default2,
  middleware_miniflare3_json_error_default2
];
var middleware_insertion_facade_default2 = middleware_loader_entry_default;

// node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__2 = [];
function __facade_register__2(...args) {
  __facade_middleware__2.push(...args.flat());
}
__name(__facade_register__2, "__facade_register__");
function __facade_invokeChain__2(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__2(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__2, "__facade_invokeChain__");
function __facade_invoke__2(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__2(request, env, ctx, dispatch, [
    ...__facade_middleware__2,
    finalMiddleware
  ]);
}
__name(__facade_invoke__2, "__facade_invoke__");

// .wrangler/tmp/bundle-hLUYuS/middleware-loader.entry.ts
var __Facade_ScheduledController__2 = class ___Facade_ScheduledController__2 {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__2)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler2(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__2 === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__2.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__2) {
    __facade_register__2(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__2(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__2(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler2, "wrapExportedHandler");
function wrapWorkerEntrypoint2(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__2 === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__2.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__2) {
    __facade_register__2(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__2(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__2(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint2, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY2;
if (typeof middleware_insertion_facade_default2 === "object") {
  WRAPPED_ENTRY2 = wrapExportedHandler2(middleware_insertion_facade_default2);
} else if (typeof middleware_insertion_facade_default2 === "function") {
  WRAPPED_ENTRY2 = wrapWorkerEntrypoint2(middleware_insertion_facade_default2);
}
var middleware_loader_entry_default2 = WRAPPED_ENTRY2;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__2 as __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default2 as default
};
//# sourceMappingURL=functionsWorker-0.20932745568248778.js.map
