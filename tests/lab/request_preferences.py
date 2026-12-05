"""Verify native request presets against a tracked disposable metadata-only request."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import urllib.request

if os.geteuid() != 0:
    raise SystemExit('Use the disposable Linux lab as root.')
packages = json.loads(os.environ['ARRCHIVE_NATIVE_PACKAGES'])
connections = {}
for app, port in [('radarr', 7878), ('sonarr', 8989), ('seerr', 5055)]:
    package = packages[app]
    info = json.loads(subprocess.check_output(['docker', 'container', 'inspect', 'mos-app-' + package]))[0]
    env = dict(value.split('=', 1) for value in info['Config']['Env'])
    ip = info['NetworkSettings']['Networks']['mos-app-' + package]['IPAddress']
    connections[app] = ('http://' + ip + ':' + str(port), env.get('API_KEY') or env.get('MOS_API_KEY'))


def api(app, route, method='GET', data=None):
    base, key = connections[app]
    request = urllib.request.Request(base + route, headers={'X-Api-Key': key, 'Content-Type': 'application/json'}, method=method, data=json.dumps(data).encode() if data is not None else None)
    with urllib.request.urlopen(request, timeout=30) as response:
        content = response.read()
        return json.loads(content) if content else None


def profiles():
    return {app: api(app, '/api/v3/qualityprofile') for app in ['radarr', 'sonarr']}


def qualities(items):
    result = []
    for item in items:
        if not item.get('allowed'):
            continue
        if item.get('quality'):
            result.append(item['quality'])
        else:
            result.extend(qualities(item['items']))
    return result


action = sys.argv[1]
if action == 'start':
    assert not api('radarr', '/api/v3/indexer'), 'This metadata-only check requires no configured movie search sources'
    assert not any(row['tmdbId'] == 10378 for row in api('radarr', '/api/v3/movie')), 'Fixture movie already exists'
    assert not api('seerr', '/api/v1/movie/10378').get('mediaInfo'), 'Fixture media record already exists'
    handle, filename = tempfile.mkstemp(prefix='arrchive-quality-proof-', suffix='.json')
    os.close(handle)
    file = Path(filename)
    state = {'profiles': profiles()}
    created = api('seerr', '/api/v1/request', 'POST', {'mediaType': 'movie', 'mediaId': 10378, 'is4k': False})
    state.update(requestId=created['id'], mediaId=created['media']['id'])
    file.write_text(json.dumps(state))
    print(json.dumps({'journal': filename}), flush=True)
    for _ in range(90):
        movie = next((row for row in api('radarr', '/api/v3/movie') if row['tmdbId'] == 10378), None)
        if movie:
            movie['monitored'] = False
            api('radarr', '/api/v3/movie/' + str(movie['id']), 'PUT', movie)
            state.update(movieId=movie['id'], profileId=movie['qualityProfileId'])
            file.write_text(json.dumps(state))
            break
        time.sleep(1)
    else:
        raise RuntimeError('Fixture request did not reach Radarr; retain its journal for cleanup')
    print('PREFERENCE_BASELINE_READY')
else:
    file = Path(sys.argv[2])
    assert file.parent == Path('/tmp') and file.name.startswith('arrchive-quality-proof-') and file.suffix == '.json' and not file.is_symlink()
    assert file.stat().st_uid == 0
    state = json.loads(file.read_text())
    if action == 'refresh':
        movie = api('radarr', '/api/v3/movie/' + str(state['movieId']))
        assert movie['tmdbId'] == 10378 and not movie['hasFile']
        movie['monitored'] = False
        api('radarr', '/api/v3/movie/' + str(movie['id']), 'PUT', movie)
        current = profiles()
        for app, previous in state['profiles'].items():
            for profile in previous:
                assert next(row for row in current[app] if row['id'] == profile['id']) == profile, 'An existing manager profile changed during recipe update'
        state['profiles'] = current
        file.write_text(json.dumps(state))
        print('PREFERENCE_BASELINE_EXTENDED_WITH_NEW_PROFILES')
    elif action == 'verify':
        expected = {'saver': 'Arrchive Storage Saver', 'balanced': 'Arrchive Balanced', 'bluray': 'Arrchive Blu-ray'}[sys.argv[3]]
        current = profiles()
        assert current == state['profiles'], 'Preset changes must preserve all existing manager profiles'
        for app, rows in current.items():
            for name, resolution in [('Arrchive Storage Saver', 720), ('Arrchive Balanced', 1080), ('Arrchive Blu-ray', 1080)]:
                selected = [row for row in rows if row['name'] == name]
                assert len(selected) == 1 and not selected[0]['upgradeAllowed']
                allowed = qualities(selected[0]['items'])
                assert allowed and all(row['resolution'] == resolution for row in allowed)
                if name == 'Arrchive Blu-ray':
                    assert all(row['source'] == 'bluray' for row in allowed)
            expected_id = next(row['id'] for row in rows if row['name'] == expected)
            for attempt in range(31):
                managed = [row for row in api('seerr', '/api/v1/settings/' + app) if row['name'] == 'Arrchive ' + app]
                if len(managed) == 1 and managed[0]['activeProfileName'] == expected and managed[0]['activeProfileId'] == expected_id and not managed[0]['is4k']:
                    break
                if attempt == 30:
                    raise AssertionError(app + ' request defaults did not reconcile within 60 seconds')
                time.sleep(2)
        assert api('radarr', '/api/v3/movie/' + str(state['movieId']))['qualityProfileId'] == state['profileId'], 'An existing title profile changed'
        print(json.dumps({'preset': sys.argv[3], 'bothManagers': 'verified', 'existingTitleProfile': 'preserved', 'allManagerProfiles': 'unchanged'}))
    elif action == 'cleanup':
        movies = api('radarr', '/api/v3/movie')
        movie = next((row for row in movies if row.get('id') == state.get('movieId') or row['tmdbId'] == 10378), None)
        if movie:
            assert movie['tmdbId'] == 10378 and not movie['hasFile'], 'Refuse cleanup of a downloaded or different title'
            api('radarr', '/api/v3/movie/' + str(movie['id']) + '?deleteFiles=false&addImportExclusion=false', 'DELETE')
        api('seerr', '/api/v1/request/' + str(state['requestId']), 'DELETE')
        api('seerr', '/api/v1/media/' + str(state['mediaId']), 'DELETE')
        file.unlink()
        print('PREFERENCE_FIXTURE_CLEANUP_PASSED')
    else:
        raise ValueError('Choose start, refresh, verify or cleanup')
