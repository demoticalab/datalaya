#!/usr/bin/env python3
"""
datalaya_bridge.py — run lab scripts and models for Datalaya, locally or on a lab server.

Datalaya is a single HTML file that does everything in the browser. This bridge is optional: when
Datalaya is pointed at it (Settings → Bridge), a Scripts card and an "Analyse with a model" button
appear in the Text analysis tab. Each script lives in its own folder under scripts/ with a
manifest.yaml saying what it needs, what it produces and which parameters it takes. Datalaya sends
only the columns a manifest declares, keyed by an opaque row id; the bridge runs the script as a
background job and returns the new columns, with provenance (script, version, model, host, time).

Run locally (no token needed on 127.0.0.1):
    pip install fastapi uvicorn httpx pyyaml pandas
    python datalaya_bridge.py                       # → http://127.0.0.1:8000

Run on a lab server (token required; terminate TLS in front of it, e.g. nginx or Caddy):
    DATALAYA_HOST=0.0.0.0 DATALAYA_TOKEN=$(openssl rand -hex 24) python datalaya_bridge.py

Environment:
    DATALAYA_HOST         127.0.0.1      bind address; anything not loopback requires DATALAYA_TOKEN
    DATALAYA_PORT         8000
    DATALAYA_SCRIPTS      ./scripts      folder of script folders (relative to this file)
    DATALAYA_TOKEN        (none)         bearer token Datalaya must send (Settings → Bridge)
    DATALAYA_ORIGINS      *              comma-separated allowed origins; "null" (a page opened from disk) is always added
    DATALAYA_MAX_ROWS     200000         rows per job
    DATALAYA_MAX_BYTES    67108864       request body (64 MiB)
    DATALAYA_RESULT_TTL   3600           seconds a finished job's result is kept if never downloaded
    DATALAYA_JOB_TIMEOUT  3600           seconds a CLI script may run
    DATALAYA_WORKERS      2              jobs run in parallel
    DATALAYA_BACKEND / DATALAYA_MODEL / DATALAYA_API_KEY    model backend for the findings rewrite (/write)

What the bridge never does: log the content of a row, keep a result after it has been downloaded,
or accept a column a manifest did not declare.
"""
import csv, importlib.util, io, ipaddress, json, logging, math, os, re, shlex, socket, subprocess, sys
import tempfile, threading, time, uuid
from concurrent.futures import ThreadPoolExecutor

try:
    import yaml
    from fastapi import FastAPI, HTTPException, Request
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.responses import JSONResponse
except ImportError:
    sys.exit("Missing dependencies. Run:  pip install fastapi uvicorn httpx pyyaml pandas")

VERSION = "1.0"
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)          # scripts can `import datalaya_prep` and other lab modules beside the bridge

def env(name, default=""):
    """DATALAYA_<name>, or the ATALAYA_<name> an installation from before 1.0 may still set."""
    return os.environ.get("DATALAYA_" + name, os.environ.get("ATALAYA_" + name, default))


HOST = env("HOST", "127.0.0.1")
PORT = int(env("PORT", "8000"))
SCRIPTS = os.path.join(HERE, env("SCRIPTS", "scripts"))
TOKEN = env("TOKEN", "")
ORIGINS = [o.strip() for o in env("ORIGINS", "*").split(",") if o.strip()]
MAX_ROWS = int(env("MAX_ROWS", "200000"))
MAX_BYTES = int(env("MAX_BYTES", str(64 * 1024 * 1024)))
RESULT_TTL = int(env("RESULT_TTL", "3600"))
JOB_TIMEOUT = int(env("JOB_TIMEOUT", "3600"))
WORKERS = int(env("WORKERS", "2"))
BACKEND = env("BACKEND", "http://127.0.0.1:11434").rstrip("/")
MODEL = env("MODEL", "llama3.1")
API_KEY = env("API_KEY", "")
MAX_PROMPT = 8000
ROLES = {"text", "author", "time", "views", "id"}
STAMP = {"bridge": "datalaya", "version": VERSION}


def is_loopback(host):
    if host in ("localhost",):
        return True
    try:
        return ipaddress.ip_address(host.strip("[]")).is_loopback
    except ValueError:
        return False


LOOPBACK = is_loopback(HOST)
HOSTNAME = HOST if not LOOPBACK else "127.0.0.1"

# Logging records what ran, never what it ran on.
log = logging.getLogger("datalaya")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")


# ------------------------------------------------------------------ manifests --------------------
PARAM_TYPES = {"int", "float", "enum", "str", "bool"}


def load_manifest(folder):
    """Read and validate one script folder. Returns a dict; invalid ones carry valid=False and a
    sentence saying why, so Datalaya can show the user what is wrong instead of hiding it."""
    path = os.path.join(folder, "manifest.yaml")
    base = {"name": os.path.basename(folder), "valid": False}
    try:
        with open(path, encoding="utf-8") as f:
            m = yaml.safe_load(f) or {}
    except FileNotFoundError:
        return {**base, "error": "No manifest.yaml in this folder."}
    except yaml.YAMLError as e:
        return {**base, "error": f"manifest.yaml is not valid YAML: {str(e).splitlines()[0]}"}
    if not isinstance(m, dict):
        return {**base, "error": "manifest.yaml must be a mapping of keys to values."}
    m = {**m}
    name = str(m.get("name", ""))
    for key in ("name", "title", "version", "adapter"):
        if not m.get(key):
            return {**base, **m, "valid": False, "error": f"The manifest has no '{key}'."}
    if not re.fullmatch(r"[a-z0-9_\-]+", name):
        return {**base, **m, "valid": False, "error": "The name may use only a–z, 0–9, '_' and '-'."}
    if m["adapter"] not in ("function", "cli"):
        return {**base, **m, "valid": False, "error": "The adapter must be 'function' or 'cli'."}
    if m["adapter"] == "function" and not re.fullmatch(r"[\w./-]+\.py:\w+", str(m.get("entry", ""))):
        return {**base, **m, "valid": False, "error": "A function script needs entry: file.py:function."}
    if m["adapter"] == "cli" and not m.get("command"):
        return {**base, **m, "valid": False, "error": "A cli script needs a command with {in} and {out}."}
    if m["adapter"] == "cli" and ("{in}" not in m["command"] or "{out}" not in m["command"]):
        return {**base, **m, "valid": False, "error": "The command must contain both {in} and {out}."}
    for key in ("needs", "produces"):
        v = m.get(key, [])
        if not isinstance(v, list) or not all(isinstance(x, str) and x for x in v):
            return {**base, **m, "valid": False, "error": f"'{key}' must be a list of column names."}
        m[key] = v
    params = m.get("params") or {}
    if not isinstance(params, dict):
        return {**base, **m, "valid": False, "error": "'params' must be a mapping."}
    for pk, spec in params.items():
        if not isinstance(spec, dict) or spec.get("type") not in PARAM_TYPES:
            return {**base, **m, "valid": False,
                    "error": f"Parameter '{pk}' needs a type: one of {', '.join(sorted(PARAM_TYPES))}."}
        if spec["type"] == "enum" and not spec.get("values"):
            return {**base, **m, "valid": False, "error": f"Parameter '{pk}' is an enum with no values."}
    m["params"] = params
    m["valid"] = True
    m["folder"] = folder
    m.setdefault("model", "")
    m.setdefault("description", "")
    m.setdefault("title_es", m["title"])
    m.setdefault("description_es", m["description"])
    return m


def scan():
    if not os.path.isdir(SCRIPTS):
        return []
    out = []
    for d in sorted(os.listdir(SCRIPTS)):
        full = os.path.join(SCRIPTS, d)
        if os.path.isdir(full) and not d.startswith((".", "_")):
            out.append(load_manifest(full))
    return out


def public(m):
    keys = ("name", "title", "title_es", "description", "description_es", "version", "needs", "produces",
            "params", "adapter", "model", "valid", "error", "service")
    return {k: m[k] for k in keys if k in m}


def coerce_params(m, given):
    """Defaults, types and bounds from the manifest. Unknown keys are ignored, out-of-range
    numbers are clamped, and a bad enum value is an error the user can read."""
    out = {}
    given = given or {}
    for pk, spec in m["params"].items():
        v = given.get(pk, spec.get("default"))
        t = spec["type"]
        try:
            if t == "int":
                v = int(v)
            elif t == "float":
                v = float(v)
            elif t == "bool":
                v = v if isinstance(v, bool) else str(v).lower() in ("1", "true", "yes", "on")
            elif t == "str":
                v = "" if v is None else str(v)
        except (TypeError, ValueError):
            raise HTTPException(400, f"Parameter '{pk}' must be a {t}; got {given.get(pk)!r}.")
        if t in ("int", "float"):
            if "min" in spec:
                v = max(v, spec["min"])
            if "max" in spec:
                v = min(v, spec["max"])
        if t == "enum" and v not in spec["values"]:
            raise HTTPException(400, f"Parameter '{pk}' must be one of {', '.join(map(str, spec['values']))}.")
        out[pk] = v
    return out


# ---------------------------------------------------------------------- jobs ---------------------
JOBS = {}
JLOCK = threading.Lock()
POOL = ThreadPoolExecutor(max_workers=WORKERS)


def sweep():
    """Drop finished jobs nobody collected, so results never sit on the server indefinitely."""
    now = time.time()
    with JLOCK:
        for jid in [j for j, v in JOBS.items() if v.get("finished") and now - v["finished"] > RESULT_TTL]:
            JOBS.pop(jid, None)


def iso(t):
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t)) if t else None


def run_function(m, df, params, progress):
    file, fn = m["entry"].split(":")
    spec = importlib.util.spec_from_file_location(f"datalaya_script_{m['name']}", os.path.join(m["folder"], file))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return getattr(mod, fn)(df, params, progress)


def run_cli(m, df, params, progress, job):
    import pandas as pd
    with tempfile.TemporaryDirectory(prefix="datalaya_") as tmp:
        fin, fout = os.path.join(tmp, "in.csv"), os.path.join(tmp, "out.csv")
        df.to_csv(fin, index=False)
        subst = {"in": fin, "out": fout, **{k: str(v) for k, v in params.items()}}
        # split first, then fill placeholders per token: a path or value with spaces stays one argument
        argv = [tok.format(**subst) for tok in shlex.split(m["command"])]
        if argv and argv[0] in ("python", "python3"):
            argv[0] = sys.executable
        proc = subprocess.Popen(argv, cwd=m["folder"], stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                text=True, bufsize=1)
        job["proc"] = proc
        deadline = time.time() + JOB_TIMEOUT
        rx = re.compile(r"^PROGRESS\s+(\d+)\s*/\s*(\d+)\s*(.*)$")
        for line in proc.stdout:
            mm = rx.match(line.strip())
            if mm:
                progress(int(mm.group(1)), int(mm.group(2)), mm.group(3).strip() or "running")
            if time.time() > deadline:
                proc.kill()
                raise RuntimeError(f"The script ran longer than {JOB_TIMEOUT} seconds and was stopped.")
        rc = proc.wait(timeout=max(1, deadline - time.time()))
        err = proc.stderr.read().strip()
        if job.get("cancelled"):
            raise RuntimeError("Cancelled.")
        if rc != 0:
            last = err.splitlines()[-1] if err else f"exit status {rc}"
            raise RuntimeError(f"The script stopped with an error: {last}")
        if not os.path.exists(fout):
            raise RuntimeError("The script finished but wrote no output file.")
        return pd.read_csv(fout, dtype=str, keep_default_na=False)


def execute(jid):
    import pandas as pd
    job = JOBS[jid]
    m = job["manifest"]
    t0 = time.time()

    def progress(done, total, stage="running"):
        if job.get("cancelled"):
            raise RuntimeError("Cancelled.")
        job.update(done=int(done), total=int(total) or job["total"], stage=str(stage)[:80])

    try:
        job.update(status="running", started=t0, stage="starting")
        df = pd.DataFrame(job.pop("rows"))
        df["id"] = df["id"].astype(str)
        out = run_cli(m, df, job["params"], progress, job) if m["adapter"] == "cli" else \
            run_function(m, df, job["params"], progress)
        if "id" not in out.columns:
            raise RuntimeError("The script's output has no 'id' column, so its rows cannot be matched back.")
        keep = [c for c in m["produces"] if c in out.columns]
        missing = [c for c in m["produces"] if c not in out.columns]
        if missing:
            log.warning("job %s: script %s did not produce %s", jid, m["name"], ",".join(missing))
        extra = [c for c in out.columns if c not in keep and c != "id" and c not in job["sent"]]
        if extra:
            log.warning("job %s: dropped %d undeclared column(s)", jid, len(extra))
        res = out[["id"] + keep].copy()
        model = getattr(out, "attrs", {}).get("model") or m.get("model", "")

        def clean(v):
            if v is None or (isinstance(v, float) and math.isnan(v)):
                return ""
            return v.item() if hasattr(v, "item") else v

        job["result"] = {"columns": keep,
                         "rows": [{k: clean(v) for k, v in r.items()} for r in res.to_dict("records")],
                         "provenance": {"script": m["name"], "version": str(m["version"]), "model": model,
                                        "host": HOSTNAME, "started": iso(t0), "finished": iso(time.time())},
                         **STAMP}
        job.update(status="done", done=job["total"], stage="done")
    except Exception as e:
        msg = str(e) or e.__class__.__name__
        job.update(status="failed", error=msg[:400], stage="failed")
        log.info("job %s failed: %s", jid, msg.splitlines()[0][:200])
    finally:
        job["finished"] = time.time()
        log.info("job %s script=%s rows=%d status=%s %.1fs", jid, m["name"], job["total"], job["status"],
                 job["finished"] - t0)


# ----------------------------------------------------------------------- app ---------------------
app = FastAPI(title="Datalaya bridge", version=VERSION)
origins = ORIGINS if ORIGINS == ["*"] else sorted(set(ORIGINS) | {"null"})
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=False,
                   allow_methods=["GET", "POST", "DELETE", "OPTIONS"], allow_headers=["*"])


@app.exception_handler(HTTPException)
async def http_error(request, exc):
    return JSONResponse({"detail": exc.detail, **STAMP}, status_code=exc.status_code)


@app.middleware("http")
async def access_log(request: Request, call_next):
    t0 = time.time()
    resp = await call_next(request)
    if request.method != "OPTIONS" and not request.url.path.startswith("/jobs/"):
        log.info("%s %s %d %.0fms", request.method, request.url.path, resp.status_code, (time.time() - t0) * 1000)
    return resp


def auth(request: Request):
    """The token is required whenever one is configured, and a remote bridge always has one."""
    if not TOKEN:
        return
    h = request.headers.get("authorization", "")
    if h != f"Bearer {TOKEN}":
        raise HTTPException(401, "This bridge needs an access token — set it in Datalaya under Settings → Bridge.")


def find(name):
    for m in scan():
        if m.get("name") == name:
            if not m["valid"]:
                raise HTTPException(400, f"Script '{name}' cannot run: {m['error']}")
            return m
    raise HTTPException(404, f"There is no script called '{name}' on this bridge.")


@app.get("/health")
async def health():
    s = scan()
    return {"ok": True, "host": HOSTNAME, "loopback": LOOPBACK, "scripts": sum(1 for m in s if m["valid"]),
            "token_required": bool(TOKEN), "result_ttl": RESULT_TTL, "max_rows": MAX_ROWS, **STAMP}


@app.get("/scripts")
async def scripts(request: Request):
    auth(request)
    return {"scripts": [public(m) for m in scan()], "max_rows": MAX_ROWS, **STAMP}


@app.post("/run/{name}")
async def run(name: str, request: Request):
    auth(request)
    sweep()
    m = find(name)
    if m.get("service"):
        raise HTTPException(400, f"'{name}' is a service used by Datalaya itself, not a script to run on rows.")
    cl = request.headers.get("content-length")
    if cl and int(cl) > MAX_BYTES:
        raise HTTPException(413, f"The request is {int(cl) / 1e6:.0f} MB; this bridge accepts at most {MAX_BYTES / 1e6:.0f} MB. Filter the data or raise DATALAYA_MAX_BYTES.")
    body = await request.body()
    if len(body) > MAX_BYTES:
        raise HTTPException(413, f"The request is {len(body) / 1e6:.0f} MB; this bridge accepts at most {MAX_BYTES / 1e6:.0f} MB.")
    try:
        payload = json.loads(body or b"{}")
    except json.JSONDecodeError:
        raise HTTPException(400, "The request body is not valid JSON.")
    rows = payload.get("rows")
    if not isinstance(rows, list) or not rows:
        raise HTTPException(400, "The request has no rows to process.")
    if len(rows) > MAX_ROWS:
        raise HTTPException(413, f"{len(rows):,} rows were sent; this bridge accepts at most {MAX_ROWS:,} per job. Filter or sample the data first.")
    keys = set(rows[0].keys()) if isinstance(rows[0], dict) else set()
    if "id" not in keys:
        raise HTTPException(400, "Every row needs an 'id' so results can be matched back.")
    for need in m["needs"]:
        if need not in keys:
            raise HTTPException(400, f"Script '{name}' needs column '{need}' and the request has no such column.")
    allowed = set(m["needs"]) | {"id"}
    undeclared = keys - allowed
    if undeclared:
        raise HTTPException(400, f"The request carries column(s) the manifest of '{name}' does not declare: {', '.join(sorted(undeclared))}. Only declared columns may be sent.")
    params = coerce_params(m, payload.get("params"))
    jid = uuid.uuid4().hex[:16]
    with JLOCK:
        JOBS[jid] = {"status": "queued", "done": 0, "total": len(rows), "stage": "queued", "manifest": m,
                     "params": params, "rows": rows, "sent": allowed, "created": time.time()}
    POOL.submit(execute, jid)
    return {"job": jid, "total": len(rows), **STAMP}


def get_job(jid):
    j = JOBS.get(jid)
    if not j:
        raise HTTPException(404, "No such job — it may have finished and been collected, or expired.")
    return j


@app.get("/jobs/{jid}")
async def job_status(jid: str, request: Request):
    auth(request)
    sweep()
    j = get_job(jid)
    out = {k: j[k] for k in ("status", "done", "total", "stage")}
    if j.get("error"):
        out["error"] = j["error"]
    return {**out, **STAMP}


@app.get("/jobs/{jid}/result")
async def job_result(jid: str, request: Request):
    auth(request)
    j = get_job(jid)
    if j["status"] != "done":
        raise HTTPException(409, f"The job is {j['status']}; its result is not ready.")
    with JLOCK:
        JOBS.pop(jid, None)          # served once, then gone
    return j["result"]


@app.delete("/jobs/{jid}")
async def job_cancel(jid: str, request: Request):
    auth(request)
    j = JOBS.get(jid)
    if j:
        j["cancelled"] = True
        p = j.get("proc")
        if p and p.poll() is None:
            p.kill()
        with JLOCK:
            JOBS.pop(jid, None)
    return {"cancelled": bool(j), **STAMP}


# ------------------------------------------------- findings rewrite (/write) ---------------------
@app.post("/write")
async def write(request: Request):
    """Rewrite a tab's computed findings as prose. Kept at this path so existing Datalaya settings
    keep working; the model call itself lives in scripts/llm_rewrite so it is configured like any
    other script, with a built-in fallback if that folder is absent."""
    auth(request)
    try:
        b = await request.json()
    except Exception:
        raise HTTPException(400, "The request body is not valid JSON.")
    prompt = b.get("prompt") or "\n".join(m.get("content", "") for m in (b.get("messages") or [])
                                           if m.get("role") != "system")
    prompt = (prompt or "").strip()
    if not prompt:
        raise HTTPException(400, "Empty prompt.")
    if len(prompt) > MAX_PROMPT:
        raise HTTPException(413, f"Prompt is {len(prompt)} characters; this bridge accepts at most {MAX_PROMPT}. "
                                 "It is meant for the findings digest, not for raw post text.")
    model = b.get("model") or MODEL
    svc = next((m for m in scan() if m.get("valid") and m.get("service") == "write"), None)
    try:
        if svc:
            file, fn = svc["entry"].split(":")
            spec = importlib.util.spec_from_file_location("datalaya_service_write", os.path.join(svc["folder"], file))
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            text = await getattr(mod, fn)(prompt, model, backend=BACKEND, api_key=API_KEY)
        else:
            raise HTTPException(501, "No findings-rewrite service is installed (scripts/llm_rewrite).")
    except ConnectionError as e:
        raise HTTPException(502, str(e))
    except RuntimeError as e:
        raise HTTPException(502, str(e))
    text = (text or "").strip()
    if not text:
        raise HTTPException(502, "The model returned nothing.")
    return {"response": text, "text": text, "model": model, **STAMP}


if __name__ == "__main__":
    if not LOOPBACK and not TOKEN:
        sys.exit(f"Refusing to start: DATALAYA_HOST={HOST} is reachable from other machines, so DATALAYA_TOKEN "
                 "must be set. Generate one with:  openssl rand -hex 24")
    import uvicorn
    valid = [m for m in scan() if m["valid"]]
    bad = [m for m in scan() if not m["valid"]]
    shown = HOST if not LOOPBACK else "127.0.0.1"
    print(f"Datalaya bridge {VERSION} · {len(valid)} script(s): {', '.join(m['name'] for m in valid) or 'none'}")
    for m in bad:
        print(f"  ! {m['name']}: {m['error']}")
    print(f"Point Datalaya at:  http://{shown}:{PORT}   (Settings → Bridge)")
    if not LOOPBACK:
        print("Remote mode: put TLS in front of this (nginx, Caddy) and give Datalaya the https:// address.")
    uvicorn.run(app, host=HOST, port=PORT, log_level="warning")
