"""Validate NB3's uncompressed KTX2 containers and copy existing GPU blocks."""
import struct


def mip_tail(data, codec, space, side, target):
    block, vk, model = {"bc7": (4, 145, 134), "astc": (6, 165, 162)}[codec]
    transfer = {"linear": 1, "srgb": 2}[space]
    if not 0 < target <= side or target & (target-1) or side & (side-1):
        raise ValueError("expected power-of-two mip size")
    count = side.bit_length()
    if len(data) < 80 + count * 24 or data[:12] != b"\xabKTX 20\xbb\r\n\x1a\n":
        raise ValueError("invalid KTX2 header")
    if struct.unpack_from("<9I", data, 12) != (vk+transfer-1, 1, side, side, 0, 0, 1, count, 0):
        raise ValueError(f"expected complete {codec} {space} {side}px chain")
    dfd, size, kv, length, sgd, extra = struct.unpack_from("<4I2Q", data, 48)
    if (dfd != 80 + count*24 or size != 44 or sgd or extra
            or data[dfd+12:dfd+20] != bytes([model, 1, transfer, 0, block-1, block-1, 0, 0])
            or (kv, length) != (0, 0) and kv != dfd+size):
        raise ValueError("invalid KTX2 descriptor or non-straight alpha")

    # KTX2 stores the smallest mip first, with the index in reverse order.
    start = (dfd + size + length + 15) & ~15
    end = start
    for i in reversed(range(count)):
        n = (((side >> i) + block - 1) // block)**2 * 16
        if struct.unpack_from("<3Q", data, 80+i*24) != (end, n, n):
            raise ValueError(f"invalid KTX2 mip {i}")
        end += n
        if side >> i == target:
            stop = end
    if end != len(data):
        raise ValueError("invalid KTX2 payload size")
    if side == target:
        return data

    levels = target.bit_length()
    shift = 24 * (count-levels)
    result = bytearray(data[:80])
    struct.pack_into("<II", result, 20, target, target)
    struct.pack_into("<I", result, 40, levels)
    struct.pack_into("<III", result, 48, dfd-shift, size, kv-shift if kv else 0)
    # Re-align using the actual metadata end, without the old padding.
    marker = dfd + size + length
    new_start = (marker-shift+15) & ~15
    for i in range(levels):
        off, n, raw = struct.unpack_from("<3Q", data, 80+shift+24*i)
        result.extend(struct.pack("<3Q", off-start+new_start, n, raw))
    result.extend(data[dfd:marker])
    result.extend(bytes(new_start-len(result)))
    result.extend(data[start:stop])
    return bytes(result)
