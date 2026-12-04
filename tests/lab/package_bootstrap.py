"""Exercise real package images before native catalog installation; no host ports or media mounts."""
import base64
import json
import secrets
import subprocess
import sys
import time


def command(*args, data=None, check=True):
    result = subprocess.run(args, input=data, text=True, capture_output=True, timeout=100)
    if check and result.returncode:
        raise AssertionError(f"Command {args[0]} failed (output withheld to protect generated credentials)")
    return result


def run():
    prefix = "arrchive-bootstrap-" + secrets.token_hex(4)
    containers, volumes = [], []
    try:
        for app in sys.argv[1:] or ["radarr", "sonarr", "qbittorrent", "prowlarr", "jellyfin", "seerr"]:
            name, volume = prefix + "-" + app, prefix + "-" + app + "-config"
            key = base64.urlsafe_b64encode(secrets.token_bytes(21)).decode() if app == "qbittorrent" else secrets.token_hex(16)
            port = {"radarr": 7878, "sonarr": 8989, "qbittorrent": 8080, "prowlarr": 9696, "jellyfin": 8096, "arrchive-jellyfin": 8096, "seerr": 5055}[app]
            env = ["--env", "MOS_API_KEY=" + key, "--env", "PUID=1000", "--env", "PGID=61000", "--env", "UMASK=002"]
            if app in ["radarr", "sonarr", "prowlarr"]:
                env += ["--env", "MOS_ARR_PORT=" + str(port), "--env", "MOS_ARR_API_VERSION=" + ("1" if app == "prowlarr" else "3"), "--env", "MOS_ARR_KIND=" + app]
            if app == "seerr":
                env += ["--env", "API_KEY=" + key]
            target = "/app/config" if app == "seerr" else "/config"
            command("docker", "volume", "create", volume)
            volumes.append(volume)
            command("docker", "run", "--detach", "--name", name, "--network", "none", *env, "--volume", volume + ":" + target, "arrchive-dev-" + app + ":0.1.0")
            containers.append(name)
            route = "/api/v1/status" if app == "seerr" else "/health" if app in ["jellyfin", "arrchive-jellyfin"] else "/ping" if app != "qbittorrent" else "/api/v2/app/version"
            deadline = time.monotonic() + 180
            while True:
                if app == "seerr":
                    result = command("docker", "exec", name, "node", "-e", f"fetch('http://127.0.0.1:{port}{route}').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))", check=False)
                else:
                    curl_config = ('header = "Authorization: Bearer qbt_' + key + '"\n') if app == "qbittorrent" else ""
                    result = command("docker", "exec", "-i", name, "curl", "--silent", "--fail", "--max-time", "5", "--config", "-", f"http://127.0.0.1:{port}{route}", data=curl_config, check=False)
                if result.returncode == 0:
                    break
                if time.monotonic() > deadline:
                    diagnostic = command("docker", "logs", name, check=False)
                    with open("/tmp/arrchive-bootstrap-diagnostic.log", "w") as output:
                        output.write(diagnostic.stdout + diagnostic.stderr)
                    raise AssertionError(app + " did not become ready; inspect its private lab logs")
                time.sleep(1)
            password = secrets.token_urlsafe(24)
            payload = json.dumps({"username": "owner@example.test", "email": "owner@example.test", "password": password}, separators=(",", ":")) + "\n"
            account_deadline = time.monotonic() + 90
            while True:
                result = command("docker", "exec", "-i", name, "/usr/local/bin/mos-account", data=payload, check=False)
                parsed = json.loads(result.stdout)
                if app == "seerr" or parsed.get("error") != "not-ready" or time.monotonic() > account_deadline:
                    break
                time.sleep(1)
            if app == "seerr":
                assert parsed.get("error") == "not-ready", "Discovery must require its actual media-server connection"
            else:
                assert parsed.get("result") in ["created", "updated"], app + " administrator provisioning failed: " + str(parsed)
                repeated = command("docker", "exec", "-i", name, "/usr/local/bin/mos-account", data=payload, check=False)
                assert json.loads(repeated.stdout).get("result") == "updated", app + " repeated account setup failed"
            captured = command("docker", "logs", name)
            logs = captured.stdout + captured.stderr
            assert password not in logs and key not in logs, app + " exposed a credential in its log"
            print(json.dumps({"app": app, "readiness": "passed", "account": "connection-required" if app == "seerr" else "passed", "repeatedAccount": app != "seerr", "logRedaction": "passed"}), flush=True)
            command("docker", "rm", "--force", name)
            containers.remove(name)
    finally:
        for name in containers:
            command("docker", "rm", "--force", name, check=False)
        for volume in volumes:
            command("docker", "volume", "rm", volume, check=False)


if __name__ == "__main__":
    run()
