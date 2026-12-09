"""Bridge entry point for the transformer analysis. All the work is datalaya_prep.analyse(), so a
file prepared from the command line and one analysed through the bridge carry identical columns."""
import datalaya_prep


def run(df, params, progress):
    if params["engine"] == "transformers":
        import importlib.util
        missing = [m for m in ("transformers", "torch") if importlib.util.find_spec(m) is None]
        if missing:
            raise RuntimeError("The bridge's Python has no " + " or ".join(missing) + ". On the machine that runs the bridge: "
                               "pip install transformers torch sentencepiece  — then restart datalaya_bridge.py. "
                               "The first run downloads the two models (about 1.5 GB) and needs internet once; after that it works offline.")
    df = df.rename(columns={"text": "_text"})
    out = datalaya_prep.analyse(df, "_text", engine=params["engine"], batch=params["batch"],
                               no_emotion=params["no_emotion"], emotion_model=params["emotion_model"],
                               progress=progress, log=lambda s: None)
    return out.drop(columns=["_text"])
