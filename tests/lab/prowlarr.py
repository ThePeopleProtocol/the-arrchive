"""Run on a disposable Docker host after building arrchive-prowlarr:dev."""
import json
import os
import secrets
import subprocess
import time
import uuid


def docker(*args, data=None, check=True, env=None):
    result = subprocess.run(
        ["docker", *args], input=data, text=True, capture_output=True, env=env,
        timeout=120,
    )
    if check and result.returncode:
        raise RuntimeError("Docker operation failed: " + args[0])
    return result


def run():
    suffix = uuid.uuid4().hex[:12]
    container = "arrchive-test-prowlarr-" + suffix
    volume = "arrchive-test-prowlarr-config-" + suffix
    api_key = secrets.token_hex(16)
    password = secrets.token_urlsafe(24) + " +&\"\\"
    new_password = secrets.token_urlsafe(24) + "-reset"
    username = "lab-owner"
    checks = []

    def api(endpoint):
        result = docker(
            "exec", "-i", container, "curl", "--silent", "--fail", "--max-time", "8",
            "-H", "@-", "http://127.0.0.1:9696/api/v1/" + endpoint,
            data="X-Api-Key: " + api_key + "\n", check=False,
        )
        return json.loads(result.stdout) if result.returncode == 0 else None

    def account(value):
        result = docker(
            "exec", "-i", container, "/usr/local/bin/mos-account",
            data=json.dumps({"username": username, "password": value}) + "\n",
            check=False,
        )
        assert value not in result.stdout + result.stderr, "Account command leaked password"
        assert result.returncode == 0, "Account command failed (raw output withheld)"
        assert json.loads(result.stdout.strip().splitlines()[-1])["result"] in ("created", "updated")

    def login(value):
        from urllib.parse import urlencode
        result = docker(
            "exec", "-i", container, "curl", "--silent", "--max-time", "8",
            "-o", "/dev/null", "-D", "-",
            "-H", "Content-Type: application/x-www-form-urlencoded",
            "--data-binary", "@-", "http://127.0.0.1:9696/login",
            data=urlencode({"username": username, "password": value}),
        )
        from email.parser import Parser
        headers = Parser().parsestr(result.stdout.split("\n", 1)[1])
        return headers.get("Location") == "/" and bool(headers.get_all("Set-Cookie"))

    def ready():
        deadline = time.monotonic() + 100
        while time.monotonic() < deadline:
            status = api("system/status")
            if status:
                assert status["version"] == "3.1.0.5799", "Unexpected upstream version"
                return
            time.sleep(1)
        raise RuntimeError("Prowlarr API did not become ready")

    try:
        docker("volume", "create", "--label", "arrchive.test=" + suffix, volume)
        env = dict(os.environ, MOS_API_KEY=api_key)
        docker(
            "run", "--detach", "--name", container, "--label", "arrchive.test=" + suffix,
            "--env", "MOS_API_KEY", "--env", "MOS_ARR_PORT=9696", "--env", "MOS_ARR_API_VERSION=1",
            "--env", "PUID=1000", "--env", "PGID=1000", "--env", "UMASK=027",
            "--mount", "type=volume,source=" + volume + ",target=/config", "arrchive-prowlarr:dev", env=env,
        )
        ready()
        checks.append("fresh-start")
        account(password)
        assert login(password), "Correct password rejected"
        assert not login("wrong-password"), "Wrong password accepted"
        host = api("config/host")
        assert host["authenticationMethod"].lower() == "forms", "Forms authentication missing"
        assert host["authenticationRequired"].lower() == "enabled", "Authentication bypass enabled"
        assert host["analyticsEnabled"] is False, "Analytics enabled"
        assert host["updateAutomatically"] is False, "In-app updater enabled"
        assert api("indexer") == [], "Unexpected preconfigured content source"
        checks.append("account-and-secure-defaults")
        account(password)
        assert api("config/host")["username"] == username
        assert api("indexer") == []
        checks.append("repeated-account-provisioning")
        docker("restart", container)
        ready()
        assert login(password), "Account did not survive restart"
        checks.append("configuration-persistence")
        account(new_password)
        assert login(new_password), "Password reset failed"
        assert not login(password), "Old password still works"
        checks.append("password-reset")
        processes = docker("top", container, "-eo", "uid,pid,comm").stdout
        assert any(line.split()[0] == "1000" and "Prowlarr" in line for line in processes.splitlines()[1:]), "Prowlarr is not running as UID 1000"
        inspection = json.loads(docker("inspect", container).stdout)[0]
        assert not inspection["HostConfig"]["Privileged"], "Privileged container"
        assert not inspection["HostConfig"]["PortBindings"], "Unexpected host port publication"
        checks.append("non-root-app-and-no-host-ports")
        log_result = docker("logs", container)
        logs = log_result.stdout + log_result.stderr
        assert all(secret not in logs for secret in (password, new_password, api_key)), "Container log contains a secret"
        for value in (password, new_password):
            scan = docker("exec", "-i", container, "grep", "-rF", "-f", "/dev/stdin", "/config", data=value + "\n", check=False)
            assert scan.returncode == 1, "Password scan found stored plaintext or failed"
        checks.append("password-and-log-redaction")
        print(json.dumps({"status": "passed", "checks": checks}))
    finally:
        docker("rm", "--force", container, check=False)
        docker("volume", "rm", volume, check=False)


if __name__ == "__main__":
    run()
