"""Check generated test credentials on the disposable native installation; input is stdin only."""
import json
import os
from pathlib import Path
import subprocess
import sys

if os.geteuid() != 0:
    raise SystemExit('Use the disposable Linux lab as root.')
payload = json.load(sys.stdin)
password = payload['password'].encode()
packages = payload['packages']
assert len(password) >= 20 and len(packages) == 6
logs, roots = [], {Path('/var/lib/mos/suite-manager'), Path('/var/lib/mos/app-packages')}
keys = set()
for package in packages:
    assert package == 'jellyfin' or package.startswith('x-')
    name = 'mos-app-' + package
    info = json.loads(subprocess.check_output(['docker', 'container', 'inspect', name]))[0]
    environment = dict(value.split('=', 1) for value in info['Config']['Env'])
    assert all(password not in value.encode() for value in environment.values()), 'Test password found in an app environment'
    for key in ['MOS_API_KEY', 'API_KEY', 'MOS_RADARR_API_KEY', 'MOS_SONARR_API_KEY', 'MOS_QBT_KEY_MATERIAL']:
        if environment.get(key):
            keys.add(environment[key].encode())
    if package == 'jellyfin':
        keys.add(subprocess.check_output(['docker', 'exec', name, 'cat', '/config/mos-api-key']).strip())
    result = subprocess.run(['docker', 'logs', name], capture_output=True, check=True)
    logs.append(result.stdout + result.stderr)
    for mount in info['Mounts']:
        if mount['Type'] == 'volume' and mount['Destination'] in ['/config', '/app/config']:
            roots.add(Path(mount['Source']))
for content in logs:
    assert password not in content, 'Test password found in an app log'
    assert all(key not in content for key in keys if key), 'Machine key found in an app log'
files = 0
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
                    overlap = content[-len(password):]
            files += 1
print(json.dumps({'apps': len(packages), 'logs': len(logs), 'stateFiles': files, 'plaintextPasswordFound': False, 'machineKeyInLogs': False}))
