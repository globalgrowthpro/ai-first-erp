import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import dns from 'node:dns';

// Prefer IPv4 DNS resolution so Node.js fetch() connects reliably to Supabase on Windows
try { dns.setDefaultResultOrder('ipv4first'); } catch {}

/**
 * Publishes pos-offline/index.html + generated version.json (with SHA-256)
 * to Supabase Storage bucket `pos-releases` under `latest/`.
 *
 * Usage:
 *   node scripts/publish-pos-offline.mjs --version=1.0.1 --notes="Fix checkout UI" [--mandatory]
 */

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const clean = a.replace(/^--/, '');
    const eq = clean.indexOf('=');
    return eq === -1 ? [clean, 'true'] : [clean.slice(0, eq), clean.slice(eq + 1)];
  })
);

const rootDir = process.cwd();
const indexPath = path.join(rootDir, 'pos-offline', 'index.html');
const versionPath = path.join(rootDir, 'pos-offline', 'version.json');

if (!fs.existsSync(indexPath)) {
  console.error('Missing pos-offline/index.html');
  process.exit(1);
}

// Read .env
const env = {};
const envPath = path.join(rootDir, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const i = line.indexOf('=');
    env[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
  }
}

const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
const bucket = args.bucket || 'pos-releases';

const currentManifest = fs.existsSync(versionPath)
  ? JSON.parse(fs.readFileSync(versionPath, 'utf8'))
  : { version: '1.0.0' };

const nextVersion = args.version || currentManifest.version || '1.0.1';
const notes = args.notes || 'UI/UX and logic update';
const mandatory = args.mandatory === 'true';

const htmlBytes = fs.readFileSync(indexPath);
const sha256 = crypto.createHash('sha256').update(htmlBytes).digest('hex');

const downloadUrl = supabaseUrl
  ? `${supabaseUrl}/storage/v1/object/public/${bucket}/latest/index.html`
  : '';

const manifest = {
  version: nextVersion,
  releasedAt: new Date().toISOString(),
  notes,
  mandatory,
  sha256,
  downloadUrl,
  sizeBytes: htmlBytes.length,
};

fs.writeFileSync(versionPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log('Generated pos-offline/version.json:');
console.log(JSON.stringify(manifest, null, 2));

async function uploadToStorage() {
  if (!supabaseUrl || !serviceKey) {
    console.warn(
      '\nSkipping Supabase Storage upload (missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env).'
    );
    console.warn(
      `You can upload manually to Supabase Storage bucket "${bucket}/latest/":\n  - pos-offline/index.html\n  - pos-offline/version.json`
    );
    return;
  }

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  };

  // Ensure public bucket exists (ignore if already exists)
  await fetch(`${supabaseUrl}/storage/v1/bucket`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: bucket, name: bucket, public: true }),
  }).catch(() => {});

  // Upload index.html
  const htmlRes = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/latest/index.html`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'x-upsert': 'true' },
    body: htmlBytes,
  });
  if (!htmlRes.ok) {
    throw new Error(`Failed uploading index.html: ${htmlRes.status} ${await htmlRes.text()}`);
  }

  // Upload version.json
  const verBytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  const verRes = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/latest/version.json`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'x-upsert': 'true' },
    body: verBytes,
  });
  if (!verRes.ok) {
    throw new Error(`Failed uploading version.json: ${verRes.status} ${await verRes.text()}`);
  }

  console.log('\n✅ Published successfully to Supabase Storage!');
  console.log(`Manifest URL: ${supabaseUrl}/storage/v1/object/public/${bucket}/latest/version.json`);
  console.log(`HTML URL:     ${downloadUrl}`);
}

uploadToStorage().catch((err) => {
  console.error('Publish failed:', err.message || err);
  process.exit(1);
});
