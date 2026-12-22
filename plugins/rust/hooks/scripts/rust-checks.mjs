#!/usr/bin/env node
// Formats changed crates and runs clippy and tests when the agent stops, and
// asks it to keep working if anything fails.
//
//   rust-checks.mjs baseline   (SessionStart) remember the current state
//   rust-checks.mjs check      (Stop)         check what changed since then
//
// A changed file belongs to the nearest crate above it. Clippy and tests run
// for the changed crates and the local crates that depend on them; rustfmt
// runs only for crates with changed .rs files. A repository may contain
// several workspaces.
// Changes are measured against the commit the session started from, so work the
// agent has already committed is checked too. Resuming or compacting a session
// keeps its original baseline. Outside git, all project files are compared.
//
// Set HARNESS_RUST_CHECKS=0 to disable.

import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const MAX_BLOCKS = 3;
const OUTPUT_TAIL = 4000;
// Shared by all commands; must stay below the Stop timeout in hooks.json.
const BUDGET_MS = 1_140_000;
const DEADLINE = Date.now() + BUDGET_MS;
const SKIPPED_DIRS = new Set([".git", "node_modules", "target"]);
// Files that affect every crate at or below their directory.
const CONFIG_FILES = new Set([
  "rust-toolchain",
  "rust-toolchain.toml",
  "clippy.toml",
  ".clippy.toml",
]);

const ENV = {
  ...process.env,
  // GUI apps often start without the rustup directory in PATH.
  PATH: [process.env.PATH, path.join(os.homedir(), ".cargo", "bin")].filter(Boolean).join(path.delimiter),
  CI: "1",
  CARGO_TERM_COLOR: "never",
  NO_COLOR: "1",
};

let activeChild = null;
for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) {
  process.on(signal, () => {
    killTree(activeChild);
    process.exit(0);
  });
}

main().catch(() => process.exit(0));

async function main() {
  if (process.env.HARNESS_RUST_CHECKS === "0") return;

  const mode = process.argv[2];
  if (mode !== "baseline" && mode !== "check") return;

  const input = readInput();
  const cwd = fs.realpathSync(input.cwd || process.cwd());
  const repo = gitRoot(cwd);
  const scope = repo || findProjectRoot(cwd);
  if (!scope) return;

  const statePath = stateFile(input.session_id, scope);
  const state = readJson(statePath);

  if (mode === "baseline") {
    // Compaction and resume continue the same session: a new baseline would
    // hide changes that have not been checked yet.
    const continued = input.source === "compact" || input.source === "resume";
    if (continued && input.session_id && state) return;
    const base = headCommit(repo);
    writeJson(statePath, { base, files: snapshot(scope, repo, base), attempts: 0 });
    return;
  }

  const base = objectExists(repo, state?.base) ? state.base : headCommit(repo);
  const current = snapshot(scope, repo, base);
  if (!current) return;
  if (!state && !repo) {
    // Without git or a baseline there is no way to tell what has changed.
    writeJson(statePath, { base, files: current, attempts: 0 });
    return;
  }

  const saved = state?.files || {};
  const attempts = state?.attempts || 0;
  const changed = changedFiles(saved, current).filter((f) => !f.endsWith(".md"));
  if (changed.length === 0) return;

  const { workspaces, errors } = loadWorkspaces(scope, repo, changed);
  const plans = planChecks(workspaces, changed.map((f) => path.join(scope, f)));
  if (plans.length === 0 && errors.length === 0) return;

  const messages = [];
  const results = [...errors];
  for (const plan of plans) results.push(...(await runPlan(plan, messages)));

  const after = snapshot(scope, repo, base) || current;
  const formatted = changedFiles(current, after).filter((f) => f.endsWith(".rs"));
  if (formatted.length > 0) messages.push(`rustfmt reformatted: ${formatted.join(", ")}`);

  const failed = results.filter((r) => !r.ok && !r.timedOut);
  const timedOut = results.filter((r) => r.timedOut);
  const names = failed.map((r) => label(r, scope)).join(", ");
  const response = {};

  if (failed.length > 0 && attempts < MAX_BLOCKS) {
    // Keep the saved files so the next stop checks these changes again.
    writeJson(statePath, { base, files: saved, attempts: attempts + 1 });
    const details = failed
      .map((r) => `## ${label(r, scope)} failed: \`${r.command}\`\n\n${tail(r.output)}`)
      .join("\n\n");
    response.decision = "block";
    response.reason = `Rust checks failed (${names}). Fix the problems below, then finish.\n\n${details}`;
  } else if (failed.length > 0) {
    // Give up on this state; check again once the files change.
    writeJson(statePath, { base, files: after, attempts: 0 });
    messages.push(`Rust checks still failing after ${MAX_BLOCKS} attempts: ${names}`);
  } else if (timedOut.length === 0) {
    writeJson(statePath, { base, files: after, attempts: 0 });
  }

  if (timedOut.length > 0) {
    // Not something the agent can fix. The state is kept, and the next run
    // continues from cargo's build cache.
    const what = timedOut.map((r) => label(r, scope)).join(", ");
    messages.push(`Rust checks did not finish within ${BUDGET_MS / 1000}s: ${what}`);
  }

  if (messages.length > 0) response.systemMessage = messages.join("\n");
  if (Object.keys(response).length > 0) output(response);
}

function label(result, scope) {
  const rel = path.relative(scope, result.dir);
  return rel ? `${rel}: ${result.name}` : result.name;
}

function readInput() {
  try {
    return JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  } catch {
    return {};
  }
}

function output(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

function git(cwd, ...args) {
  return spawnSync("git", args, { cwd, maxBuffer: 256 * 1024 * 1024, encoding: "utf8" });
}

function gitRoot(cwd) {
  const res = git(cwd, "rev-parse", "--show-toplevel");
  return res.status === 0 ? fs.realpathSync(res.stdout.trim()) : null;
}

// The current commit, or the empty tree in a repository without commits.
function headCommit(repo) {
  if (!repo) return null;
  const head = git(repo, "rev-parse", "--verify", "--quiet", "HEAD");
  if (head.status === 0) return head.stdout.trim();
  return git(repo, "hash-object", "-t", "tree", "--stdin").stdout.trim();
}

function objectExists(repo, id) {
  return Boolean(repo && id) && git(repo, "cat-file", "-e", id).status === 0;
}

// The outermost directory with a Cargo.toml, so that a workspace is found from
// inside one of its members.
function findProjectRoot(start) {
  let found = null;
  for (let dir = start; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, "Cargo.toml"))) found = dir;
    if (path.dirname(dir) === dir) return found;
  }
}

function stateFile(sessionId, scope) {
  const key = createHash("sha256")
    .update(`${sessionId || "no-session"}\0${scope}`)
    .digest("hex")
    .slice(0, 32);
  return path.join(os.tmpdir(), "harness-rust-checks", `${key}.json`);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function writeJson(file, data) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data));
  } catch {
    // Without state, changes are measured against the current commit.
  }
}

// Signatures by path relative to scope. In git, only files that differ from the
// base commit (committed or not) and untracked files; committing a file doesn't
// change its signature. Outside git, every file. Null if git fails.
function snapshot(scope, repo, base) {
  let files;
  if (repo) {
    const diff = git(repo, "diff", "--name-only", "--no-renames", "-z", base, "--");
    const untracked = git(repo, "ls-files", "--others", "--exclude-standard", "-z");
    if (diff.status !== 0 || untracked.status !== 0) return null;
    files = (diff.stdout + untracked.stdout).split("\0").filter(Boolean);
  } else {
    files = walk(scope);
  }

  const result = {};
  for (const file of files) {
    try {
      const st = fs.lstatSync(path.join(scope, file));
      result[file] = `${st.size}:${st.mtimeMs}`;
    } catch {
      result[file] = "missing";
    }
  }
  return result;
}

function walk(root, rel = "") {
  let entries;
  try {
    entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const child = path.join(rel, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) ? [] : walk(root, child);
    return entry.isFile() ? [child] : [];
  });
}

function changedFiles(before, after) {
  const files = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...files].filter((f) => before[f] !== after[f]);
}

function listManifests(scope, repo) {
  let files;
  if (repo) {
    const res = git(repo, "ls-files", "-co", "--exclude-standard", "-z", "--", ":(glob)**/Cargo.toml");
    files = res.status === 0 ? res.stdout.split("\0").filter(Boolean) : [];
  } else {
    files = walk(scope).filter((f) => path.basename(f) === "Cargo.toml");
  }
  return [...new Set(files)]
    .map((f) => path.join(scope, f))
    .filter((f) => fs.existsSync(f))
    .sort((a, b) => a.split(path.sep).length - b.split(path.sep).length);
}

// Loads every workspace in scope. A manifest cargo can't load is an error only
// if a changed manifest is to blame; others may be broken on purpose (fixtures).
function loadWorkspaces(scope, repo, changed) {
  const workspaces = [];
  const errors = [];
  const seen = new Set();
  const blamed = new Set();
  const suspects = changed
    .filter((f) => path.basename(f) === "Cargo.toml")
    .map((f) => path.join(scope, f));

  for (const manifest of listManifests(scope, repo)) {
    if (seen.has(manifest)) continue;
    const dir = path.dirname(manifest);
    const res = spawnSync("cargo", ["metadata", "--no-deps", "--format-version", "1"], {
      cwd: dir,
      env: ENV,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
    });
    if (res.error?.code === "ENOENT") return { workspaces: [], errors: [] };

    if (res.status !== 0) {
      const culprit = suspects.find((s) => s === manifest || res.stderr.includes(s));
      if (culprit && !blamed.has(culprit)) {
        blamed.add(culprit);
        errors.push({ name: "manifest", dir, ok: false, command: "cargo metadata", output: res.stderr });
      }
      continue;
    }

    const meta = JSON.parse(res.stdout);
    const root = fs.realpathSync(meta.workspace_root);
    const crates = meta.packages.map((p) => ({
      name: p.name,
      spec: `${p.name}@${p.version}`,
      dir: fs.realpathSync(path.dirname(p.manifest_path)),
      deps: p.dependencies.filter((d) => d.path).map((d) => path.resolve(d.path)),
    }));
    seen.add(path.join(root, "Cargo.toml"));
    for (const c of crates) seen.add(path.join(c.dir, "Cargo.toml"));
    if (!workspaces.some((w) => w.root === root)) {
      workspaces.push({ root, target: path.resolve(meta.target_directory), crates });
    }
  }
  return { workspaces, errors };
}

function isInside(file, dir) {
  const rel = path.relative(dir, file);
  return rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
}

// Whether a file configures the whole workspace rather than a single crate.
function affectsWorkspace(file, root) {
  const dir = path.dirname(file);
  const name = path.basename(file);
  if (name === "Cargo.toml" || name === "Cargo.lock") return dir === root;
  if (path.basename(dir) === ".cargo") return isInside(root, path.dirname(dir));
  return CONFIG_FILES.has(name) && isInside(root, dir);
}

// Per workspace: which crates to format and which to check.
function planChecks(workspaces, changed) {
  const files = changed.filter((f) => !workspaces.some((w) => isInside(f, w.target)));
  const crates = workspaces.flatMap((w) => w.crates);
  const deepestFirst = [...crates].sort((a, b) => b.dir.length - a.dir.length);
  const format = new Set();
  const check = new Set();

  for (const file of files) {
    const owner = deepestFirst.find((c) => isInside(file, c.dir));
    if (owner) {
      check.add(owner);
      if (file.endsWith(".rs")) format.add(owner);
    }
    for (const w of workspaces) {
      if (affectsWorkspace(file, w.root)) for (const c of w.crates) check.add(c);
    }
  }

  // A Set visits items added during iteration, so this is transitive.
  for (const dep of check) {
    for (const c of crates) if (c.deps.includes(dep.dir)) check.add(c);
  }

  return workspaces
    .map((w) => ({
      root: w.root,
      format: w.crates.filter((c) => format.has(c)),
      check: w.crates.filter((c) => check.has(c)),
    }))
    .filter((p) => p.check.length > 0);
}

// Commands run one at a time because cargo locks the target directory.
async function runPlan({ root, format, check }, messages) {
  const specs = check.flatMap((c) => ["-p", c.spec]);
  const results = [];
  const hasTool = (tool) => {
    if (spawnSync("cargo", [tool, "--version"], { cwd: root, env: ENV }).status === 0) return true;
    messages.push(`cargo ${tool} is not installed, skipped`);
    return false;
  };

  let fmt = null;
  if (format.length > 0 && hasTool("fmt")) {
    fmt = await runCargo("fmt", root, ["fmt", ...format.flatMap((c) => ["-p", c.name])]);
  }
  if (hasTool("clippy")) {
    const args = ["clippy", "-q", "--no-deps", "--all-targets", ...specs, "--", "-D", "warnings"];
    results.push(await runCargo("clippy", root, args));
  }
  results.push(await runCargo("test", root, ["test", "-q", "--no-fail-fast", ...specs]));

  // rustfmt fails on syntax errors, which the compiler reports better.
  if (fmt && !fmt.ok && results.every((r) => r.ok)) results.unshift(fmt);
  return results;
}

function runCargo(name, dir, args) {
  return new Promise((resolve) => {
    const command = `cargo ${args.join(" ")}`;
    let out = "";
    let timedOut = false;
    const append = (chunk) => {
      out += chunk;
      if (out.length > OUTPUT_TAIL * 4) out = out.slice(-OUTPUT_TAIL * 2);
    };
    const child = spawn("cargo", args, {
      cwd: dir,
      env: ENV,
      stdio: ["ignore", "pipe", "pipe"],
      // Own process group, so a timeout also stops rustc and test binaries.
      detached: process.platform !== "win32",
    });
    activeChild = child;
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, Math.max(0, DEADLINE - Date.now()));
    const finish = (ok) => {
      clearTimeout(timer);
      activeChild = null;
      resolve({ name, dir, command, ok, timedOut, output: out });
    };
    child.stdout.on("data", append);
    child.stderr.on("data", append);
    child.on("error", (err) => {
      append(String(err));
      finish(false);
    });
    child.on("close", (code) => finish(code === 0 && !timedOut));
  });
}

function killTree(child) {
  if (!child?.pid) return;
  try {
    if (process.platform === "win32") child.kill("SIGKILL");
    else process.kill(-child.pid, "SIGKILL");
  } catch {
    // Already gone.
  }
}

function tail(text) {
  const trimmed = text.trim();
  return trimmed.length > OUTPUT_TAIL ? "…\n" + trimmed.slice(-OUTPUT_TAIL) : trimmed;
}
