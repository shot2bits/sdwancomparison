import assert from 'node:assert/strict';
import {getLiveShortlistDataset} from '../src/lib/live-shortlist';
import {buildShortlistMarketView} from '../src/lib/shortlist-market-views';
// docs/evidence-reconciliation/reconciled-match-fixture.json and shortlist-before.json
// were removed on purpose with the rest of that research archive in 857a124
// ("Exclude local research archives and generated artifacts"), and again in
// b5a8e72. The inclusion checks stay, against the reviewed snapshot the
// runtime already uses when the live provider feed is absent.
const originalClock = Date.now;
Date.now = () => Date.parse('2026-10-29T12:00:00Z');
try {
const {vendors}=await getLiveShortlistDataset();
assert.equal(vendors.length,30);
assert(vendors.every(v=>Object.keys(v.capabilities).length===40));
assert(buildShortlistMarketView(vendors,'sd-wan-vendors').some(v=>v.slug==='fortinet'));
for(const slug of ['colt-technology-services','ntt','gtt'])assert(buildShortlistMarketView(vendors,'managed-sd-wan').some(v=>v.slug===slug),slug);
console.log('PASS 1,200 projected fields, 30 matching records, Fortinet and managed Colt/NTT/GTT inclusion');
} finally { Date.now = originalClock; }
