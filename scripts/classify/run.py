"""Bridge entry point for the function classifier.

The label set, the definitions and the cue phrases are read from the Datalaya ontology data file,
so the browser rules, this script and the published codebook cannot drift apart. Post text is sent
to the model backend configured for the bridge (DATALAYA_BACKEND) and nowhere else; it is never
logged."""
import json, os, random, re, unicodedata
import httpx
import yaml

OTHER = "Other / unmatched"
HERE = os.path.dirname(os.path.abspath(__file__))


def _ontology():
    for p in (os.environ.get("DATALAYA_ONTOLOGY"), os.path.join(HERE, "..", "..", "ontology", "datalaya_data.yaml")):
        if p and os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                return yaml.safe_load(f)
    raise RuntimeError("The ontology file was not found. Keep ontology/datalaya_data.yaml beside the bridge, "
                       "or set DATALAYA_ONTOLOGY to its path.")


def _schemes(d):
    return {s["id"]: s for s in d["coding_schemes"]}


def _name(scheme, lid):
    for l in scheme["labels"]:
        if l["id"] == lid:
            return l["name"]
    return OTHER


def _deacc(s):
    return "".join(c for c in unicodedata.normalize("NFD", str(s)) if unicodedata.category(c) != "Mn").lower()


class Codebook:
    def __init__(self):
        sc = _schemes(_ontology())
        self.purpose, self.benoit, self.act = sc["purpose"], sc["benoit"], sc["speech_act"]
        self.labels = []
        for l in self.purpose["labels"]:
            mp = dict(x.split(":") for x in l.get("maps_to", []))
            cues = (l.get("cues_en") or []) + (l.get("cues_es") or [])
            self.labels.append({"id": l["id"], "name": l["name"], "definition": l["definition"],
                                "re": re.compile("|".join(cues)) if cues else None,
                                "benoit": OTHER if mp.get("benoit", "other") == "other" else _name(self.benoit, mp["benoit"]),
                                "act": _name(self.act, mp.get("speech_act"))})
        self.by_id = {l["id"]: l for l in self.labels}
        own = {l["id"]: l for l in self.act["labels"] if l.get("cues_en") or l.get("cues_es")}
        rx = lambda l: re.compile("|".join((l.get("cues_en") or []) + (l.get("cues_es") or [])))
        self.com = rx(own["commissive"]) if "commissive" in own else None
        self.dec = rx(own["declarative"]) if "declarative" in own else None

    def rules(self, text):
        """The same decision as the browser: most cue matches wins, ties to the label listed first."""
        t = _deacc(text[:2500])
        best, bh = None, 0
        for l in self.labels:
            n = len(l["re"].findall(t)) if l["re"] else 0
            if n > bh:
                best, bh = l, n
        dec = len(self.dec.findall(t)) if self.dec else 0
        com = len(self.com.findall(t)) if self.com else 0
        act = (_name(self.act, "declarative") if dec else _name(self.act, "commissive") if com and com >= bh
               else best["act"] if best else OTHER)
        return (best["name"] if best else OTHER, best["benoit"] if best else OTHER, act)

    def system(self):
        lines = [f'- {l["id"]}: {l["definition"]}' for l in self.labels]
        return ("You are coding social-media posts for a political-communication study. "
                "Assign each post exactly one communicative purpose from this codebook:\n" + "\n".join(lines) +
                "\n- other: none of the above, or too little text to tell.\n"
                "Also say whether the post makes a promise about the speaker's own future action (commissive), "
                "performs an act by saying it, such as announcing a candidacy or calling an election (declarative), "
                "or neither (none).\n"
                'Posts may be in any language. Answer with one JSON object and nothing else: '
                '{"purpose": "<id>", "act": "commissive|declarative|none"}')

    def from_model(self, reply):
        m = re.search(r"\{.*?\}", reply or "", flags=re.S)
        try:
            o = json.loads(m.group(0)) if m else {}
        except ValueError:
            o = {}
        l = self.by_id.get(str(o.get("purpose", "")).strip().lower())
        if l is None:      # a model that answers with the bare word still counts
            w = re.search(r"\b(" + "|".join(self.by_id) + r")\b", (reply or "").lower())
            l = self.by_id.get(w.group(1)) if w else None
        a = str(o.get("act", "")).strip().lower()
        act = _name(self.act, a) if a in ("commissive", "declarative") else (l["act"] if l else OTHER)
        return (l["name"] if l else OTHER, l["benoit"] if l else OTHER, act)


def _ask(client, backend, model, api_key, system, text):
    try:
        if "/v1" in backend or api_key:
            url = backend if backend.endswith("/chat/completions") else backend.rstrip("/") + "/chat/completions"
            r = client.post(url, headers={"Authorization": f"Bearer {api_key}"} if api_key else {},
                            json={"model": model, "temperature": 0, "stream": False,
                                  "messages": [{"role": "system", "content": system}, {"role": "user", "content": text}]})
            r.raise_for_status()
            return r.json()["choices"][0]["message"]["content"]
        r = client.post(backend.rstrip("/") + "/api/generate",
                        json={"model": model, "system": system, "prompt": text, "stream": False, "format": "json",
                              "options": {"temperature": 0}})
        r.raise_for_status()
        return r.json().get("response", "")
    except httpx.ConnectError:
        raise ConnectionError(f"Could not reach the model backend at {backend}. Is it running? "
                              "Choose the engine 'rules' to classify without a model.")
    except httpx.HTTPStatusError as e:
        raise RuntimeError(f"The backend replied {e.response.status_code}: {e.response.text[:200]}")


def run(df, params, progress):
    cb = Codebook()
    engine, sample = params.get("engine", "llm"), int(params.get("sample") or 0)
    texts = df["text"].fillna("").astype(str).tolist()
    idx = [i for i, t in enumerate(texts) if t.strip()]
    if sample and sample < len(idx):
        idx = sorted(random.Random(4242).sample(idx, sample))
    pu, be, sa, src = [""] * len(texts), [""] * len(texts), [""] * len(texts), [""] * len(texts)
    model = (params.get("model") or "").strip() or os.environ.get("DATALAYA_MODEL", "llama3.1")
    backend = os.environ.get("DATALAYA_BACKEND", "http://localhost:11434")
    key = os.environ.get("DATALAYA_API_KEY", "")
    if engine == "llm":
        system = cb.system()
        with httpx.Client(timeout=120.0) as client:
            for k, i in enumerate(idx):
                pu[i], be[i], sa[i] = cb.from_model(_ask(client, backend, model, key, system, texts[i][:2500]))
                src[i] = "model"
                if k % 5 == 0:
                    progress(k + 1, len(idx), "classifying posts")
    else:
        for k, i in enumerate(idx):
            pu[i], be[i], sa[i] = cb.rules(texts[i])
            src[i] = "rules"
            if k % 500 == 0:
                progress(k + 1, len(idx), "classifying posts")
    progress(len(idx), len(idx), "classifying posts")
    out = df[["id"]].copy()
    out["function_purpose"], out["function_benoit"], out["speech_act"], out["function_source"] = pu, be, sa, src
    out.attrs["model"] = (f"{model} at {backend}, temperature 0, codebook: Datalaya ontology (purpose)" if engine == "llm"
                          else "cue rules from the Datalaya ontology (no model)")
    return out
