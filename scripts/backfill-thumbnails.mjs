/**
 * One-off backfill: generate and upload thumbnails for artworks that predate
 * thumbnail generation, then point their `thumbnail_url` column at them.
 *
 * Context: `createThumbnailUrl` never matched a Supabase URL, so every existing
 * row's `thumbnail_url` is either null or a copy of the full-resolution
 * original. The gallery therefore serves full-res JPEGs. New uploads are fixed
 * in src/utils/artwork/supabaseArtworkService.ts; this script fixes the backlog.
 *
 * Usage:
 *   node scripts/backfill-thumbnails.mjs              # dry run, changes nothing
 *   node scripts/backfill-thumbnails.mjs --apply      # upload + update rows
 *   node scripts/backfill-thumbnails.mjs --apply --limit 5
 *   node scripts/backfill-thumbnails.mjs --apply --force   # redo existing thumbnails
 *
 * Safe to re-run: rows already pointing at a `thumbnails/` object are skipped
 * unless --force is passed, so an interrupted run just resumes.
 *
 * Superseded for re-runs by the admin button "Regenerar miniaturas"
 * (src/components/admin/RegenerateThumbnailsButton.tsx), which works with the
 * admin session in the browser.
 *
 * STATUS: this backfill has already been run against production (all 115
 * artworks, 2026-08-12) and is kept for reference and for any future re-run.
 *
 * It reads credentials from .env (the public anon key), which was sufficient
 * when the bucket still granted writes to `anon`. That hole has since been
 * closed — see supabase/migrations/20260812000000_secure_admin_access.sql — so
 * a re-run now needs an authenticated admin session or a service-role key.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

const STORAGE_BUCKET = 'artwork_images';
const THUMBNAIL_PREFIX = 'thumbnails';

// Must match generateThumbnailFile() in src/utils/artwork/imageUtils.ts, so
// backfilled thumbnails are indistinguishable from newly uploaded ones.
const MAX_SIDE = 1000; // longest side
const JPEG_QUALITY = 82;

// Uploaded paths embed a uuid and are immutable.
const IMMUTABLE_CACHE_CONTROL = '31536000';

// Modest concurrency: enough to not take all afternoon, low enough to stay
// polite to a Free-plan project.
const CONCURRENCY = 4;

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const FORCE = args.includes('--force');
const LIMIT = (() => {
  const i = args.indexOf('--limit');
  if (i === -1) return Infinity;
  const n = Number(args[i + 1]);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error('--limit requires a positive integer');
  }
  return n;
})();

/** Minimal .env reader — avoids pulling in dotenv for a one-off script. */
const loadEnv = () => {
  const raw = readFileSync(resolve(REPO_ROOT, '.env'), 'utf8');
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match) env[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
  return env;
};

const env = loadEnv();
const SUPABASE_URL = env.VITE_SUPABASE_URL;
const SUPABASE_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY in .env');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

/** Extracts the in-bucket path from a public storage URL. */
const extractFilePathFromUrl = (publicUrl) => {
  try {
    const segments = new URL(publicUrl).pathname.split('/');
    const bucketIndex = segments.findIndex((s) => s === STORAGE_BUCKET);
    if (bucketIndex === -1 || bucketIndex >= segments.length - 1) return null;
    return decodeURIComponent(segments.slice(bucketIndex + 1).join('/'));
  } catch {
    return null;
  }
};

/** Kept in sync with buildThumbnailPath() in supabaseArtworkService.ts. */
const buildThumbnailPath = (uniqueName) =>
  `${THUMBNAIL_PREFIX}/${uniqueName.replace(/\.[^.]+$/, '')}.jpg`;

const formatBytes = (n) => `${(n / 1024 / 1024).toFixed(2)} MB`;

/** Processes one artwork. Returns a result record rather than throwing. */
const processArtwork = async (artwork) => {
  const { id, title, image_url: imageUrl } = artwork;
  const label = `${title || '(untitled)'} [${id}]`;

  if (!imageUrl) {
    return { status: 'skipped', label, reason: 'no image_url' };
  }

  const originalPath = extractFilePathFromUrl(imageUrl);
  if (!originalPath) {
    return { status: 'failed', label, reason: `unparseable image_url: ${imageUrl}` };
  }

  // Guard against an original that already lives under the thumbnails prefix,
  // which would mean a previous run wrote the wrong column.
  if (originalPath.startsWith(`${THUMBNAIL_PREFIX}/`)) {
    return { status: 'skipped', label, reason: 'image_url already points at a thumbnail' };
  }

  const thumbnailPath = buildThumbnailPath(originalPath);

  // Download the original.
  const { data: blob, error: downloadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .download(originalPath);

  if (downloadError) {
    return { status: 'failed', label, reason: `download failed: ${downloadError.message}` };
  }

  const originalBytes = Buffer.from(await blob.arrayBuffer());

  // Resize. withoutEnlargement mirrors the client's "never upscale" rule.
  const thumbnailBytes = await sharp(originalBytes)
    .rotate() // honour EXIF orientation before stripping metadata
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .keepIccProfile()
    .jpeg({ quality: JPEG_QUALITY })
    .toBuffer();

  const saving = 1 - thumbnailBytes.length / originalBytes.length;
  const detail =
    `${formatBytes(originalBytes.length)} -> ${formatBytes(thumbnailBytes.length)}` +
    ` (${(saving * 100).toFixed(1)}% smaller)`;

  if (!APPLY) {
    return { status: 'would-update', label, detail, originalBytes: originalBytes.length, thumbnailBytes: thumbnailBytes.length };
  }

  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(thumbnailPath, thumbnailBytes, {
      contentType: 'image/jpeg',
      cacheControl: IMMUTABLE_CACHE_CONTROL,
      upsert: true,
    });

  if (uploadError) {
    return { status: 'failed', label, reason: `upload failed: ${uploadError.message}` };
  }

  const { data: { publicUrl } } = supabase.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(thumbnailPath);

  // Only update the row once the object is actually in the bucket, so a crash
  // never leaves a column pointing at something that does not exist.
  const { error: updateError } = await supabase
    .from('artworks')
    .update({ thumbnail_url: publicUrl })
    .eq('id', id);

  if (updateError) {
    return { status: 'failed', label, reason: `row update failed: ${updateError.message}` };
  }

  return { status: 'updated', label, detail, originalBytes: originalBytes.length, thumbnailBytes: thumbnailBytes.length };
};

/** Runs tasks with a bounded number in flight. */
const runPool = async (items, worker, concurrency) => {
  const results = new Array(items.length);
  let cursor = 0;

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      try {
        results[index] = await worker(items[index], index);
      } catch (error) {
        results[index] = {
          status: 'failed',
          label: `${items[index].title || '(untitled)'} [${items[index].id}]`,
          reason: error?.message || String(error),
        };
      }
      const done = results.filter(Boolean).length;
      process.stdout.write(`\r  progress: ${done}/${items.length}   `);
    }
  });

  await Promise.all(runners);
  process.stdout.write('\n');
  return results;
};

const main = async () => {
  console.log(APPLY ? 'MODE: apply (will write to Supabase)' : 'MODE: dry run (no writes)');

  const { data: artworks, error } = await supabase
    .from('artworks')
    .select('id, title, image_url, thumbnail_url')
    .order('created_at', { ascending: false });

  if (error) throw new Error(`Failed to fetch artworks: ${error.message}`);

  console.log(`Fetched ${artworks.length} artworks.`);

  const alreadyDone = (a) =>
    !FORCE && typeof a.thumbnail_url === 'string' && a.thumbnail_url.includes(`/${THUMBNAIL_PREFIX}/`);

  const pending = artworks.filter((a) => !alreadyDone(a));
  const skipped = artworks.length - pending.length;
  if (skipped > 0) {
    console.log(`Skipping ${skipped} that already have a real thumbnail (use --force to redo).`);
  }

  const targets = pending.slice(0, LIMIT === Infinity ? undefined : LIMIT);
  if (targets.length < pending.length) {
    console.log(`--limit ${LIMIT}: processing ${targets.length} of ${pending.length} pending.`);
  }

  if (targets.length === 0) {
    console.log('Nothing to do.');
    return;
  }

  console.log(`Processing ${targets.length} artworks with concurrency ${CONCURRENCY}...`);
  const results = await runPool(targets, processArtwork, CONCURRENCY);

  const by = (status) => results.filter((r) => r?.status === status);
  const changed = [...by('updated'), ...by('would-update')];

  for (const r of changed) console.log(`  ok      ${r.label}: ${r.detail}`);
  for (const r of by('skipped')) console.log(`  skip    ${r.label}: ${r.reason}`);
  for (const r of by('failed')) console.log(`  FAILED  ${r.label}: ${r.reason}`);

  const totalOriginal = changed.reduce((sum, r) => sum + (r.originalBytes || 0), 0);
  const totalThumbnail = changed.reduce((sum, r) => sum + (r.thumbnailBytes || 0), 0);

  console.log('\nSummary');
  console.log(`  ${APPLY ? 'updated' : 'would update'}: ${changed.length}`);
  console.log(`  skipped: ${by('skipped').length}`);
  console.log(`  failed:  ${by('failed').length}`);

  if (changed.length > 0) {
    console.log(`  gallery bytes: ${formatBytes(totalOriginal)} -> ${formatBytes(totalThumbnail)}`);
    console.log(`  reduction: ${((1 - totalThumbnail / totalOriginal) * 100).toFixed(1)}%`);
    console.log(`  per 9-image gallery page: ~${formatBytes(totalOriginal / changed.length * 9)} -> ~${formatBytes(totalThumbnail / changed.length * 9)}`);
  }

  if (!APPLY && changed.length > 0) {
    console.log('\nRe-run with --apply to write these changes.');
  }

  if (by('failed').length > 0) process.exitCode = 1;
};

main().catch((error) => {
  console.error('\nFatal:', error?.message || error);
  process.exitCode = 1;
});
