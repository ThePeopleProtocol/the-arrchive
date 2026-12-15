"""Wrap generated test media in dependency-free, uncompressed ZIP or RAR4 archives."""
import binascii
from pathlib import Path
import shutil
import struct
import sys
import zipfile

source, target = map(Path, sys.argv[1:3])
kind = sys.argv[3]
assert source.is_file() and source.parent == target.parent and source != target
if kind == 'zip':
    with zipfile.ZipFile(target, 'x', compression=zipfile.ZIP_STORED) as archive:
        archive.write(source, arcname=source.name)
elif kind == 'rar':
    # RAR4 stored-file records: CRC-protected main/file/end headers and file data.
    # This avoids downloading sample archives or third-party copyrighted media.
    def header(kind, flags, body=b''):
        value = struct.pack('<BHH', kind, flags, 7 + len(body)) + body
        return struct.pack('<H', binascii.crc32(value) & 0xffff) + value

    size = source.stat().st_size
    assert size < 2**32
    crc = 0
    with source.open('rb') as media:
        for chunk in iter(lambda: media.read(1024 * 1024), b''):
            crc = binascii.crc32(chunk, crc)
    name = source.name.encode('ascii')
    record = struct.pack('<IIBIIBBHI', size, size, 3, crc, 0, 20, 0x30, len(name), 0o100644) + name
    with target.open('xb') as archive, source.open('rb') as media:
        archive.write(b'Rar!\x1a\x07\x00')
        archive.write(header(0x73, 0, b'\x00' * 6))
        archive.write(header(0x74, 0x8000, record))
        shutil.copyfileobj(media, archive)
        archive.write(header(0x7b, 0))
else:
    raise ValueError('Expected zip or rar')
