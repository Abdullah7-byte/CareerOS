// Real Auth + PostgREST + PostgreSQL + Next.js. Only the model response is simulated.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import puppeteer from "puppeteer";
import { require as requireTS } from "tsx/cjs/api";
import { cluster, availablePort, migrate, versions } from "./runtime.mjs";

import { verifyResumeActions, registerEmployer } from "./workflows.mjs";
import { captureRoute, motionSample, settleOverlay, temporalFrame } from "./visual.mjs";
import { mailbox } from "./mailbox.mjs";

const binaries = process.env.CAREEROS_TEST_BIN_DIR;
assert.ok(
  binaries,
  "Set CAREEROS_TEST_BIN_DIR to the directory containing auth, its migrations, and postgrest"
);
const root = process.cwd();
const tmp = await mkdtemp(join(tmpdir(), "careeros-browser-"));
const captures = process.env.CAREEROS_TEST_CAPTURES || await mkdtemp(join(tmpdir(), "careeros-lab-render-"));
await mkdir(captures, { recursive: true });
const motion = {};
const { pg, port, password, connect } = await cluster();
const db = await connect();
const [authPort, restPort, appPort, apiPort] = await Promise.all(Array.from({ length: 4 }, availablePort));
const origin = "http://127.0.0.1:" + appPort;
const api = "http://127.0.0.1:" + apiPort;
const jwtSecret = randomBytes(32).toString("hex");
const cronSecret = randomBytes(24).toString("hex");
const localDB = "postgresql://postgres:" + password + "@127.0.0.1:" + port + "/postgres";
function jwt(role) {
  const encode = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const data =
    encode({ alg: "HS256", typ: "JWT" }) +
    "." +
    encode({ role, iss: "supabase", exp: Math.floor(Date.now() / 1000) + 3600 });
  return data + "." + createHmac("sha256", jwtSecret).update(data).digest("base64url");
}
const anon = jwt("anon"),
  service = jwt("service_role");
const children = [];
function child(bin, args, cwd, env) {
  const p = spawn(bin, args, {
    cwd,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: tmpdir(), LANG: "en_US.UTF-8", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.push(p);
  let tail = "";
  const capture = (b) => {
    tail = (tail + b.toString()).slice(-5000);
  };
  p.stdout.on("data", capture);
  p.stderr.on("data", capture);
  // Strip generated test keys and database passwords before surfacing child diagnostics.
  p.tail = () =>
    [password, jwtSecret, anon, service, cronSecret].reduce((s, v) => s.replaceAll(v, "[test secret]"), tail);
  return p;
}
async function ready(url, proc, tries = 200) {
  for (let i = 0; i < tries; i++) {
    if (proc.exitCode !== null || proc.signalCode) throw Error(proc.tail());
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await pause(100);
  }
  throw Error("Local service did not become ready: " + url + "\n" + proc.tail());
}
let providerCalls = 0;
let liveProviderCalls = 0;
let dataRequests = 0;
let fail = true;
let finishGate;
let unavailableJobs = false;

function holdCompletion() {
  let release;
  finishGate = new Promise(resolve => { release = resolve; });
  return () => { release(); finishGate = undefined; };
}
let releaseOutage;
const outage = new Promise((resolve) => {
  releaseOutage = resolve;
});
const gateway = createServer(async (req, res) => {
  res.setHeader("access-control-allow-origin", origin);
  res.setHeader("access-control-allow-headers", "*");
  res.setHeader("access-control-allow-methods", "GET,POST,PATCH,DELETE,OPTIONS");
  if (req.method === "OPTIONS") {
    res.writeHead(204).end();
    return;
  }
  if (req.url.startsWith("/openai/v1/chat/completions")) {
    providerCalls++;
    res.setHeader("content-type", "application/json");
    let body = "";
    for await (const chunk of req) body += chunk;
    if (fail) {
      await outage;
      res.writeHead(503).end(JSON.stringify({ error: { message: "Synthetic outage" } }));
      return;
    }
    if (process.env.CAREEROS_TEST_LIVE_GROQ_KEY && providerCalls === 2) {
      try {
        liveProviderCalls++;
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + process.env.CAREEROS_TEST_LIVE_GROQ_KEY,
            "content-type": "application/json",
          },
          body,
          signal: AbortSignal.timeout(7500),
        });
        res.writeHead(response.status).end(await response.text());
      } catch {
        res.writeHead(503).end();
      }
      return;
    }
    const { messages } = JSON.parse(body);
    if (messages[0].content.includes("professional resume editor")) {
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ summary: "Documented a synthetic project." }) } }] }));
      return;
    }
    const prompt = JSON.parse(messages[1].content);
    const requirements = prompt.requirements.map((r) => ({
      ...r,
      evidence: [{ path: "skills.0.skill", quote: "PostgreSQL" }],
    }));
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ requirements }) } }] }));
    return;
  }
  if (finishGate && req.url.startsWith("/rest/v1/rpc/finish_scoring_job")) await finishGate;
  if (unavailableJobs && req.method === "GET" && req.url.startsWith("/rest/v1/jobs?")) {
    res.writeHead(503, {"content-type":"application/json"}).end(JSON.stringify({message:"Synthetic read failure"}));
    return;
  }
  const auth = req.url.startsWith("/auth/v1/");
  if (!auth && !req.url.startsWith("/rest/v1/")) {
    res.writeHead(404).end();
    return;
  }
  dataRequests++;
  const proxy = request(
    {
      hostname: "127.0.0.1",
      port: auth ? authPort : restPort,
      path: req.url.replace(/^\/(auth|rest)\/v1/, ""),
      method: req.method,
      headers: req.headers,
    },
    (r) => {
      for (const [k, v] of Object.entries(r.headers))
        if (v && !k.startsWith("access-control-")) res.setHeader(k, v);
      res.writeHead(r.statusCode);
      r.pipe(res);
    }
  );
  proxy.on("error", () => res.writeHead(502).end());
  req.pipe(proxy);
});
const inbox = await mailbox();
let browser, page;
const errors = [];
async function signup(role, handle = role) {
  const email = handle + "@careeros.example";
  const response = await fetch(api + "/auth/v1/admin/users", {
    method: "POST",
    headers: { apikey: service, Authorization: "Bearer " + service, "content-type": "application/json" },
    body: JSON.stringify({ email, password: "Synthetic-Test-Password-42", user_metadata: { role }, email_confirm: true }),
  });
  const body = await response.json();
  assert.ok(response.ok, JSON.stringify(body));
  return body.id;
}
async function eventually(fn, limit = 10000) {
  const end = Date.now() + limit;
  do {
    if (await fn()) return;
    await pause(100);
  } while (Date.now() < end);
  throw Error("Expected local state transition did not occur");
}
try {
  await db.query(
    "create schema auth; grant usage on schema auth to anon, authenticated; create role authenticator noinherit login password '" +
      password +
      "'; grant anon, authenticated, service_role to authenticator"
  );
  await new Promise((r) => gateway.listen(apiPort, "127.0.0.1", r));
  const authEnv = {
    GOTRUE_DB_DRIVER: "postgres",
    DB_NAMESPACE: "auth",
    DATABASE_URL: localDB + "?search_path=auth",
    GOTRUE_API_HOST: "127.0.0.1",
    PORT: String(authPort),
    API_EXTERNAL_URL: api + "/auth/v1",
    GOTRUE_SITE_URL: origin,
    GOTRUE_JWT_SECRET: jwtSecret,
    GOTRUE_JWT_AUD: "authenticated",
    GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated",
    GOTRUE_EXTERNAL_EMAIL_ENABLED: "true",
    GOTRUE_PASSWORD_MIN_LENGTH: "8",
    GOTRUE_SMTP_HOST: "127.0.0.1",
    GOTRUE_SMTP_PORT: String(inbox.port),
    GOTRUE_SMTP_ADMIN_EMAIL: "auth@careeros.example",
    GOTRUE_MAILER_URLPATHS_RECOVERY: "/auth/v1/verify",
    GOTRUE_MAILER_URLPATHS_CONFIRMATION: "/auth/v1/verify",
    GOTRUE_MAILER_AUTOCONFIRM: "false",
  };
  const migrateAuth = child(join(binaries, "auth"), ["migrate"], binaries, authEnv);
  assert.equal(await new Promise((r) => migrateAuth.once("exit", r)), 0, migrateAuth.tail());
  const auth = child(join(binaries, "auth"), ["serve"], binaries, authEnv);
  await ready(api + "/auth/v1/health", auth);
  await migrate(db, versions);
  const rest = child(join(binaries, "postgrest"), [], tmp, {
    PGRST_DB_URI: localDB.replace("postgres:", "authenticator:"),
    PGRST_DB_SCHEMAS: "public",
    PGRST_DB_ANON_ROLE: "anon",
    PGRST_JWT_SECRET: jwtSecret,
    PGRST_SERVER_HOST: "127.0.0.1",
    PGRST_SERVER_PORT: String(restPort),
    DYLD_LIBRARY_PATH: join(root, "tests/postgres/node_modules/@embedded-postgres/darwin-arm64/native/lib"),
  });
  await ready("http://127.0.0.1:" + restPort + "/", rest);
  const who = await signup("candidate"),
    owner = await signup("employer");
  await signup("candidate", "other-candidate");
  await signup("employer", "other-employer");
  await db.query("update profiles set full_name='Synthetic Applicant' where id=$1", [who]);
  const resume = (
    await db.query(
      "insert into resumes(profile_id,title,summary) values($1,'Submission v1','Original project description') returning id",
      [who]
    )
  ).rows[0].id;
  await db.query("insert into resume_skills(resume_id,skill) values($1,'PostgreSQL')", [resume]);
  await db.query("insert into resume_projects(resume_id,title,technologies) values($1,'QuickBlog — AI-Powered Blogging Platform','React.js · Node.js · Express.js · MongoDB · JWT · Gemini API · ImageKit')", [resume]);
  await db.query(
    "insert into jobs(profile_id,title,company,description) values ($1,'Platform Engineer','Fixture Studio','Required: PostgreSQL'),($1,'Database Engineer','Fixture Studio','Required: PostgreSQL')",
    [owner]
  );

  // Build a separate checkout without inheriting any project .env files or cached production URLs.
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
  for (const f of files.filter((f) =>
    /^(src\/|public\/|docs\/screenshots\/|package\.json$|next\.config\.ts$|postcss\.config\.mjs$|tsconfig\.json$)/.test(
      f
    )
  )) {
    await mkdir(dirname(join(tmp, f)), { recursive: true });
    await cp(resolve(f), join(tmp, f));
  }
  await symlink(join(root, "node_modules"), join(tmp, "node_modules"));
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: api,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
    SUPABASE_SERVICE_ROLE_KEY: service,
    GROQ_API_KEY: "local-synthetic",
    GROQ_BASE_URL: api,
    CRON_SECRET: cronSecret,
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const next = join(root, "node_modules/next/dist/bin/next");
  const build = child(process.execPath, [next, "build", "--webpack"], tmp, env);
  const exit = await new Promise((r) => build.once("exit", r));
  assert.equal(exit, 0, build.tail());
  const app = child(process.execPath, [next, "start", "-H", "127.0.0.1", "-p", String(appPort)], tmp, env);
  await ready(origin + "/engineering-lab", app);
  browser = await puppeteer.launch({ headless: true });
  page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  let expectingInvalidPassword = false;
  page.on("console", (e) => {
    if (e.type() !== "error") return;
    // Chrome logs the expected HTTP 400 as a resource error independently of the app.
    if (expectingInvalidPassword && e.location().url?.startsWith(api + "/auth/v1/token?") &&
        e.text().startsWith("Failed to load resource:") && e.text().includes("400")) return;
    errors.push(e.text());
  });
  // Require all browser traffic to stay on the local test origins.
  await page.setRequestInterception(true);
  let scoringStatusRequests = 0;
  page.on("request", (request) => {
    const u = request.url();
    if (u.startsWith(origin + "/api/applications/scoring-status?")) scoringStatusRequests++;
    if (u.startsWith(origin + "/") || u.startsWith(api + "/") || /^(data:|blob:|about:)/.test(u))
      return request.continue();
    const url = new URL(u);
    errors.push("unexpected external browser request " + url.origin + url.pathname);
    return request.abort();
  });
  await page.setViewport({ width: 390, height: 844 });
  const beforeLab = dataRequests;
  await page.setJavaScriptEnabled(false);
  await page.goto(origin + "/engineering-lab");
  assert.ok((await page.$eval("body", (el) => el.innerText)).includes("33%"));
  await page.setJavaScriptEnabled(true);
  await page.goto(origin + "/engineering-lab", { waitUntil: "networkidle0" });
  assert.equal(await page.title(), "Engineering Lab · CareerOS");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const reportSelector = 'section[aria-label="Evidence calculation"]';
  for (const width of [1440, 1024, 390]) {
    await page.setViewport({ width, height: 844 });
    let baseline;
    for (const [scenario, score, status] of [
      ["documented", "33%", "Supported"],
      ["indirect", "0%", "Unclear evidence"],
      ["negated", "0%", "Experience ruled out"],
      ["omitted", "—", "Awaiting score"],
    ]) {
      await page.focus("#scenario");
      await page.select("#scenario", scenario);
      await page.waitForFunction((selector, expected) =>
        Array.from(document.querySelectorAll(selector + " summary")).some(row =>
          row.textContent.includes("PostgreSQL") && row.textContent.includes(expected)
        ), {}, reportSelector, status);
      assert.equal(await page.$eval(reportSelector + " header strong", el => el.textContent), score);
      if (scenario === "omitted") {
        assert.match(await page.$eval(reportSelector, el => el.innerText), /first review missed Redis/);
      }
      assert.equal(await page.$$eval(reportSelector + " dl", els => els.length), 4);
      const geometry = await page.evaluate(selector => {
        const selectors = ["main", "#scenario", selector, selector + " .group:last-child"];
        return selectors.map(s => {
          const { x, y, width } = document.querySelector(s).getBoundingClientRect();
          return [x + scrollX, y + scrollY, width];
        });
      }, reportSelector);
      baseline ??= geometry;
      assert.deepEqual(geometry, baseline, `Layout changed at ${width}px in ${scenario}`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
  }
  await page.select("#scenario", "documented");
  await page.evaluate(selector => {
    const row = Array.from(document.querySelectorAll(selector + " summary")).find(el =>
      el.textContent.includes("PostgreSQL")
    );
    row.focus();
  }, reportSelector);
  await motionSample(page, captures, motion, "disclosure", ".evidence-disclosure", "::details-content");
  await page.keyboard.press("Enter");
  await page.waitForSelector("details[open] dd");
  await temporalFrame(page, captures, ".evidence-disclosure[open]", "disclosure");
  const excerpts = await page.$$eval("details[open] dd", els => els.map(el => el.textContent));
  assert.deepEqual(excerpts, ["Required: PostgreSQL and TypeScript.", "Built a reporting service with Postgres."]);
  await page.screenshot({ path: join(captures, "lab-mobile.png"), fullPage: true });
  await page.setViewport({ width: 1280, height: 840 });
  await page.screenshot({ path: join(captures, "lab-desktop.png"), fullPage: true });
  assert.equal(providerCalls, 0);
  assert.equal(dataRequests, beforeLab);
  assert.deepEqual(errors, []);
  console.log(
    "PASS public demo, mobile overflow, keyboard evidence, recovery from omitted requirement, zero provider calls"
  );

  async function login(role, path, loginPassword = "Synthetic-Test-Password-42") {
    await page.goto(origin + "/login?next=" + encodeURIComponent(path));
    await page.type("#email", role + "@careeros.example");
    await page.type("#password", loginPassword);
    await page.locator("button[type=submit]").click();
    await page.waitForFunction((expected) => location.pathname === expected, {}, path);
  }
  async function clickButton(label, selector = "button") {
    const handle = await page.waitForFunction(
      (name, query) =>
        Array.from(document.querySelectorAll(query)).find(
          (el) => el.innerText.trim() === name && !el.disabled && el.getClientRects().length
        ),
      {},
      label,
      selector
    );
    await handle.asElement().click();
    await handle.dispose();
  }
  async function clearTextField(selector) {
    await page.locator(selector).click();
    await page.$eval(selector, field => field.select());
    await page.keyboard.press("Backspace");
  }
  async function downloadResume(filename) {
    const folder = await mkdtemp(join(tmp, "download-"));
    const file = join(folder, filename);
    await page.browserContext().setDownloadBehavior({ policy: "allow", downloadPath: folder });
    await clickButton("Download");
    await eventually(async () => {
      try {
        const pdf = await readFile(file);
        return pdf.subarray(0, 5).toString() === "%PDF-" && pdf.subarray(-24).includes("%%EOF");
      } catch (error) {
        if (error.code === "ENOENT") return false;
        throw error;
      }
    });
    await cp(file, join(captures, filename));
  }
  async function followEvidenceLink(selector) {
    // Streamed route content can already exist in a hidden Suspense container.
    await page.waitForSelector(selector, { visible: true });
    await page.waitForFunction(query => {
      const link = document.querySelector(query);
      if (!link?.getClientRects().length) return false;
      link.scrollIntoView({ block: "nearest" });
      link.focus();
      return document.activeElement === link;
    }, {}, selector);
    await page.keyboard.press("Enter");
  }
  const axe = resolve(root, "node_modules/axe-core/axe.min.js");
  const accessibility = [];
  async function auditScreen(label, path) {
    if (path) {
      await page.goto(origin + path);
      assert.equal(new URL(page.url()).pathname, path);
    }
    await page.waitForSelector("h1", { visible: true });
    await page.waitForFunction(() => !document.querySelector('main .animate-pulse') && document.querySelectorAll("h1").length === 1);
    await pause(200);
    const wide = [];
    for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await page.setViewport({ width, height: 900 });
      if (width === 390 || width === 1440) await captureRoute(page, captures, label, width);
      if (await page.evaluate(() => [document.documentElement, document.querySelector("#workspace-content")]
        .filter(Boolean).some(el => el.scrollWidth > el.clientWidth + 1))) wide.push(width);
    }
    await page.setViewport({ width: 390, height: 844 });
    if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ path: axe });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const result = await page.evaluate(async () => (await window.axe.run({
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    })).violations.map(rule => ({ id: rule.id, nodes: rule.nodes.map(node => node.target.join(" ")) })));
    accessibility.push({ label, wide, violations: result });
    if (wide.length || result.length) console.log("Accessibility finding: " + JSON.stringify(accessibility.at(-1)));
    return result;
  }
  async function apply(resumeId) {
    await clickButton("Apply");
    await page.waitForSelector("[role=dialog]");
    if (resumeId) await page.click('[role=dialog] input[value="' + resumeId + '"]');
    await clickButton("Apply", "[role=dialog] button");
    await page.waitForFunction(() => document.body?.innerText.includes("Application submitted."));
  }
  async function checkButtonContrast(selector) {
    const ratio = await page.$eval(selector, el => {
      function luminance(rgb) {
        const channels = rgb.match(/[\d.]+/g).slice(0, 3).map(n => {
          const channel = Number(n) / 255;
          return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
        });
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
      }
      const style = getComputedStyle(el);
      const a = luminance(style.color);
      const b = luminance(style.backgroundColor);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
    assert.ok(ratio >= 4.5, `Button contrast was ${ratio} for ${selector}`);
  }
  await auditScreen("Engineering Lab");
  await auditScreen("Landing", "/");
  assert.equal(await page.$$eval('main article [role=img][aria-label*="Abdullah"]', cards =>
    cards.filter(card => card.querySelector("h4")?.textContent === "Abdullah").length), 2);
  const createAccount = 'section[aria-labelledby="signup-heading"] a[href="/register"]';
  await checkButtonContrast(createAccount);
  await Promise.all([page.waitForNavigation(), page.click(createAccount)]);
  await page.waitForSelector("#confirm-password");
  await auditScreen("Registration");
  await page.type("#email", "new-member@careeros.example");
  await page.type("#password", "Synthetic-Test-Password-42");
  await page.type("#confirm-password", "Synthetic-Test-Password-42");
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => document.body?.innerText.includes("Check your email"));
  await eventually(() => inbox.messages.length > 0);
  const signupMail = inbox.messages.at(-1).replace(/=\n/g, "").replaceAll("=3D", "=").replaceAll("&amp;", "&");
  const signupLink = new URL(signupMail.match(/href="([^"]+)"/i)[1]);
  assert.equal(signupLink.origin, api);
  assert.equal(signupLink.searchParams.get("redirect_to"), origin + "/auth/confirm");
  await page.goto(signupLink.href);
  await page.waitForFunction(() => location.pathname === "/login" && document.body?.innerText.includes("Email confirmed."));
  await page.goto(origin + "/dashboard/candidate");
  await page.waitForFunction(() => location.pathname === "/login");
  await login("new-member", "/dashboard/candidate");
  await page.goto(origin + "/dashboard");
  assert.equal(new URL(page.url()).pathname, "/dashboard/candidate");
  assert.equal(await page.$$eval("main button", els => els.some(el => el.textContent.trim() === "Apply")), false);
  await page.goto(origin + "/dashboard/candidate/jobs");
  await page.waitForSelector("article");
  await clickButton("Create resume");
  await page.waitForFunction(() => location.pathname.endsWith("/resume"));
  await page.goto(origin + "/dashboard/candidate/applications");
  await page.waitForSelector("main h2");
  await captureRoute(page, captures, "empty-applications", 390);
  await page.browserContext().deleteCookie(...(await page.browserContext().cookies()));
  await registerEmployer({page,origin,api,clickButton,inbox,eventually,login});
  await page.browserContext().deleteCookie(...(await page.browserContext().cookies()));
  await page.goto(signupLink.href);
  await page.waitForFunction(() => location.pathname === "/login" && document.body?.innerText.includes("could not be verified"));
  console.log("PASS registration email, confirmation, explicit sign-in and used link");
  await page.goto(origin + "/login?next=/dashboard/candidate/jobs");
  await auditScreen("Login");
  await page.type("#email", "older@careeros.example");
  await page.type("#password", "wrong-synthetic-password");
  expectingInvalidPassword = true;
  await page.click("button[type=submit]");
  await page.waitForFunction(() => document.querySelector('[role="alert"]')?.textContent.includes("Email or password is incorrect."));
  assert.ok(await page.$eval("button[type=submit]", el => !el.disabled));
  assert.deepEqual(errors, []);
  expectingInvalidPassword = false;
  console.log("PASS readable signup link, registration navigation and inline invalid-password feedback");

  // A password manager can replace both inputs without sending React a change event.
  await page.$eval("#email", el => { el.value = "candidate@careeros.example"; });
  await page.$eval("#password", el => { el.value = "Synthetic-Test-Password-42"; });
  await page.click("button[type=submit]");
  await page.waitForFunction(() => location.pathname === "/dashboard/candidate/jobs");
  await auditScreen("Candidate job board");
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  const navigation = 'button[aria-label="Open navigation menu"]';
  await page.focus(navigation);
  await page.keyboard.press("Enter");
  await page.waitForSelector('[role="dialog"] nav');
  assert.equal(await page.$eval('[role="dialog"]', el => el.contains(document.activeElement)), true);
  assert.ok(await page.$eval('[role="dialog"]', el => parseFloat(getComputedStyle(el).animationDuration) < 0.01));
  for (let i = 0; i < 8; i++) await page.keyboard.press("Tab");
  assert.equal(await page.$eval('[role="dialog"]', el => el.contains(document.activeElement)), true);
  await page.keyboard.press("Escape");
  await page.waitForSelector('[role="dialog"]', { hidden: true });
  await page.waitForFunction(selector => document.activeElement.matches(selector), {}, navigation);
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
  console.log("PASS mobile drawer focus containment, Escape, focus restoration and reduced motion");
  console.log("PASS sign-in retry uses autofilled credentials and reaches the requested workspace");
  await motionSample(page, captures, motion, "button", "article button.motion-button");
  await motionSample(page, captures, motion, "filter", "select.motion-field");
  await motionSample(page, captures, motion, "route", ".motion-page");
  await page.click(navigation);
  await temporalFrame(page, captures, ".motion-drawer", "drawer");
  await motionSample(page, captures, motion, "drawer", ".motion-drawer");
  await page.keyboard.press("Escape");
  await page.waitForSelector('[role=dialog]', { hidden: true });
  await apply();
  await page.screenshot({ path: join(captures, "receipt-provider-busy.jpg"), quality: 75 });
  const { id } = (await db.query("select id from applications limit 1")).rows[0];
  const state = async () =>
    (await db.query("select state from careeros_private.scoring_jobs where application_id=$1", [id])).rows[0]
      .state;
  await eventually(async () => providerCalls === 1);
  assert.equal(await state(), "processing", "confirmation arrived while the provider was still blocked");
  releaseOutage();
  await eventually(async () => (await state()) === "retry_wait");
  await page.reload();
  await page.locator('a[href^="/dashboard/candidate/applications/' + id + '/evidence"]').click();
  await page.waitForFunction(() => document.body?.innerText.includes("another scheduled attempt"));
  assert.equal(await page.$eval("main a", el => el.textContent.trim()), "Back to job board");
  await clickButton("Check now");
  await page.waitForFunction(() => document.body?.innerText.includes("Checked just now"));
  const statusPath = "/api/applications/scoring-status?ids=";
  const readStatuses = (ids) => page.evaluate(async (path) => {
    const res = await fetch(path);
    return { status: res.status, cache: res.headers.get("cache-control"), body: await res.json() };
  }, statusPath + encodeURIComponent(ids.join(",")));
  assert.deepEqual(await readStatuses([id, id, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"]), {
    status: 200,
    cache: "no-store",
    body: { statuses: { [id]: { state: "retry_wait", errorCode: null, matchScore: null } } },
  });
  const sessionCookie = (await page.browserContext().cookies()).map(({ name, value }) => `${name}=${value}`).join("; ");
  assert.equal((await fetch(origin + statusPath + "invalid", { headers: { Cookie: sessionCookie } })).status, 400);
  assert.equal((await fetch(origin + statusPath + id)).status, 401);
  await page.screenshot({ path: join(captures, "evidence-retry-mobile.png"), fullPage: true });
  assert.equal(providerCalls, 1);
  const endpoint = origin + "/api/internal/scoring/retry";
  assert.equal((await fetch(endpoint, { method: "POST" })).status, 401);
  assert.deepEqual(
    await (
      await fetch(endpoint, { method: "POST", headers: { Authorization: "Bearer " + cronSecret } })
    ).json(),
    { committed: 0 }
  );
  fail = false;
  await db.query("update careeros_private.scoring_jobs set available_at=now() where application_id=$1", [id]);
  assert.deepEqual(
    await (
      await fetch(endpoint, { method: "POST", headers: { Authorization: "Bearer " + cronSecret } })
    ).json(),
    { committed: 1 }
  );
  assert.equal(await state(), "scored");
  assert.equal(liveProviderCalls, process.env.CAREEROS_TEST_LIVE_GROQ_KEY ? 1 : 0);
  assert.deepEqual((await readStatuses([id])).body.statuses[id], { state: "scored", errorCode: null, matchScore: 25 });
  await page.waitForFunction(() => document.body?.innerText.includes("100%"));
  const completedPollCount = scoringStatusRequests;
  await pause(1400);
  assert.equal(scoringStatusRequests, completedPollCount, "terminal evidence stops polling");
  await auditScreen("Candidate match evidence");
  await page.screenshot({ path: join(captures, "evidence-scored-mobile.png"), fullPage: true });
  await page.setViewport({ width: 1440, height: 900 });
  assert.equal(await page.$eval(reportSelector, el => el.getBoundingClientRect().width), 1120);
  assert.ok(await page.$eval("main", el => el.innerText.includes("Submitted resume · Submission v1")));
  await page.screenshot({ path: join(captures, "evidence-scored-desktop.png"), fullPage: true });
  console.log("PASS retry publishes the atomic score through the status API and updates the open evidence page");
  await page.goto(origin + "/dashboard/candidate");
  await auditScreen("Candidate dashboard");
  await page.waitForSelector('a[href^="/dashboard/candidate/applications/' + id + '/evidence"]', { visible: true });
  await checkButtonContrast('a[href="/dashboard/candidate/resume"]:has(svg.lucide-sparkles)');
  const releasePositive = holdCompletion();
  await apply();
  await page.screenshot({path:join(captures,"positive-pending.jpg"),quality:78});
  releasePositive();
  await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.innerText.includes("100%"));
  await page.screenshot({ path: join(captures, "application-receipt-positive.png") });
  await eventually(async () => (await db.query("select count(*)::int n from applications")).rows[0].n === 2);
  await page.goto(origin + "/dashboard/candidate/applications");
  await auditScreen("Candidate applications");
  await page.locator('button[aria-label="Application actions"]').click();
  await clickButton("Withdraw application");
  await clickButton("Withdraw application", "[role=dialog] button");
  await eventually(
    async () =>
      (await db.query("select count(*)::int n from applications where status='withdrawn'")).rows[0].n === 1
  );
  const prior = (await db.query("select a.id, a.job_id, s.resume_snapshot from applications a join careeros_private.scoring_jobs s on s.application_id=a.id where a.status='withdrawn'")).rows[0];
  const otherResume = (await db.query("insert into resumes(profile_id,title,summary) values($1,'Alternate submission','A different submitted document') returning id", [who])).rows[0].id;
  await page.goto(origin + "/dashboard/candidate/jobs");
  await apply(otherResume);
  await eventually(async () => (await db.query("select count(*)::int n from applications")).rows[0].n === 3);
  assert.deepEqual((await db.query("select resume_snapshot from careeros_private.scoring_jobs where application_id=$1", [prior.id])).rows[0].resume_snapshot, prior.resume_snapshot);
  assert.equal((await db.query("select s.resume_snapshot->>'title' title from applications a join careeros_private.scoring_jobs s on s.application_id=a.id where a.job_id=$1 and a.resume_id=$2", [prior.job_id, otherResume])).rows[0].title, "Alternate submission");
  await db.query("update resumes set title='Modified later',summary='Different project' where id=$1", [
    resume,
  ]);
  await db.query("update resume_skills set skill='Redis' where resume_id=$1", [resume]);
  const [record] = (
    await db.query(
      "select resume_snapshot,job_snapshot,report from careeros_private.scoring_jobs where application_id=$1",
      [id]
    )
  ).rows;
  const { model, promptVersion, proposal, ...persisted } = record.report;
  const { evaluateEvidence } = requireTS("../../src/lib/scoring/job-relevance.ts", import.meta.url);
  assert.ok(model && promptVersion);
  assert.deepEqual(
    evaluateEvidence(record.resume_snapshot, record.job_snapshot.description, proposal),
    persisted
  );
  await page.browserContext().deleteCookie(...(await page.browserContext().cookies()));
  await login("employer", "/dashboard/employer/candidates");
  await auditScreen("Employer candidates");
  await page.locator('[aria-label="Search candidates"]').fill("absent fixture name");
  await page.waitForFunction(() => document.body?.innerText.includes("No matching candidates"));
  await clickButton("Clear filters");
  await page.select('[aria-label="Filter candidates by status"]',"withdrawn");
  await page.waitForFunction(() => location.search.includes("withdrawn"));
  const ownedRole = await page.$eval('[aria-label="Filter by job"]', el => el.options[1].value);
  await page.select('[aria-label="Filter by job"]',ownedRole);
  await page.waitForFunction(expected => {
    const filters = new URLSearchParams(location.search);
    return filters.get("job") === expected && filters.get("status") === "withdrawn" && !filters.has("q");
  }, {}, ownedRole);
  await page.goto(origin + "/dashboard/employer/candidates");
  await page.waitForFunction(() => document.body?.innerText.includes("Submission v1"));
  assert.ok(!(await page.$eval("body", (el) => el.innerText)).includes("Modified later"));
  const active = (
    await db.query("select id from applications where status='applied' order by created_at limit 1")
  ).rows[0].id;
  await page.goto(origin + "/dashboard/employer/candidates/" + active);
  await page.waitForFunction(() => document.body?.innerText.includes("Submission v1"));
  await auditScreen("Employer applicant review");
  await page.select("#application-status", "reviewing");
  await eventually(
    async () =>
      (await db.query("select status from applications where id=$1", [active])).rows[0].status === "reviewing"
  );
  // A candidate withdraws after review opened. The server must reject the stale stage action.
  await db.query("update applications set status='withdrawn' where id=$1", [active]);
  await page.select("#application-status", "interview");
  await page.waitForFunction(() => document.querySelector('main [role=alert]')?.textContent.toLowerCase().includes("withdraw"));
  assert.equal((await db.query("select status from applications where id=$1",[active])).rows[0].status,"withdrawn");
  await page.goto(origin + "/dashboard/employer/candidates/" + active + "/resume");
  await page.waitForFunction(() => document.body?.innerText.includes("Original project description"));
  await auditScreen("Employer submitted résumé");
  await page.screenshot({ path: join(captures, "employer-resume-mobile.png"), fullPage: true });
  await downloadResume("Submission v1.pdf");
  assert.ok(
    !(
      await page
        .locator("body")
        .map((el) => el.innerText)
        .wait()
    ).includes("Modified later")
  );
  console.log(
    "PASS candidate login, both submissions, authenticated retry, withdrawal, reapplication, employer status and immutable resume"
  );
  const legacy = (
    await db.query(
      `with old_job as (insert into jobs(profile_id,title,company) values ($1,'Archived role','Fixture Studio') returning id)
    insert into applications(job_id,profile_id,resume_id,match_score) select id,$2,$3,16.8 from old_job returning id`,
      [owner, who, resume]
    )
  ).rows[0].id;
  // Exercise the deployed older read API in the disposable database.
  await db.query("alter function public.read_application_scoring_states(uuid[]) rename to fixture_batch_read; notify pgrst, 'reload schema'");
  await eventually(async () => {
    const response = await fetch(api + "/rest/v1/rpc/read_application_scoring_states", {
      method: "POST", headers: { "content-type": "application/json", Authorization: "Bearer " + anon },
      body: JSON.stringify({ p_application_ids: [legacy] }),
    });
    return (await response.json()).code === "PGRST202";
  });
  assert.deepEqual((await readStatuses([legacy])).body.statuses[legacy], { state: "legacy", errorCode: null, matchScore: 16.8 });
  await page.goto(origin + "/dashboard/employer/candidates");
  await page.waitForFunction(() =>
    document.body?.innerText.includes("Current linked resume · Modified later")
  );
  await page.goto(origin + "/dashboard/employer/candidates/" + legacy);
  await page.waitForFunction(() => document.body?.innerText.includes("no saved resume snapshot"));
  await page.goto(origin + "/dashboard/employer/candidates/" + legacy + "/resume");
  await page.waitForFunction(() => document.body?.innerText.includes("No submitted snapshot was recorded."));
  console.log("PASS historical application labels the current linked resume in list, review and preview");
  const withdrawn = (await db.query("select id from applications where status='withdrawn'")).rows[0].id;
  await page.goto(origin + "/dashboard/employer/candidates/" + withdrawn);
  assert.deepEqual(await page.$eval("#application-status", el => ({ value: el.value, disabled: el.disabled })), {
    value: "withdrawn",
    disabled: true,
  });
  await auditScreen("Employer dashboard", "/dashboard/employer");
  await auditScreen("Employer jobs", "/dashboard/employer/jobs");
  await auditScreen("Employer new job", "/dashboard/employer/jobs/new");
  await page.locator("#title").fill("Synthetic job for management");
  await page.locator("#company").fill("Fixture Studio");
  await page.locator("#compensation").fill("₹15,000 per month");
  await page.select("#employment_type", "full_time");
  await page.locator("#description").fill("Required: PostgreSQL");
  assert.equal(await page.$eval("form", form => form.checkValidity()), true);
  await clickButton("Post job");
  await eventually(async () => (await db.query("select id from jobs where title='Synthetic job for management' and profile_id=$1", [owner])).rowCount === 1);
  await page.waitForFunction(() => location.pathname === "/dashboard/employer/jobs");
  const savedJob = (await db.query("select id from jobs where title='Synthetic job for management' and profile_id=$1", [owner])).rows[0].id;
  const jobMenu = 'button[aria-label="More actions for Synthetic job for management"]';
  await page.waitForSelector(jobMenu);
  assert.ok(await page.$eval("main",el=>el.innerText.includes("₹15,000 per month")));
  await page.focus(jobMenu);
  await page.keyboard.press("Enter");
  await page.waitForSelector('[role="menu"]');
  await motionSample(page, captures, motion, "menu", '[role="menu"]');
  await page.keyboard.press("Escape");
  await page.waitForSelector('[role="menu"]', { hidden: true });
  await page.waitForFunction(selector => document.activeElement.matches(selector), {}, jobMenu);
  await auditScreen("Employer edit job", "/dashboard/employer/jobs/" + savedJob + "/edit");
  assert.equal(await page.$eval("#compensation", el => el.value), "₹15,000 per month");
  await page.locator("#compensation").fill("₹18,000 per month");
  await page.locator("#location").fill("Remote");
  await clickButton("Save changes");
  await page.waitForFunction(() => location.pathname === "/dashboard/employer/jobs");
  assert.deepEqual((await db.query("select location, employment_type, compensation from jobs where id=$1", [savedJob])).rows, [
    { location: "Remote", employment_type: "full_time", compensation: "₹18,000 per month" },
  ]);
  await page.locator(jobMenu).click();
  await clickButton("Delete job");
  await clickButton("Delete job", '[role="dialog"] button');
  await eventually(async () => (await db.query("select id from jobs where id=$1", [savedJob])).rowCount === 0);
  await auditScreen("Employer settings", "/dashboard/employer/settings");
  await page.type("#organization-name", "Synthetic Hiring");
  await clickButton("Save changes");
  await eventually(async () => (await db.query("select organization_name from profiles where id=$1", [owner])).rows[0].organization_name === "Synthetic Hiring");
  await clickButton("Sign out");
  await page.waitForFunction(() => location.pathname === "/");
  assert.equal((await fetch(origin + statusPath + id)).status, 401);
  await login("other-employer", "/dashboard/employer/candidates");
  assert.deepEqual((await readStatuses([id])).body, { statuses: {} });
  await page.goto(origin + "/dashboard/employer/candidates/" + id + "/resume");
  await page.waitForFunction(() => location.pathname === "/dashboard/employer/candidates");
  await page.browserContext().deleteCookie(...(await page.browserContext().cookies()));
  await login("other-candidate", "/dashboard/candidate");
  assert.deepEqual((await readStatuses([id])).body, { statuses: {} });
  await page.goto(origin + "/dashboard/employer/jobs");
  await page.waitForFunction(() => location.pathname === "/dashboard/candidate");
  const privateEvidence = await fetch(origin + "/dashboard/candidate/applications/" + id + "/evidence", {headers:{Cookie:(await page.browserContext().cookies()).map(c=>c.name+"="+c.value).join("; ")}});
  const denial = await privateEvidence.text();
  assert.ok(denial.includes("Page not found") && !denial.includes("Original project description"));
  console.log("PASS withdrawn selector, job create/edit/delete, employer settings, logout and cross-account API/URL boundaries");
  assert.deepEqual(errors, []);
  await page.browserContext().deleteCookie(...(await page.browserContext().cookies()));
  await login("candidate", "/dashboard/candidate/resume");
  await page.goto(origin + "/dashboard/candidate/applications/" + legacy + "/evidence");
  await page.waitForFunction(() => /Archived role[\s\S]*Historical match score[\s\S]*67%/.test(document.querySelector("main")?.innerText));
  await page.screenshot({ path: join(captures, "evidence-historical.png"), fullPage: true });
  // The remaining scenarios exercise the fully migrated schema.
  await db.query("alter function public.fixture_batch_read(uuid[]) rename to read_application_scoring_states; notify pgrst, 'reload schema'");
  await eventually(async () => {
    const result = await fetch(api + "/rest/v1/rpc/read_application_scoring_states", {
      method: "POST", headers: { "content-type": "application/json", Authorization: "Bearer " + anon },
      body: JSON.stringify({ p_application_ids: [legacy] }),
    });
    return (await result.json()).code === "42501";
  });
  await page.goto(origin + "/dashboard/candidate/resume");
  await auditScreen("Candidate résumé collection");
  await clickButton("+ New resume");
  await page.type('input[placeholder="Frontend Developer"]', "New application resume");
  await clickButton("Create resume");
  await page.waitForFunction(() => new URL(location.href).searchParams.has("resume"));
  const newResume = new URL(page.url()).searchParams.get("resume");
  await auditScreen("Candidate résumé editor");
  await page.setViewport({ width: 1024, height: 900 });
  assert.ok(await page.evaluate(() =>
    document.getElementById("document-preview").getBoundingClientRect().left >=
    document.querySelector('nav[aria-label="Resume sections"]').getBoundingClientRect().right));
  await page.setViewport({ width: 1440, height: 900 });
  await clickButton("Add Project");
  const projectName = "QuickBlog — AI-Powered Blogging Platform";
  await page.locator("#project-0-title").fill(projectName);
  await page.locator("#project-0-technologies").fill("React.js · Node.js · Express.js · MongoDB · JWT · Gemini API · ImageKit");
  const previewTitle = await page.waitForFunction(name => Array.from(document.querySelectorAll("div")).find(el =>
    !el.childElementCount && el.textContent === name && el.getBoundingClientRect().width > 0), {}, projectName);
  assert.ok(await previewTitle.evaluate(el => el.getBoundingClientRect().width > 200 && el.getBoundingClientRect().height < 60));
  await previewTitle.evaluate(el => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: join(captures, "resume-project-preview.png") });
  const section = { heading: "Certifications", body: "Database design certificate\nOpen source contributor award" };
  const lastHeading = () => page.$eval("#document-preview section:last-child h2", el => el.textContent);
  await page.locator("#additional-heading").fill(section.heading);
  assert.equal(await lastHeading(), "Projects");
  await page.locator("#additional-body").fill(section.body);
  assert.equal(await lastHeading(), section.heading);
  assert.equal(await page.$eval("#document-preview section:last-child p", el => el.innerText), section.body);
  await clearTextField("#additional-heading");
  assert.equal(await lastHeading(), "Additional information");
  await page.locator("#additional-heading").fill(section.heading);
  await clickButton("Add Degree");
  await page.locator("#education-0-degree").fill("B.Tech");
  await page.locator("#education-0-institution").fill("Example Institute");
  await page.locator("#education-0-grade").fill("8.0");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.setViewport({width:390,height:640});
  await page.click('a[href="#document-preview"]');
  await page.waitForFunction(() => document.activeElement.id === "document-preview");
  await page.click('a[href="#resume-toolbar"]');
  await page.waitForFunction(() => document.activeElement.id === "resume-toolbar");
  const summaryInput = '[aria-label="Professional summary"]';
  await page.type(summaryInput, "Synthetic project summary");
  await clickButton("Enhance with AI");
  await clickButton("Dismiss");
  assert.equal(await page.$eval(summaryInput, el => el.value), "Synthetic project summary");
  await clickButton("Enhance with AI");
  await clickButton("Apply", "#resume-summary button");
  assert.equal(await page.$eval(summaryInput, el => el.value), "Documented a synthetic project.");
  await page.locator(summaryInput).fill("Synthetic project summary");
  await page.type('[aria-label="Add a skill"]', "SQL");
  await page.keyboard.press("Enter");
  await clickButton("Save");
  await eventually(async () => (await db.query(
    "select r.summary, s.skill from resumes r join resume_skills s on s.resume_id=r.id where r.id=$1",
    [newResume],
  )).rows.some(row => row.summary === "Synthetic project summary" && row.skill === "SQL"));
  await page.waitForFunction(() => document.querySelector('form [role=status]')?.textContent === 'Saved');
  await motionSample(page, captures, motion, "save", 'form [role="status"]');
  await page.reload();
  await page.waitForSelector("#additional-body");
  assert.equal(await page.$eval("#additional-heading", el => el.value), section.heading);
  assert.equal(await page.$eval("#additional-body", el => el.value), section.body);
  assert.ok((await page.$eval("#document-preview", el => el.innerText)).includes("Grade: 8.0"));
  // Add enough genuine, owned versions to exceed a short viewport.
  await db.query("insert into resumes(profile_id,title,updated_at) select $1, 'Fixture version '||n, now()-interval '1 day' from generate_series(1,13) n", [who]);
  const longDescription = Array.from({length:8}, (_,i) => "Paragraph " + (i+1) + ". " + "Complete posting text. ".repeat(8)).join("\n\n");
  const longId = (await db.query("insert into jobs(profile_id,title,company,description) values ($1,'Long posting','Fixture Studio',$2) returning id", [owner,longDescription])).rows[0].id;
  await page.goto(origin + "/dashboard/candidate/jobs?q=Long+posting");
  await clickButton("View details");
  assert.equal(await page.$eval("#posting-" + longId, el => el.textContent), longDescription);
  await clickButton("Apply");
  await page.waitForSelector(".dialog-body input:checked");
  assert.ok(await page.$$eval(".dialog-body input[type=radio]", els => els.length >= 13));
  await motionSample(page, captures, motion, "dialog", ".motion-dialog-content");
  // Swipe inside the native scroller while the dialog header and footer stay anchored.
  const touch = await page.createCDPSession();
  const swipe = await page.$eval(".dialog-body", el => {
    const rect = el.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height * .8, distance: rect.height * .5 };
  });
  await touch.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await page.touchscreen.touchStart(swipe.x, swipe.y);
  for (let step = 1; step <= 6; step++) {
    await page.touchscreen.touchMove(swipe.x, swipe.y - swipe.distance * step / 6);
    await pause(20);
  }
  await page.touchscreen.touchEnd();
  await page.waitForFunction(() => document.querySelector(".dialog-body").scrollTop > 0);
  await touch.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await touch.detach();
  await page.focus(".dialog-body input[type=radio]:last-of-type");
  await page.keyboard.press("ArrowDown");
  assert.ok(await page.$$eval('[role=dialog] button', els => els.every(el => el.getBoundingClientRect().bottom <= innerHeight && el.getBoundingClientRect().top >= 0)));
  await settleOverlay(page, ".motion-dialog-content");
  await page.screenshot({path:join(captures,"short-resume-picker.jpg"),quality:78});
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement?.textContent.trim() === "Apply");
  // The employer closes this synthetic posting while its picker is open.
  await clickButton("Apply");
  await db.query("delete from jobs where id=$1", [longId]);
  await clickButton("Apply", "[role=dialog] button");
  await page.waitForSelector("[role=dialog] [role=alert]");
  assert.equal(await page.$eval("[role=dialog]", el => el.innerText.includes("Application submitted.")), false);
  assert.equal((await db.query("select count(*)::int n from applications where job_id=$1", [longId])).rows[0].n, 0);
  await clickButton("Cancel", "[role=dialog] button");
  await db.query("insert into jobs(profile_id,title,company,compensation,description) values ($1,'Fresh role','Fixture Studio','₹15,000 per month','Work with the engineering team to develop, test, debug, and maintain production software applications.')", [owner]);
  await page.goto(origin + "/dashboard/candidate/jobs?q=Fresh");
  await page.waitForFunction(() => document.querySelector("main")?.innerText.includes("₹15,000 per month"));
  await clickButton("Apply");
  await page.click('[role=dialog] input[value="' + newResume + '"]');
  const releaseZero = holdCompletion();
  await page.screenshot({path:join(captures,"zero-picker.jpg"),quality:78});
  await clickButton("Apply", "[role=dialog] button");
  await page.waitForFunction(() => document.body?.innerText.includes("Application submitted."));
  await page.screenshot({path:join(captures,"zero-pending.jpg"),quality:78});
  releaseZero();
  await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.innerText.includes("0%"));
  await motionSample(page, captures, motion, "receipt", ".motion-score-complete");
  await page.screenshot({ path: join(captures, "application-match-receipt.png") });
  await clickButton("Done", "[role=dialog] button");
  const snapshot = await db.query("select s.resume_snapshot->>'title' as title, s.resume_snapshot->'customSection' as section from applications a join careeros_private.scoring_jobs s on a.id=s.application_id where a.resume_id=$1", [newResume]);
  assert.deepEqual(snapshot.rows, [{ title: "New application resume", section }]);
  await page.goto(origin + "/dashboard/candidate/applications");
  const freshId = (await db.query("select id from applications where resume_id=$1", [newResume])).rows[0].id;
  await followEvidenceLink('#application-' + freshId + ' a');
  await page.waitForFunction(() => document.body?.innerText.includes("0 of 5 requirements supported"));
  assert.deepEqual((await readStatuses([freshId])).body.statuses[freshId], { state: "scored", errorCode: null, matchScore: 0 });
  await page.setViewport({width:320,height:640});
  const requirement = await page.waitForFunction(() => [...document.querySelectorAll(".evidence-disclosure summary")].find(el => el.textContent.includes("debug production software applications")));
  await requirement.asElement().click();
  assert.ok(await page.$eval("details[open] summary", el => el.children[1].getBoundingClientRect().top >= el.children[0].getBoundingClientRect().bottom));
  await page.screenshot({path:join(captures,"evidence-320.jpg"),quality:80});
  await page.waitForFunction(() => document.querySelector("details[open] dd")?.textContent.includes("Work with the engineering team"));
  await page.goto(origin + "/dashboard/candidate/applications");
  // Reproduce an older worker's terminal result for a posting without requirements.
  await db.query("update careeros_private.scoring_jobs set state='failed',claim_token=null,lease_until=null,report=null,error_code='unsupported_description',job_snapshot=jsonb_set(job_snapshot,'{description}',to_jsonb($2::text)) where application_id=$1", [freshId, "We want a good intern"]);
  await followEvidenceLink('#application-' + freshId + ' a');
  await page.waitForFunction(() => document.body?.innerText.includes("no specific requirements") && document.body?.innerText.includes("We want a good intern") && document.body?.innerText.includes("New application resume"));
  // Recreate an earlier failure, then an eligible retry, using only fixture snapshots.
  const skillsPosting = "Required: Javascript, React js, Exress js, Node js, HTML , CSS";
  await db.query("update applications set match_score=null where id=$1", [freshId]);
  await db.query("update careeros_private.scoring_jobs set job_snapshot=jsonb_set(job_snapshot,'{description}',to_jsonb($2::text)) where application_id=$1", [freshId, skillsPosting]);
  await page.goto(origin + "/dashboard/candidate");
  await page.waitForFunction(() => document.body?.innerText.toLowerCase().includes("recalculated match"));
  const recalculatedLink = 'a[href^="/dashboard/candidate/applications/' + freshId + '/evidence"]';
  await followEvidenceLink(recalculatedLink);
  await page.waitForFunction(() => document.body?.innerText.includes("Recalculated match.") && document.body?.innerText.includes("of 6 requirements supported"));
  assert.equal((await readStatuses([freshId])).body.statuses[freshId].state, "failed");
  await db.query("update careeros_private.scoring_jobs set state='retry_wait', available_at=now(), error_code='invalid_response' where application_id=$1", [freshId]);
  // Accelerate browser scheduling only. Exercise the actual 30 authorized reads and worker claim.
  await page.evaluateOnNewDocument(() => {
    const schedule = window.setTimeout;
    window.setTimeout = (fn, delay, ...args) => schedule(fn, [1200,4000,15000].includes(delay) ? 15 : delay, ...args);
  });
  const beforeExhaustion = scoringStatusRequests;
  await page.reload();
  await page.waitForFunction(() => document.body?.innerText.includes("Automatic checks have paused"));
  assert.equal(scoringStatusRequests - beforeExhaustion, 30);
  await clickButton("Check now");
  await page.waitForFunction(() => document.body?.innerText.includes("of 6 requirements supported") && !document.body?.innerText.includes("Recalculated match."));
  assert.deepEqual((await readStatuses([freshId])).body.statuses[freshId], { state: "scored", errorCode: null, matchScore: 8.3 });
  await page.screenshot({ path: join(captures, "evidence-after-check-now.png") });
  // Exercise an independent worker completing after the browser has exhausted its read budget.
  await db.query("update careeros_private.scoring_jobs set state='retry_wait', available_at=now(), error_code='invalid_response', report=null where application_id=$1", [freshId]);
  await db.query("update applications set match_score=null where id=$1", [freshId]);
  await page.reload();
  await page.waitForFunction(() => document.body?.innerText.includes("Automatic checks have paused"));
  const lateWorker = await fetch(endpoint, { method: "POST", headers: { Authorization: "Bearer " + cronSecret } });
  assert.equal(lateWorker.status, 200);
  assert.ok((await lateWorker.json()).committed >= 1, "A due application must finish");
  assert.deepEqual((await readStatuses([freshId])).body.statuses[freshId], { state: "scored", errorCode: null, matchScore: 8.3 });
  await clickButton("Check now");
  await page.waitForFunction(() => document.body?.innerText.includes("33%") && !document.body?.innerText.includes("Check now"));
  console.log("PASS both eligible retry and late persisted score after the 30-read polling budget");
  await page.goto(origin + "/dashboard/candidate/applications");
  await page.locator('main a[href="/engineering-lab"]').click();
  await page.waitForSelector("#scenario");
  console.log("PASS newly created resume selected, submitted and snapshotted; Applications opens Engineering Lab");
  await page.goto(origin + "/dashboard/candidate/resume?resume=" + newResume);
  await clearTextField("#additional-body");
  await clickButton("Save");
  await page.waitForFunction(() => document.querySelector('form [role=status]')?.textContent === "Saved");
  await page.reload();
  await page.waitForSelector("#additional-body");
  assert.equal(await page.$eval("#additional-heading", el => el.value), section.heading);
  assert.equal(await page.$eval("#additional-body", el => el.value), "");
  assert.equal(await lastHeading(), "Projects");
  await page.browserContext().deleteCookie(...(await page.browserContext().cookies()));
  await login("employer", "/dashboard/employer/candidates/" + freshId + "/resume");
  await page.waitForFunction(heading => [...document.querySelectorAll("main section h2")].at(-1)?.textContent === heading, {}, section.heading);
  assert.equal(await page.$eval("main section:last-child p", el => el.innerText), section.body);
  await downloadResume("New application resume.pdf");
  console.log("PASS optional heading, multiline text, grade, save/reload, clearing and immutable employer PDF");

  await page.browserContext().deleteCookie(...(await page.browserContext().cookies()));
  await page.goto(origin + "/login");
  await page.click('a[href="/reset-password"]');
  await page.waitForFunction(() => location.pathname === "/reset-password");
  await auditScreen("Password reset");
  await page.goto(origin + "/reset-password#error_code=otp_expired");
  await eventually(() => new URL(page.url()).searchParams.get("error") === "expired");
  await page.waitForFunction(() => document.body?.innerText.includes("no longer valid"));
  await page.type("#email", "candidate@careeros.example");
  await clickButton("Send reset link");
  await page.waitForSelector('[role="status"]');
  await eventually(() => inbox.messages.some(mail => mail.includes("type=3Drecovery") || mail.includes("type=recovery") || mail.includes("Reset Your Password")));
  const mail = inbox.messages.at(-1).replace(/=\n/g, "").replaceAll("=3D", "=").replaceAll("&amp;", "&");
  const link = mail.match(/href="([^"]+)"/i)?.[1];
  assert.ok(link && new URL(link).origin === api, "Expected an isolated recovery email link");
  await page.goto(link);
  await page.waitForSelector("#confirm");
  const recoveryURL = page.url();
  const changedPassword = "Changed-Fixture-Password-57";
  async function completeReset() {
    await page.type("#password", changedPassword);
    await page.type("#confirm", changedPassword);
    await clickButton("Update password");
  }
  await completeReset();
  await page.waitForFunction(() => location.pathname === "/login" && document.body?.innerText.includes("Password updated."));
  await page.type("#email", "candidate@careeros.example");
  await page.type("#password", "Synthetic-Test-Password-42");
  expectingInvalidPassword = true;
  await page.click("button[type=submit]");
  await page.waitForFunction(() => document.body?.innerText.includes("Email or password is incorrect."));
  expectingInvalidPassword = false;
  await page.goto(recoveryURL);
  await completeReset();
  await page.waitForFunction(() => document.body?.innerText.includes("invalid or expired"));
  await login("candidate", "/dashboard/candidate", changedPassword);
  console.log("PASS recovery email, one-time password change, rejected replay and sign-in with new password");
  await auditScreen("Candidate settings", "/dashboard/candidate/settings");
  await page.type("#headline", "Synthetic Platform Engineer");
  await clickButton("Save changes");
  await eventually(async () => (await db.query("select headline from profiles where id=$1", [who])).rows[0].headline === "Synthetic Platform Engineer");
  await page.setViewport({width:390,height:640});
  await clickButton("Change password");
  await page.waitForFunction(() => document.activeElement?.id === "current-password");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement?.textContent.trim() === "Change password");
  await clickButton("Change password");
  const settingsPassword = "Settings-Fixture-Password-79";
  assert.ok(await page.$eval('[role=dialog]',el=>el.getBoundingClientRect().bottom <= innerHeight));
  await settleOverlay(page, ".motion-dialog-content");
  await page.screenshot({path:join(captures,"short-password.jpg"),quality:75});
  await page.type("#current-password", changedPassword);
  await page.type("#new-password", settingsPassword);
  await page.type("#confirm-password", settingsPassword);
  await clickButton("Update password");
  await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.innerText.includes("Password updated"));
  await clickButton("Done");
  await page.waitForSelector('[role="dialog"]', { hidden: true });
  await clickButton("Sign out");
  await page.waitForFunction(() => location.pathname === "/");
  await login("candidate", "/dashboard/candidate", settingsPassword);
  const missing = await fetch(origin + "/missing-fixture-route");
  assert.equal(missing.status, 404);
  assert.ok((await missing.text()).includes("Return to workspace"));
  await verifyResumeActions({page,origin,db,who,clickButton,eventually,captures});
  await page.goto(origin + "/dashboard/candidate/jobs?q=unlisted-fixture-query");
  await page.waitForFunction(() => document.body?.innerText.includes("No matching positions"));
  await clickButton("Clear filters");
  await page.waitForSelector("article");
  await page.setViewport({width:640,height:640});
  await page.evaluate(() => {document.documentElement.style.zoom="2";});
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
    document.querySelector("main").scrollWidth <= document.querySelector("main").clientWidth+1));
  await page.evaluate(() => {document.documentElement.style.zoom="";});
  unavailableJobs = true;
  assert.deepEqual(errors,[]);
  await page.goto(origin + "/dashboard/candidate/jobs");
  await page.waitForFunction(() => document.body?.innerText.includes("job board is temporarily unavailable"));
  await page.screenshot({path:join(captures,"job-board-retry.jpg"),quality:75});
  unavailableJobs = false;
  await clickButton("Try again");
  await page.waitForSelector("main article");
  // Production React reports a deliberately failed server render, even when the boundary recovers.
  assert.ok(errors.every(message => /Server Components render|rendering Server Components|Failed to load resource.*500/.test(message)), JSON.stringify(errors));
  errors.length=0;
  console.log("PASS candidate profile and settings password mutation, focus restoration, new sign-in and missing route");
  assert.deepEqual(errors, []);
  console.log("Responsive and accessibility audit: " + JSON.stringify(accessibility));
  assert.ok(accessibility.every(item => !item.wide.length && !item.violations.length), "Responsive/axe findings require review");
  console.log("PASS zero browser errors. Render captures: " + captures);
} catch (error) {
  if (page && !page.isClosed()) {
    console.error(
      "Synthetic browser state",
      new URL(page.url()).pathname,
      errors,
      (await page.$eval("body", (el) => el.innerText).catch(() => "(page navigating)")).slice(0, 2500)
    );
  }
  throw error;
} finally {
  releaseOutage();
  if (browser) await browser.close();
  for (const proc of children.reverse()) if (proc.exitCode === null && !proc.signalCode) proc.kill("SIGTERM");
  inbox.server.close();
  gateway.closeAllConnections();
  gateway.close();
  await db.end();
  await pg.stop();
  await rm(tmp, { recursive: true, force: true });
}
