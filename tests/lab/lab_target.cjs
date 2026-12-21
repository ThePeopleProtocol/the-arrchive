const net = require('node:net');
const path = require('node:path').posix;

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} for the disposable test target.`);
  return value;
}

function packageId() {
  const id = required('ARRCHIVE_NATIVE_SINGLE_PACKAGE');
  if (!/^x-[a-f0-9]{8}-arrchive$/.test(id)) {
    throw new Error('ARRCHIVE_NATIVE_SINGLE_PACKAGE must be the installed external Arrchive package ID.');
  }
  return id;
}

function sshTarget() {
  const address = required('MOS_LAB_ADDRESS');
  const user = required('MOS_LAB_SSH_USER');
  const source = required('MOS_LAB_SOURCE_ROOT');
  if (!/^[a-z0-9][a-z0-9.-]*$/i.test(address) || !/^[a-z_][a-z0-9_.-]*$/i.test(user)) {
    throw new Error('Use an IPv4 address or host name and a valid SSH account name.');
  }
  if (!path.isAbsolute(source)) throw new Error('MOS_LAB_SOURCE_ROOT must be an absolute path on the test host.');
  return {
    address,
    source,
    ssh: process.env.MOS_LAB_SSH || 'ssh',
    args: [
      '-i', required('MOS_LAB_SSH_KEY'),
      '-o', 'UserKnownHostsFile=' + required('MOS_LAB_KNOWN_HOSTS'),
      '-o', 'IdentitiesOnly=yes',
      '-o', 'StrictHostKeyChecking=yes',
      '-o', 'BatchMode=yes',
      user + '@' + address,
    ],
  };
}

function remoteCommand(...args) {
  return args.map(arg => "'" + arg.replaceAll("'", "'\\''") + "'").join(' ');
}

function browserArgs() {
  const suffix = process.env.MOS_LAB_DNS_SUFFIX;
  if (!suffix) return [];
  const address = required('MOS_LAB_ADDRESS');
  const validSuffix = suffix.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label));
  if (net.isIP(address) !== 4 || !validSuffix) {
    throw new Error('DNS mapping requires an IPv4 MOS_LAB_ADDRESS and a valid MOS_LAB_DNS_SUFFIX.');
  }
  return ['--host-resolver-rules=MAP *.' + suffix + ' ' + address];
}

module.exports = { required, packageId, sshTarget, remoteCommand, browserArgs };
