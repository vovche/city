#!/usr/bin/env python3
"""Extracts the three CC0 Innerscene Sam clips (idle, walk, run) as compact
retargetable local-rotation deltas for the 23-joint MakeHuman game-engine rig.

Run: python3 tools/people/extract_clips.py <sam.glb> <out.ts>
The output TS embeds base64 Float32 data; no runtime dependency on the 22 MB GLB.
"""
import base64
import json
import struct
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from rig_bones import KEEP_BONES  # noqa: E402

CLIP_NAMES = [("idle", "Idle_Standing"), ("walk", "Walk_Relaxed"), ("run", "Run")]
# Idle is slow: keep every third 30 fps key (10 fps); walk/run keep all 30 fps keys.
CLIP_STRIDE = {"idle": 3, "walk": 1, "run": 1}
COMPONENTS = {5126: ("f", 4), 5123: ("H", 2), 5125: ("I", 4), 5121: ("B", 1)}
NUM_COMPONENTS = {"SCALAR": 1, "VEC3": 3, "VEC4": 4, "MAT4": 16, "VEC2": 2}


def quat_mul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return np.array([
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    ], dtype=np.float32)


def quat_conj(q):
    return np.array([-q[0], -q[1], -q[2], q[3]], dtype=np.float32)


def quat_norm(q):
    n = float(np.linalg.norm(q))
    return q / n if n > 1e-8 else np.array([0, 0, 0, 1], dtype=np.float32)


def main():
    sam_path = Path(sys.argv[1])
    out_path = Path(sys.argv[2])
    data = sam_path.read_bytes()
    json_len = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + json_len])
    bin_off = 20 + json_len + 8
    views = doc["bufferViews"]
    accessors = doc["accessors"]

    def read_accessor(index):
        acc = accessors[index]
        view = views[acc["bufferView"]]
        off = bin_off + view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        fmt, size = COMPONENTS[acc["componentType"]]
        n = NUM_COMPONENTS[acc["type"]]
        stride = view.get("byteStride", size * n)
        out = np.zeros((acc["count"], n), dtype=np.float32)
        for i in range(acc["count"]):
            out[i] = struct.unpack_from("<" + fmt * n, data, off + i * stride)
        return out

    nodes = doc["nodes"]
    by_name = {n.get("name"): (i, n) for i, n in enumerate(nodes)}
    rest_rot = {}
    rest_trans = {}
    for name in KEEP_BONES:
        _, node = by_name[name]
        rest_rot[name] = quat_norm(np.array(node.get("rotation", [0, 0, 0, 1]), dtype=np.float32))
        rest_trans[name] = np.array(node.get("translation", [0, 0, 0]), dtype=np.float32)

    clips = {}
    for clip_key, anim_name in CLIP_NAMES:
        anim = next(a for a in doc["animations"] if a["name"] == anim_name)
        channels = {}
        for ch in anim["channels"]:
            node_name = nodes[ch["target"]["node"]].get("name")
            if node_name in KEEP_BONES:
                channels[(node_name, ch["target"]["path"])] = anim["samplers"][ch["sampler"]]
        # Main timeline: the longest input among this clip's channels (30 fps keys).
        best_times = None
        for sampler in channels.values():
            t = read_accessor(sampler["input"]).reshape(-1)
            if best_times is None or len(t) > len(best_times):
                best_times = t
        times = best_times
        stride = CLIP_STRIDE[clip_key]
        frame_indices = list(range(0, len(times), stride))
        if frame_indices[-1] != len(times) - 1:
            frame_indices.append(len(times) - 1)
        frames = len(frame_indices)

        def sample_channel(sampler, time_s):
            own_times = read_accessor(sampler["input"]).reshape(-1)
            out = read_accessor(sampler["output"])
            interp = sampler.get("interpolation", "LINEAR")
            if interp == "CUBICSPLINE":
                values = out[1::3]
            else:
                values = out
            if len(values) == 1 or time_s <= own_times[0] + 1e-6:
                return np.array(values[0], dtype=np.float32)
            if time_s >= own_times[-1] - 1e-6:
                return np.array(values[-1], dtype=np.float32)
            hi = int(np.searchsorted(own_times, time_s + 1e-6))
            hi = max(1, min(hi, len(own_times) - 1))
            lo = hi - 1
            span = own_times[hi] - own_times[lo]
            alpha = 0.0 if span <= 1e-9 else float((time_s - own_times[lo]) / span)
            if interp == "STEP":
                alpha = 0.0
            return np.array(values[lo] * (1 - alpha) + values[hi] * alpha, dtype=np.float32)

        rot = np.zeros((frames, len(KEEP_BONES), 4), dtype=np.float32)
        pelvis = np.zeros((frames, 3), dtype=np.float32)
        prev = {}
        for fi, key_idx in enumerate(frame_indices):
            time_s = float(times[key_idx])
            for bi, bone in enumerate(KEEP_BONES):
                sampler = channels.get((bone, "rotation"))
                if sampler is None:
                    delta = np.array([0, 0, 0, 1], dtype=np.float32)
                else:
                    val = sample_channel(sampler, time_s)
                    qa = quat_norm(val)
                    delta = quat_norm(quat_mul(qa, quat_conj(rest_rot[bone])))
                if bone in prev and float(np.dot(prev[bone], delta)) < 0:
                    delta = -delta
                prev[bone] = delta
                rot[fi, bi] = delta
            sampler = channels.get(("pelvis", "translation"))
            if sampler is not None:
                val = sample_channel(sampler, time_s)
                pelvis[fi] = val - rest_trans["pelvis"]
        dur = float(times[frame_indices[-1]])
        fps = (frames - 1) / dur if frames > 1 and dur > 0 else 30.0 / stride
        clips[clip_key] = {
            "fps": fps,
            "duration": dur,
            "frames": frames,
            "rot": rot,
            "pelvis": pelvis,
        }
        print(f"{clip_key}: {frames} frames, {dur:.3f}s, {fps:.1f} fps")

    # Pack: rot (frames*23*4) then pelvis (frames*3) per clip, base64 little-endian f32.
    b64 = {}
    for key, clip in clips.items():
        packed = np.concatenate([clip["rot"].ravel(), clip["pelvis"].ravel()]).astype("<f4")
        b64[key] = base64.b64encode(packed.tobytes()).decode("ascii")
    lines = [
        "// Generated by tools/people/extract_clips.py from the CC0 Innerscene «Sam» GLB.",
        "// Per-frame local rotation deltas (relative to rest) and pelvis translation deltas",
        "// for the 23-joint MakeHuman game-engine rig (23*4 floats + 3 pelvis floats per frame).",
        "export const PEOPLE_CLIPS_B64 = {",
    ]
    for key in ("idle", "walk", "run"):
        lines.append(f"  {key}: '{b64[key]}',")
    lines.append("} as const;")
    out_path.write_text("\n".join(lines) + "\n")
    print(f"wrote {out_path} ({out_path.stat().st_size} bytes)")
    for key, clip in clips.items():
        print(f"meta {key}: frames={clip['frames']} duration={clip['duration']}")


if __name__ == "__main__":
    main()
