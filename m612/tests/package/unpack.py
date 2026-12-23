"""Shows what is really inside a Setup program or uninstaller made by NSIS with one solid LZMA archive.
   python3 unpack.py <program.exe> <new folder> [<file with one SHA-256 per line>]
Prints one line per stored block, "<size> <SHA-256>", and writes the blocks that are not in the given list into the folder."""
import hashlib, lzma, os, struct, sys

program, folder = sys.argv[1:3]
known = set(open(sys.argv[3]).read().split()) if len(sys.argv) > 3 else set()
data = open(program, 'rb').read()
at = data.find(b'\xef\xbe\xad\xdeNullsoftInst')
if at < 0:
    sys.exit('not an NSIS program')
total = struct.unpack_from('<I', data, at + 20)[0]
packed = data[at + 24:at - 4 + total]
props, size = struct.unpack_from('<BI', packed)
filters = [{'id': lzma.FILTER_LZMA1, 'lc': props % 9, 'lp': props // 9 % 5, 'pb': props // 45, 'dict_size': size}]
plain = memoryview(lzma.LZMADecompressor(lzma.FORMAT_RAW, filters=filters).decompress(packed[5:]))
os.makedirs(folder)
at = number = 0
while at + 4 <= len(plain):
    size = struct.unpack_from('<I', plain, at)[0]
    if size & 0x80000000 or at + 4 + size > len(plain):
        sys.exit('the archive has an unexpected form at byte %d' % at)
    block = plain[at + 4:at + 4 + size]
    digest = hashlib.sha256(block).hexdigest()
    print(size, digest)
    if digest not in known:
        with open(os.path.join(folder, '%03d' % number), 'wb') as out:
            out.write(block)
    number += 1
    at += 4 + size
