"""Check generated test credentials on the disposable native installation; input is stdin only."""
import json
import os
import re
from pathlib import Path
import subprocess
import sys

if os.geteuid() != 0:
    raise SystemExit('Use the disposable Linux lab as root.')
payload = json.load(sys.stdin)
password = payload['password'].encode()
single_package = payload.get('singlePackage')
packages = [single_package] if single_package else payload['packages']
assert len(password) >= 20 and len(packages) == (1 if single_package else 6)
services = ['arrchive', 'jellyfin', 'seerr', 'radarr', 'sonarr', 'prowlarr', 'qbittorrent']
if single_package:
    actual = subprocess.check_output(['docker', 'ps', '-a', '--filter', 'label=mos.package=' + single_package, '--format', '{{.Label "mos.service"}}'], text=True).splitlines()
    assert set(services) <= set(actual) <= set(services + ['gateway', 'unpackerr'])
    services = sorted(actual)
containers = [(package, service) for package in packages for service in (services if single_package else [''])]
logs, roots = [], {Path('/var/lib/mos/suite-manager'), Path('/var/lib/mos/app-packages')}
keys = set()
for package, service in containers:
    assert package == 'jellyfin' or re.fullmatch(r'x-[a-f0-9]{8}-[a-z0-9-]+', package)
    name = 'mos-app-' + package + ('-' + service if service else '')
    info = json.loads(subprocess.check_output(['docker', 'container', 'inspect', name]))[0]
    environment = dict(value.split('=', 1) for value in info['Config']['Env'])
    assert all(password not in value.encode() for value in environment.values()), 'Test password found in an app environment'
    for key in ['MOS_API_KEY', 'API_KEY', 'MOS_RADARR_API_KEY', 'MOS_SONARR_API_KEY', 'MOS_QBT_KEY_MATERIAL', 'RADARR_KEY', 'SONARR_KEY', 'PROWLARR_KEY', 'SEERR_KEY', 'QBITTORRENT_KEY', 'UNPACKERR_KEY', 'UN_WEBSERVER_API_KEYS_0_KEY', 'UN_SONARR_0_API_KEY', 'UN_RADARR_0_API_KEY', 'MOS_OIDC_CLIENT_SECRET']:
        if environment.get(key):
            keys.add(environment[key].encode())
    if single_package and service == 'arrchive':
        keys.add(json.loads(subprocess.check_output(['docker', 'exec', name, 'cat', '/app/config/arrchive-jellyfin-key.json']))['token'].encode())
    elif package == 'jellyfin':
        keys.add(subprocess.check_output(['docker', 'exec', name, 'cat', '/config/mos-api-key']).strip())
    result = subprocess.run(['docker', 'logs', name], capture_output=True, check=True)
    logs.append(result.stdout + result.stderr)
    for mount in info['Mounts']:
        if mount['Type'] == 'volume' and mount['Destination'] in ['/config', '/app/config']:
            roots.add(Path(mount['Source']))
for content in logs:
    assert password not in content, 'Test password found in an app log'
    assert all(key not in content for key in keys if key), 'Machine key found in an app log'
journal = subprocess.run(['journalctl', '-u', 'caddy', '-u', 'mos-suite-manager', '-u', 'mos-app-agent', '--since', '1 hour ago', '-o', 'cat', '--no-pager'], capture_output=True, check=True).stdout
assert password not in journal, 'Test password found in a platform journal'
assert all(key not in journal for key in keys if key), 'Machine key found in a platform journal'
files = 0
overlap_size = max([len(password), *(len(key) for key in keys)])
for root in roots:
    for directory, _, names in os.walk(root, followlinks=False):
        for name in names:
            file = Path(directory) / name
            if file.is_symlink() or not file.is_file():
                continue
            try:
                stream = file.open('rb')
            except FileNotFoundError:
                continue
            with stream:
                overlap = b''
                while True:
                    block = stream.read(1024 * 1024)
                    if not block:
                        break
                    content = overlap + block
                    assert password not in content, 'Plaintext test password found in managed app state'
                    if (any(part in ('log', 'logs') for part in file.parts) and file.suffix in ('.txt', '.log')) or file.name.startswith('unpackerr.log'):
                        assert all(key not in content for key in keys if key), 'Machine key found in an app log file'
                    overlap = content[-overlap_size:]
            files += 1
print(json.dumps({'apps': len(packages), 'services': len(containers), 'logs': len(logs), 'stateFiles': files, 'plaintextPasswordFound': False, 'machineKeyInLogs': False}))
