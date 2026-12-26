"""Runs `claude -p` on the host, under the login of the host, away from its settings, hooks and memory."""

import json
import os
import subprocess
import tempfile


def ask(prompt, model, system=None, cwd=None, dirs=(), tools=(), allowed=(), env=None, timeout=900):
    clean = {k: v for k, v in os.environ.items() if not k.startswith(("CLAUDE", "ANTHROPIC", "AI_AGENT"))}
    clean |= {"ANTHROPIC_DEFAULT_HAIKU_MODEL": "sonnet"} | (env or {})
    command = ["claude", "-p", "--model", model, "--output-format", "json", "--no-session-persistence"]
    command += ["--settings", '{"disableAllHooks":true,"autoMemoryEnabled":false}', "--setting-sources", ""]
    command += ["--strict-mcp-config", "--disable-slash-commands", "--tools", ",".join(tools)]
    if allowed:
        command += ["--allowed-tools", *allowed]
    if system:
        command += ["--system-prompt", system]
    for directory in dirs:
        command += ["--add-dir", str(directory)]
    with tempfile.TemporaryDirectory() as empty:
        done = subprocess.run(command, input=prompt, capture_output=True, text=True, cwd=cwd or empty, env=clean, timeout=timeout)
    if done.returncode:
        raise RuntimeError(f"claude exited with {done.returncode}: {done.stdout[-400:]} {done.stderr[-400:]}")
    return json.loads(done.stdout)


def array(text):
    return json.loads(text[text.index("[") : text.rindex("]") + 1], strict=False)


READING = ("Read", "Grep", "Glob", "Bash")
GIT = ("Read", "Grep", "Glob", "Bash(git show:*)", "Bash(git diff:*)", "Bash(git log:*)")
