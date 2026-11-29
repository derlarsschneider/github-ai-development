#!/usr/bin/env node
// Release versioning for this repository: every PR carries exactly one release label,
// which decides the next version tag after the merge.
// Usage:
//   node version.mjs check '<labels as JSON array>'           fails unless exactly one release label is set
//   node version.mjs next  '<labels as JSON array>' [tags…]   prints version=, major= (empty for release:none)
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const RELEASE_LABELS = {
  'release:breaking': 'major',
  'release:feature': 'minor',
  'release:fix': 'patch',
  'release:none': null,
};

// Returns { bump } ('major' | 'minor' | 'patch' | null) or { error }.
export function releaseBump(labels) {
  const found = labels.filter((l) => l in RELEASE_LABELS);
  if (found.length !== 1) {
    const names = Object.keys(RELEASE_LABELS).join(', ');
    return { error: found.length ? `Several release labels set (${found.join(', ')}). Keep exactly one of: ${names}` : `No release label set. Add exactly one of: ${names}` };
  }
  return { bump: RELEASE_LABELS[found[0]] };
}

// Highest vX.Y.Z tag; moving major tags like v1 are ignored.
export function latestVersion(tags) {
  const versions = tags
    .map((t) => /^v(\d+)\.(\d+)\.(\d+)$/.exec(t.trim()))
    .filter(Boolean)
    .map((m) => m.slice(1).map(Number));
  versions.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return versions.at(-1) ?? [0, 0, 0];
}

// Returns { version, major } for the next release, or null when nothing is released.
export function nextVersion(tags, bump) {
  if (!bump) return null;
  const [maj, min, pat] = latestVersion(tags);
  const next = { major: [maj + 1, 0, 0], minor: [maj, min + 1, 0], patch: [maj, min, pat + 1] }[bump];
  if (!next) throw new Error(`Unknown bump "${bump}"`);
  return { version: `v${next.join('.')}`, major: `v${next[0]}` };
}

function main([command, labelsJson, ...tags]) {
  const { bump, error } = releaseBump(JSON.parse(labelsJson ?? '[]'));
  if (error) {
    console.log(`::error::${error}`);
    process.exit(1);
  }
  if (command === 'check') {
    console.log(`release label ok (${bump ?? 'no release'})`);
    return;
  }
  if (command !== 'next') throw new Error(`Unknown command "${command}"`);
  const next = nextVersion(tags, bump);
  const out = { version: next?.version ?? '', major: next?.major ?? '' };
  for (const [k, v] of Object.entries(out)) {
    console.log(`${k}=${v}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
