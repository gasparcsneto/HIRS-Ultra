#!/usr/bin/env python3
"""Compare the shared synthetic HTTP reports from two HIRS server builds."""
import argparse
import json
import math
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
import time
from urllib.request import ProxyHandler, Request, build_opener

REPORTS = (
    "dchim", "state-space", "estimated-state", "multivariate", "multilevel",
    "calibration", "context-transition", "asie", "integrated",
)


def reports(binary, port):
    opener = build_opener(ProxyHandler({}))
    origin = f"http://127.0.0.1:{port}"
    with tempfile.TemporaryDirectory(prefix="hirs-comparacao-") as location:
        path = Path(location)
        secret = secrets.token_hex(32)
        with os.fdopen(os.open(path / "access.key", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as file:
            file.write(secret)
        env = dict(os.environ, HIRS_DATA_DIR=location, HIRS_ACCESS_KEY_FILE=str(path / "access.key"),
                   HIRS_DB_KEY=secrets.token_hex(32), HIRS_PORT=str(port))
        for name in ("HIRS_ORIGIN", "HIRS_DB_KEY_FILE"):
            env.pop(name, None)
        with subprocess.Popen([binary], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) as server:
            try:
                for _ in range(100):
                    try:
                        with opener.open(origin + "/api/health", timeout=1) as reply:
                            if reply.status in (200, 204):
                                break
                    except OSError:
                        if server.poll() is not None:
                            raise RuntimeError("servidor saiu antes de responder") from None
                    time.sleep(.1)
                else:
                    raise RuntimeError("tempo de inicialização excedido")
                login = Request(origin + "/api/auth/login", data=json.dumps({"secret": secret}).encode(),
                                headers={"Origin": origin, "Content-Type": "application/json"})
                with opener.open(login, timeout=5) as reply:
                    cookie = reply.headers["Set-Cookie"].split(";")[0]
                result = {}
                for name in REPORTS:
                    request = Request(origin + f"/api/research/{name}-demo", headers={"Cookie": cookie})
                    with opener.open(request, timeout=90) as response:
                        result[name] = json.load(response)
                return result
            finally:
                if server.poll() is None:
                    server.terminate()


def compare(left, right, path=""):
    if isinstance(left, dict) and isinstance(right, dict) and left.keys() == right.keys():
        return sum(compare(a, right[key], f"{path}/{key}") for key, a in left.items())
    if isinstance(left, list) and isinstance(right, list) and len(left) == len(right):
        return sum(compare(a, b, f"{path}/{index}") for index, (a, b) in enumerate(zip(left, right)))
    if type(left) is type(right) is float:
        if math.isclose(left, right, rel_tol=1e-10, abs_tol=1e-11):
            return 1
    elif type(left) is type(right) and left == right:
        return 0
    raise ValueError(f"resultados não equivalentes em {path}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("--port", type=int, default=3461, help="Porta local livre para o ensaio")
    args = parser.parse_args()
    try:
        before = reports(args.before.resolve(strict=True), args.port)
        after = reports(args.after.resolve(strict=True), args.port)
        print(f"{len(before)} relatórios e {compare(before, after)} valores de ponto flutuante equivalentes.")
    except (OSError, RuntimeError, ValueError) as error:
        parser.exit(1, f"Comparação recusada · {error}\n")


if __name__ == "__main__":
    main()
