#!/usr/bin/env node
// Release versioning for this repository: every PR carries exactly one release label,
// which decides the next version tag after the merge.
// main carries the newest major version; a maintenance branch vN.x (e.g. v1.x) carries major N.
// Usage:
//   node version.mjs check '<labels as JSON array>' <base branch>           fails unless the release label is valid
//   node version.mjs next  '<labels as JSON array>' <base branch> [tags…]   prints version=, major=, previous=, latest= (empty for release:none)
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const RELEASE_LABELS = {
  'release:breaking': 'major',
  'release:feature': 'minor',
  'release:fix': 'patch',
  'release:none': null,
};

// Major version of a maintenance branch (v1.x → 1), null for main.
export function maintenanceMajor(base) {
  const m = /^v(\d+)\.x$/.exec(base ?? '');
  return m ? Number(m[1]) : null;
}

// Returns { bump } ('major' | 'minor' | 'patch' | null) or { error }.
export function releaseBump(labels, base = 'main') {
  const found = labels.filter((l) => l in RELEASE_LABELS);
  if (found.length !== 1) {
    const names = Object.keys(RELEASE_LABELS).join(', ');
    return { error: found.length ? `Several release labels set (${found.join(', ')}). Keep exactly one of: ${names}` : `No release label set. Add exactly one of: ${names}` };
  }
  const bump = RELEASE_LABELS[found[0]];
  if (bump === 'major' && maintenanceMajor(base) !== null) {
    return { error: `${base} is a maintenance branch: release:breaking is only allowed on main` };
  }
  return { bump };
}

// Highest vX.Y.Z tag, optionally only of one major version; moving major tags like v1 are ignored.
export function latestVersion(tags, major = null) {
  const versions = tags
    .map((t) => /^v(\d+)\.(\d+)\.(\d+)$/.exec(t.trim()))
    .filter(Boolean)
    .map((m) => m.slice(1).map(Number))
    .filter((v) => major === null || v[0] === major);
  versions.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return versions.at(-1) ?? [major ?? 0, 0, 0];
}

// Returns { version, major, previous, latest } for the next release on `base`, or null when nothing is released.
// `previous` is the tag the release notes start from; `latest` says whether it becomes the repository's latest release.
export function nextVersion(tags, bump, base = 'main') {
  if (!bump) return null;
  const line = maintenanceMajor(base);
  const current = latestVersion(tags, line);
  const [maj, min, pat] = current;
  const next = { major: [maj + 1, 0, 0], minor: [maj, min + 1, 0], patch: [maj, min, pat + 1] }[bump];
  if (!next) throw new Error(`Unknown bump "${bump}"`);
  const hasPrevious = tags.some((t) => t.trim() === `v${current.join('.')}`);
  return { version: `v${next.join('.')}`, major: `v${next[0]}`, previous: hasPrevious ? `v${current.join('.')}` : '', latest: line === null };
}

function main([command, labelsJson, base, ...tags]) {
  const { bump, error } = releaseBump(JSON.parse(labelsJson ?? '[]'), base);
  if (error) {
    console.log(`::error::${error}`);
    process.exit(1);
  }
  if (command === 'check') {
    console.log(`release label ok (${bump ?? 'no release'})`);
    return;
  }
  if (command !== 'next') throw new Error(`Unknown command "${command}"`);
  const next = nextVersion(tags, bump, base);
  const out = { version: next?.version ?? '', major: next?.major ?? '', previous: next?.previous ?? '', latest: next ? String(next.latest) : '' };
  for (const [k, v] of Object.entries(out)) {
    console.log(`${k}=${v}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
