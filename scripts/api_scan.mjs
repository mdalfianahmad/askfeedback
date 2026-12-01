#!/usr/bin/env node
// API-compatibility scan of built JS (TESTING.md section 5, US-084-AC2, US-085-AC1).
// Parses every .js/.mjs file under a target's build directory with acorn and fails on any API
// listed for that target in scripts/api-baseline.json.
//
//   node scripts/api_scan.mjs                      scan every target's build
//   node scripts/api_scan.mjs --target audience    one target
//   node scripts/api_scan.mjs --target audience --dir <path>   scan another directory as that target
//
// Rule kinds: "member" = property access `x.name` / `x["name"]`; "call" = a call `x.name(...)`;
// "global" = an identifier reference `name` or property access `x.name`.
import { parse } from 'acorn';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const baseline = JSON.parse(readFileSync(join(repo, 'scripts', 'api-baseline.json'), 'utf8'));

function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

function listJs(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return listJs(p);
    return /\.m?js$/.test(name) ? [p] : [];
  });
}

const propName = (node) =>
  node.computed ? (node.property.type === 'Literal' ? String(node.property.value) : null) : node.property.name;

function isReference(parent, key) {
  if (!parent) return true;
  if (parent.type === 'MemberExpression' && key === 'property' && !parent.computed) return false;
  if ((parent.type === 'Property' || parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') && key === 'key' && !parent.computed)
    return false;
  if ((parent.type === 'ExportSpecifier' || parent.type === 'ImportSpecifier') && (key === 'exported' || key === 'imported')) return false;
  if (parent.type === 'LabeledStatement' || parent.type === 'BreakStatement' || parent.type === 'ContinueStatement') return false;
  return true;
}

function scanSource(code, rules) {
  let ast;
  try {
    ast = parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  } catch {
    ast = parse(code, { ecmaVersion: 'latest', sourceType: 'script', locations: true });
  }
  const hits = [];
  const hit = (rule, node) => hits.push({ api: rule.api, line: node.loc.start.line, column: node.loc.start.column + 1 });

  (function visit(node, parent, key) {
    if (!node || typeof node.type !== 'string') return;
    for (const rule of rules) {
      if (node.type === 'MemberExpression' && (rule.kind === 'member' || rule.kind === 'global') && propName(node) === rule.name) hit(rule, node);
      if (node.type === 'CallExpression' && rule.kind === 'call') {
        const callee = node.callee.type === 'ChainExpression' ? node.callee.expression : node.callee;
        if (callee.type === 'MemberExpression' && propName(callee) === rule.name) hit(rule, node);
      }
      if (node.type === 'Identifier' && rule.kind === 'global' && node.name === rule.name && isReference(parent, key)) hit(rule, node);
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'loc') continue;
      if (Array.isArray(v)) v.forEach((child) => visit(child, node, k));
      else if (v && typeof v === 'object') visit(v, node, k);
    }
  })(ast, null, null);
  return hits;
}

function scanTarget(name, dirOverride) {
  const target = baseline[name];
  if (!target) {
    console.error(`api_scan: unknown target "${name}"`);
    return false;
  }
  const dir = dirOverride ?? join(repo, target.dist);
  if (!existsSync(dir)) {
    console.error(`api_scan: ${name}: build directory ${relative(repo, dir) || dir} is missing; build first`);
    return false;
  }
  const files = listJs(dir);
  if (files.length === 0) {
    console.error(`api_scan: ${name}: no JS files in ${dir}`);
    return false;
  }
  let failures = 0;
  for (const file of files) {
    for (const h of scanSource(readFileSync(file, 'utf8'), target.banned)) {
      failures++;
      console.log(`api_scan: FAIL ${name}: ${h.api} in ${relative(repo, file)}:${h.line}:${h.column} (not in ${target.browserslist})`);
    }
  }
  if (failures === 0) console.log(`api_scan: ${name} OK (${files.length} files, baseline ${target.browserslist})`);
  return failures === 0;
}

const only = arg('--target');
const dir = arg('--dir');
const targets = only ? [only] : Object.keys(baseline).filter((k) => !k.startsWith('$'));
const results = targets.map((t) => scanTarget(t, dir));
process.exit(results.every(Boolean) ? 0 : 1);
