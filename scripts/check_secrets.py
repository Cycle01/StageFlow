"""Reject tracked environment files and recognizable credentials without printing values."""

import argparse
import re
import subprocess
from pathlib import PurePosixPath


PATTERNS = {
    "Supabase secret key": re.compile(rb"sb_secret_[A-Za-z0-9_-]{20,}"),
    "Google API key": re.compile(rb"AIza[A-Za-z0-9_-]{30,}"),
    "JWT credential": re.compile(rb"eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}"),
    "GitHub token": re.compile(rb"(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})"),
    "Private key": re.compile(rb"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
}


def git(*args):
    return subprocess.check_output(["git", *args])


def findings(path, content):
    name = PurePosixPath(path).name
    example = name == ".env.example" or name.endswith(".example")
    if (name == ".env" or name.startswith(".env.")) and not example:
        yield "environment file must stay untracked"
    if name.endswith((".keystore", ".jks", ".pem", ".key")):
        yield "key material must stay untracked"
    for label, pattern in PATTERNS.items():
        if pattern.search(content):
            yield label


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--staged", action="store_true", help="Check the staged commit, not working files")
    args = parser.parse_args()
    command = ("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z") if args.staged else ("ls-files", "-z")
    paths = git(*command).decode("utf-8").split("\0")
    failed = False
    for path in filter(None, paths):
        # Always inspect the index. A clean working file must not mask a staged secret.
        content = git("show", ":" + path)
        for reason in findings(path, content):
            print(f"BLOCKED: {path}: {reason} (values omitted)")
            failed = True
    if failed:
        print("Keep credentials in ignored local files or deployment variables. Revoke exposed keys.")
        return 1
    print("Secret check passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
