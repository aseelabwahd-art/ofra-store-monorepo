// Run from a trusted server after 17_private_receipts.sql. Dry run by default.
import { createHash } from 'node:crypto';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: secret } = process.env;
const base = new URL(SUPABASE_URL);
if (!secret || base.protocol !== 'https:' || base.pathname !== '/') throw Error('Check Supabase environment');
const apply = process.argv.includes('--apply');
async function request(path, data) {
    const response = await fetch(base.origin + '/storage/v1/' + path, {
        method: data ? 'POST' : 'GET',
        headers: {apikey: secret, Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json'},
        body: JSON.stringify(data),
        redirect: 'error',
        cache: 'no-store',
    });
    if (!response.ok) throw Error('Storage HTTP ' + response.status);
    return response;
}

async function digest(bucket, path) {
    const response = await request('object/authenticated/' + bucket + '/' + path);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.length > 5242880) throw Error('Invalid size');
    const valid = path.endsWith('.png') ? bytes.subarray(0,8).toString('hex') === '89504e470d0a1a0a'
        : path.endsWith('.webp') ? bytes.toString('latin1',0,4) === 'RIFF' && bytes.toString('latin1',8,12) === 'WEBP'
        : bytes.subarray(0,3).toString('hex') === 'ffd8ff';
    if (!valid) throw Error('Invalid image header for ' + path);
    return createHash('sha256').update(bytes).digest('hex');
}

// Snapshot before moving so that offsets never skip files.
const files = [];
for (let offset = 0;; offset += 100) {
    const page = await (await request('object/list/store-media', {
        prefix:'receipts/', limit:100, offset, sortBy:{column:'name',order:'asc'},
    })).json();
    files.push(...page);
    if (page.length < 100) break;
}
let moved = 0, skipped = 0;
for (const {name, metadata} of files) {
    const extension = name.match(/^[A-Za-z0-9_-]{1,128}\.(jpe?g|png|webp)$/)?.[1];
    if (!extension || !(metadata?.size > 0 && metadata.size <= 5242880) ||
        metadata.mimetype !== 'image/' + (extension === 'jpg' ? 'jpeg' : extension)) {
        console.warn('Requires manual review:', JSON.stringify(name));
        skipped++;
        continue;
    }
    if (!apply) continue;
    const path = 'receipts/' + name;
    const before = await digest('store-media', path);
    await request('object/move', {
        bucketId:'store-media', sourceKey:path, destinationBucket:'payment-receipts', destinationKey:path,
    });
    if (before !== await digest('payment-receipts', path)) throw Error('Verification failed for ' + name);
    moved++;
}
console.log({apply, total:files.length, moved, skipped});
if (skipped) process.exitCode = 1;
