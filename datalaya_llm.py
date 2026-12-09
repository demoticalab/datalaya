#!/usr/bin/env python3
"""
datalaya_llm.py — superseded by datalaya_bridge.py.

The findings rewrite this file used to serve now lives in datalaya_bridge.py (route /write, same
request and response), alongside the lab scripts. This shim starts the bridge so an existing
habit — `python datalaya_llm.py`, endpoint http://127.0.0.1:8000 — keeps working. Datalaya migrates
a saved …/write address to the bridge's base automatically.
"""
import os, runpy, sys

HERE = os.path.dirname(os.path.abspath(__file__))
print("datalaya_llm.py is superseded — use datalaya_bridge.py. Starting the bridge now.", file=sys.stderr)
sys.argv[0] = os.path.join(HERE, "datalaya_bridge.py")
runpy.run_path(os.path.join(HERE, "datalaya_bridge.py"), run_name="__main__")
