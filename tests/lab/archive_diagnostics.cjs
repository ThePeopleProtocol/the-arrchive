const path = require('node:path').posix;

const state = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(value) ? value : null;
const timestamp = value => typeof value === 'string' && /^20\d\d-\d\d-\d\dT/.test(value) &&
  Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
const version = value => typeof value === 'string' && /^v?\d+(?:\.\d+){1,3}$/.test(value) ? value : null;

module.exports = async function archiveDiagnostics({ hash, media, archiveName, completed, manager, request, run }) {
  const category = '/data/downloads/torrents/' + media.category;
  const release = media.name.replace(/\.mp4$/, '');
  const allowedPart = part => [release, archiveName, media.name].includes(part);
  const safeRelative = value => typeof value === 'string' && value.length <= 512 &&
    value.split('/').every(allowedPart) ? value : null;
  const fixturePath = value => {
    if (typeof value !== 'string') return null;
    const trimmed = value.replace(/\/+$/, '');
    if (trimmed === category) return '.';
    return trimmed.startsWith(category + '/') ? safeRelative(trimmed.slice(category.length + 1)) : null;
  };
  const lookup = {
    files: request('qbittorrent', '/api/v2/torrents/files?hash=' + hash).then(files => ({
      count: files.length,
      names: files.slice(0, 8).map(file => safeRelative(file.name)),
    })),
    queue: request(media.manager, '/api/v3/queue?page=1&pageSize=20').then(queue => {
      const item = queue.records.find(row => row.downloadId?.toLowerCase() === hash);
      if (!item) return null;
      const messages = (item.statusMessages ?? []).flatMap(row => row.messages ?? []);
      const reason = messages.some(message => /unsupported extension/i.test(message)) ? 'unsupported-extension' :
        messages.some(message => /archive file/i.test(message)) ? 'archive-file' :
          messages.length ? 'other-import-message' : null;
      return {
        outputPath: fixturePath(item.outputPath),
        status: state(item.status),
        trackedDownloadState: state(item.trackedDownloadState),
        trackedDownloadStatus: state(item.trackedDownloadStatus),
        reason,
      };
    }),
    managerFiles: run('docker', [
      'exec', manager.container, 'find', category, '-maxdepth', '3', '-type', 'f',
      '(', '-name', media.name, '-o', '-name', archiveName, ')', '-printf', '%P\t%T@\n',
    ], { timeout: 5000 }).then(({ stdout }) => stdout.trim().split('\n').slice(0, 8).flatMap(line => {
      const [file, mtime] = line.split('\t');
      return safeRelative(file) && Number.isFinite(Number(mtime))
        ? [{ path: file, modified: new Date(Number(mtime) * 1000).toISOString() }] : [];
    })),
    extractor: Promise.all([
      request('unpackerr', '/api/queue'),
      request('unpackerr', '/api/history'),
    ]).then(responses => responses.flat()
      .filter(row => [fixturePath(row.path), fixturePath(row.outputPath)].some(file => file && file !== '.'))
      .slice(0, 4)
      .map(row => ({
        status: state(row.status) ?? (Number.isInteger(row.status) ? row.status : null),
        finished: timestamp(row.finished),
        updated: timestamp(row.updated),
      }))),
    managerVersion: request(media.manager, '/api/v3/system/status').then(result => version(result.version)),
    downloaderVersion: request('qbittorrent', '/api/v2/app/version').then(version),
    downloaderApiVersion: request('qbittorrent', '/api/v2/app/webapiVersion').then(version),
  };
  const results = await Promise.allSettled(Object.values(lookup));
  console.log('ARCHIVE_FIXTURE_DIAGNOSTICS ' + JSON.stringify({
    torrent: {
      savePath: fixturePath(completed.save_path),
      rootPath: fixturePath(completed.root_path),
      contentPath: fixturePath(completed.content_path),
    },
    ...Object.fromEntries(Object.keys(lookup).map((key, index) => {
      const result = results[index];
      return [key, result.status === 'fulfilled' ? result.value : 'unavailable'];
    })),
  }));
};
