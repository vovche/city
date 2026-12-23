// OKH-G3: tiler welds vertices (D20/D18), tiles on the 920 m city grid (D22), world.glb stays out of the client package (D36).
import { describe, expect, test } from "bun:test";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dequantize } from "@gltf-transform/functions";
import { MeshoptDecoder } from "meshoptimizer";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const HERE = join(import.meta.dir, "../generator");
const TILER = join(HERE, "tile_world.mjs");

/** A flat N x N grid of quads written as triangle soup (3 own vertices per triangle), like build_glb.py does. */
async function writeSoupWorld(dir: string, n = 40, cell = 2, material = "road_asphalt") {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const pos: number[] = [];
  const nrm: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => {
    for (const v of [a, b, c]) {
      pos.push(...v);
      nrm.push(0, 1, 0);
    }
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = i * cell - (n * cell) / 2,
        z = j * cell - (n * cell) / 2;
      tri([x, 0, z], [x, 0, z + cell], [x + cell, 0, z]);
      tri([x + cell, 0, z], [x, 0, z + cell], [x + cell, 0, z + cell]);
    }
  const prim = doc
    .createPrimitive()
    .setMaterial(doc.createMaterial(material))
    .setAttribute(
      "POSITION",
      doc
        .createAccessor()
        .setType("VEC3")
        .setArray(new Float32Array(pos))
        .setBuffer(buffer),
    )
    .setAttribute(
      "NORMAL",
      doc
        .createAccessor()
        .setType("VEC3")
        .setArray(new Float32Array(nrm))
        .setBuffer(buffer),
    );
  const mesh = doc.createMesh("ground").addPrimitive(prim);
  doc
    .createScene()
    .addChild(doc.createNode("static/okhtyrka/ground").setMesh(mesh));
  await new NodeIO().write(join(dir, "world.glb"), doc);
  const tris = pos.length / 9;
  writeFileSync(
    join(dir, "world.json"),
    JSON.stringify({
      bounds: { min: [-4620, 0, -4620], max: [4620, 100, 4620] },
      spawn: { x: 0, y: 0, z: 0, yaw: 0 },
      render: { triangles: tris },
    }),
  );
  return tris;
}

/** Ground plus oak-like trees (3 octahedron crowns each), one light-crown tree per c/d/e
 * material, and four big forest cones in one 24 m cell. */
async function writeCanopyWorld(dir: string) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const byMat = new Map<string, { pos: number[]; nrm: number[]; uv: number[] }>();
  const tri = (mat: string, a: number[], b: number[], c: number[], uvs?: [number, number][]) => {
    let g = byMat.get(mat);
    if (!g) byMat.set(mat, (g = { pos: [], nrm: [], uv: [] }));
    for (const [i, v] of [a, b, c].entries()) {
      g.pos.push(...v);
      g.nrm.push(0, 1, 0);
      g.uv.push(...(uvs?.[i] ?? [0, 0]));
    }
  };
  const octa = (mat: string, cx: number, base: number, cz: number, rx: number, ry: number, cy: number) => {
    const top = [cx, base + cy + ry, cz];
    const bot = [cx, base + cy - ry, cz];
    const eq = [
      [cx + rx, base + cy, cz],
      [cx, base + cy, cz + rx],
      [cx - rx, base + cy, cz],
      [cx, base + cy, cz - rx],
    ];
    for (let i = 0; i < 4; i++) {
      tri(mat, eq[i], eq[(i + 1) % 4], top);
      tri(mat, bot, eq[(i + 1) % 4], eq[i]);
    }
  };
  const cone = (mat: string, cx: number, cz: number, r: number, h: number, sides: number) => {
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides;
      const b = ((i + 1) * Math.PI * 2) / sides;
      tri(mat, [cx + r * Math.cos(a), 0, cz + r * Math.sin(a)], [cx + r * Math.cos(b), 0, cz + r * Math.sin(b)], [cx, h, cz]);
    }
  };
  // 10 oaks in the south half: main crown tree_canopy_b, two side crowns tree_canopy_a, plus a trunk box.
  for (const [x, z] of [
    [-30, -30], [-15, -30], [0, -30], [15, -30], [30, -30],
    [-30, -15], [-15, -15], [0, -15], [15, -15], [30, -15],
  ]) {
    octa("tree_canopy_b", x, 0, z, 2.3, 2.0, 3.0);
    octa("tree_canopy_a", x + 1.2, 0, z + 0.5, 1.5, 1.4, 3.4);
    octa("tree_canopy_a", x - 1.1, 0, z - 0.4, 1.4, 1.3, 2.6);
    cone("tree_trunk", x, z, 0.2, 2.5, 4);
  }
  // One tree per light crown (poplar c, birch d, apple e), same 3-octahedron shape as the
  // oaks one row north. Far must map every one of them to the dark tree_canopy_b
  // (FAR_CANOPY_DARK) and never emit the light material itself.
  for (const [x, mat] of [
    [-30, "tree_canopy_c"],
    [0, "tree_canopy_d"],
    [30, "tree_canopy_e"],
  ] as const) {
    octa(mat, x, 0, -45, 2.3, 2.0, 3.0);
    octa(mat, x + 1.2, 0, -44.5, 1.5, 1.4, 3.4);
    octa(mat, x - 1.1, 0, -45.4, 1.4, 1.3, 2.6);
    cone("tree_trunk", x, -45, 0.2, 2.5, 4);
  }
  // Four big 3-triangle forest cones whose centres share one 24 m far-impostor cell.
  cone("tree_canopy_a", 2, 2, 10, 10, 3);
  cone("tree_canopy_a", 2, 14, 10, 9, 3);
  cone("tree_canopy_b", 14, 2, 10, 11, 3);
  cone("tree_canopy_b", 14, 14, 10, 10, 3);
  // 5 photo-card pines (foliage_tree crossed planes, UV inside the pine atlas cell
  // index 5: col 1, row 1) along the north edge; far must impostor them, near must keep them.
  for (const x of [-30, -15, 0, 15, 30]) {
    const z = 30;
    for (const ang of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
      const dx = 2 * Math.cos(ang), dz = 2 * Math.sin(ang);
      const bl = [x - dx, 1.5, z - dz], br = [x + dx, 1.5, z + dz];
      const tr = [x + dx, 5.5, z + dz], tl = [x - dx, 5.5, z - dz];
      const u0 = 0.26, u1 = 0.49, v0 = 0.02, v1 = 0.48;
      tri("foliage_tree", bl, br, tr, [[u0, v0], [u1, v0], [u1, v1]]);
      tri("foliage_tree", bl, tr, tl, [[u0, v0], [u1, v1], [u0, v1]]);
    }
  }
  cone("road_asphalt", 0, 0, 0.1, 0.1, 3);
  let tris = 0;
  const scene = doc.createScene();
  for (const [mat, g] of byMat) {
    tris += g.pos.length / 9;
    const prim = doc
      .createPrimitive()
      .setMaterial(doc.createMaterial(mat))
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(g.pos)).setBuffer(buffer))
      .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(g.nrm)).setBuffer(buffer));
    if (g.uv.some((v) => v !== 0)) {
      prim.setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(g.uv)).setBuffer(buffer));
    }
    const mesh = doc.createMesh(mat).addPrimitive(prim);
    scene.addChild(doc.createNode(`static/okhtyrka/${mat}`).setMesh(mesh));
  }
  await new NodeIO().write(join(dir, "world.glb"), doc);
  writeFileSync(
    join(dir, "world.json"),
    JSON.stringify({
      bounds: { min: [-4620, 0, -4620], max: [4620, 100, 4620] },
      spawn: { x: 0, y: 0, z: 0, yaw: 0 },
      render: { triangles: tris },
    }),
  );
  return tris;
}

/** Two lone trees whose trunks start at y=0, metres below their crowns: an octahedron
 * crown (a, miny 3.5) on the first trunk and a 7-side cone crown (b, base y=4) on the
 * second, 100 m apart so no impostor cluster merges them. Grounding must seat both far
 * impostors on the trunk base (y=0 -> ring/bottom at -0.3), not on the crown bbox. */
async function writeGroundedWorld(dir: string) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const byMat = new Map<string, { pos: number[]; nrm: number[] }>();
  const tri = (mat: string, a: number[], b: number[], c: number[]) => {
    let g = byMat.get(mat);
    if (!g) byMat.set(mat, (g = { pos: [], nrm: [] }));
    for (const v of [a, b, c]) {
      g.pos.push(...v);
      g.nrm.push(0, 1, 0);
    }
  };
  const octa = (mat: string, cx: number, cz: number, rx: number, ry: number, cy: number) => {
    const top = [cx, cy + ry, cz];
    const bot = [cx, cy - ry, cz];
    const eq = [
      [cx + rx, cy, cz],
      [cx, cy, cz + rx],
      [cx - rx, cy, cz],
      [cx, cy, cz - rx],
    ];
    for (let i = 0; i < 4; i++) {
      tri(mat, eq[i], eq[(i + 1) % 4], top);
      tri(mat, bot, eq[(i + 1) % 4], eq[i]);
    }
  };
  const coneBase = (mat: string, cx: number, cz: number, r: number, baseY: number, h: number, sides: number) => {
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides;
      const b = ((i + 1) * Math.PI * 2) / sides;
      tri(
        mat,
        [cx + r * Math.cos(a), baseY, cz + r * Math.sin(a)],
        [cx + r * Math.cos(b), baseY, cz + r * Math.sin(b)],
        [cx, baseY + h, cz],
      );
    }
  };
  // Tree 1: trunk from the ground, octahedron crown floating at miny 3.5.
  coneBase("tree_trunk", 0, 0, 0.2, 0, 2.5, 4);
  octa("tree_canopy_a", 0, 0, 2.0, 1.5, 5.0);
  // Tree 2: trunk from the ground, 7-side cone crown with its ring at y=4.
  coneBase("tree_trunk", 100, 0, 0.2, 0, 2.5, 4);
  coneBase("tree_canopy_b", 100, 0, 2.0, 4, 5, 7);
  coneBase("road_asphalt", 50, 50, 0.1, 0, 0.1, 3);
  let tris = 0;
  const scene = doc.createScene();
  for (const [mat, g] of byMat) {
    tris += g.pos.length / 9;
    const prim = doc
      .createPrimitive()
      .setMaterial(doc.createMaterial(mat))
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(g.pos)).setBuffer(buffer))
      .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(g.nrm)).setBuffer(buffer));
    const mesh = doc.createMesh(mat).addPrimitive(prim);
    scene.addChild(doc.createNode(`static/okhtyrka/${mat}`).setMesh(mesh));
  }
  await new NodeIO().write(join(dir, "world.glb"), doc);
  writeFileSync(
    join(dir, "world.json"),
    JSON.stringify({
      bounds: { min: [-4620, 0, -4620], max: [4620, 100, 4620] },
      spawn: { x: 0, y: 0, z: 0, yaw: 0 },
      render: { triangles: tris },
    }),
  );
  return tris;
}

async function tile(dir: string, out: string, ...extra: string[]) {
  const p = Bun.spawn(
    [
      "bun",
      TILER,
      "--input",
      join(dir, "world.glb"),
      "--out",
      out,
      "--far",
      "--budget",
      "off",
      ...extra,
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  const code = await p.exited;
  if (code !== 0) throw new Error(await new Response(p.stderr).text());
  return JSON.parse(readFileSync(join(out, "chunks.json"), "utf8"));
}

async function counts(file: string) {
  await MeshoptDecoder.ready;
  const doc = await new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder })
    .read(file);
  let verts = 0,
    tris = 0;
  for (const m of doc.getRoot().listMeshes())
    for (const p of m.listPrimitives()) {
      verts += p.getAttribute("POSITION")!.getCount();
      tris += (p.getIndices()?.getCount() ?? 0) / 3;
    }
  return { verts, tris };
}

/** World-space triangle areas per material; tile nodes carry translation + uniform scale. */
async function areasByMaterial(file: string) {
  await MeshoptDecoder.ready;
  const doc = await new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder })
    .read(file);
  await doc.transform(dequantize());
  const out = new Map<string, { tris: number; maxArea: number }>();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const [tx, ty, tz] = node.getTranslation();
    const [sx, sy, sz] = node.getScale();
    for (const p of mesh.listPrimitives()) {
      const name = p.getMaterial()?.getName() ?? "";
      const pos = p.getAttribute("POSITION")!.getArray();
      const idx = p.getIndices()?.getArray();
      const tris = idx ? idx.length / 3 : pos.length / 9;
      const e = out.get(name) ?? { tris: 0, maxArea: 0 };
      e.tris += tris;
      for (let t = 0; t < tris; t++) {
        const ids = [0, 1, 2].map((k) => (idx ? idx[3 * t + k] : 3 * t + k));
        const [A, B, C] = ids.map((id) => [pos[3 * id] * sx + tx, pos[3 * id + 1] * sy + ty, pos[3 * id + 2] * sz + tz]);
        const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
        const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
        const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        if (area > e.maxArea) e.maxArea = area;
      }
      out.set(name, e);
    }
  }
  return out;
}

async function trisByMaterial(file: string) {
  await MeshoptDecoder.ready;
  const doc = await new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder })
    .read(file);
  const out = new Map<string, number>();
  for (const m of doc.getRoot().listMeshes())
    for (const p of m.listPrimitives()) {
      const name = p.getMaterial()?.getName() ?? "";
      out.set(name, (out.get(name) ?? 0) + (p.getIndices()?.getCount() ?? 0) / 3);
    }
  return out;
}

/** Triangle count and lowest POSITION vertex per material — the grounding half of the
 * far-impostor contract that per-material triangle counts alone cannot see. */
async function positionsByMaterial(file: string) {
  await MeshoptDecoder.ready;
  const doc = await new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder })
    .read(file);
  // The tiler writes meshopt-quantized positions under node transforms; without
  // dequantizing, getArray() returns the raw int16 codes (minY comes back as the -32767
  // sentinel), and dequantized values alone are local — so apply each node's world
  // matrix (column-major) to read Y in world space.
  await doc.transform(dequantize());
  const out = new Map<string, { tris: number; minY: number }>();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    for (const p of mesh.listPrimitives()) {
      const name = p.getMaterial()?.getName() ?? "";
      const pos = p.getAttribute("POSITION")!.getArray();
      let minY = Number.POSITIVE_INFINITY;
      for (let i = 0; i < pos.length; i += 3) {
        const wy = m[1] * pos[i] + m[5] * pos[i + 1] + m[9] * pos[i + 2] + m[13];
        if (wy < minY) minY = wy;
      }
      const tris = (p.getIndices()?.getCount() ?? pos.length / 3) / 3;
      const prev = out.get(name) ?? { tris: 0, minY: Number.POSITIVE_INFINITY };
      prev.tris += tris;
      prev.minY = Math.min(prev.minY, minY);
      out.set(name, prev);
    }
  }
  return out;
}

describe("OKH-G3", () => {
  const dir = mkdtempSync(join(tmpdir(), "okh-g3-"));
  const out = join(dir, "tiles");
  const manifest: { value?: any; srcTris?: number } = {};

  test("setup: tile a triangle-soup fixture", async () => {
    manifest.srcTris = await writeSoupWorld(dir);
    manifest.value = await tile(dir, out);
  }, 60_000);

  test("D20: near tiles are welded (vertices per triangle well below 3)", async () => {
    let verts = 0;
    let tris = 0;
    for (const c of manifest.value.chunks) {
      const r = await counts(join(out, c.glb));
      verts += r.verts;
      tris += r.tris;
    }
    expect(tris).toBe(manifest.srcTris!);
    expect(verts / tris).toBeLessThan(0.7);
  });

  test("D18/D19: far tiles really simplify a flat plane and report the simplified count", async () => {
    let near = 0;
    let far = 0;
    for (const c of manifest.value.chunks) {
      near += c.triangles;
      far += c.far.triangles;
      expect((await counts(join(out, c.far.glb))).tris).toBe(c.far.triangles);
    }
    expect(far / near).toBeLessThan(0.5);
  });

  test("far canopy impostors: oak crowns collapse to one diamond, big cones merge per 24 m cell, near is untouched", async () => {
    const cdir = mkdtempSync(join(tmpdir(), "okh-g3-canopy-"));
    const cout = join(cdir, "tiles");
    try {
      await writeCanopyWorld(cdir);
      const cm = await tile(cdir, cout);
      // The fixture crosses the x=0/z=0 tile lines, so aggregate over every chunk.
      const nearM = new Map<string, number>();
      const farM = new Map<string, number>();
      const addInto = (into: Map<string, number>, from: Map<string, number>) => {
        for (const [k, v] of from) into.set(k, (into.get(k) ?? 0) + v);
      };
      for (const c of cm.chunks) {
        addInto(nearM, await trisByMaterial(join(cout, c.glb)));
        addInto(farM, await trisByMaterial(join(cout, c.far.glb)));
        expect((await counts(join(cout, c.far.glb))).tris).toBe(c.far.triangles);
      }
      const canopy = (m: Map<string, number>) =>
        [...m.entries()].filter(([k]) => k.startsWith("tree_canopy")).reduce((s, [, v]) => s + v, 0);
      // Near keeps every crown: 10 oaks + 3 light-crown trees, 24 triangles each, + 4 big cones x 3.
      expect(canopy(nearM)).toBe(324);
      // The light crowns really are in the near fixture, one 24-triangle tree each, so
      // their absence from far below is the dark mapping at work, not a missing fixture.
      for (const m of ["tree_canopy_c", "tree_canopy_d", "tree_canopy_e"]) {
        expect(nearM.get(m)).toBe(24);
      }
      expect(nearM.get("tree_trunk")).toBeGreaterThan(0);
      // Photo cards: near keeps all 5 pines x 3 planes x 2 triangles; far impostors them
      // into tree_canopy_b cones (pine cell) and carries no foliage_tree at all.
      expect(nearM.get("foliage_tree")).toBe(30);
      expect(farM.get("foliage_tree") ?? 0).toBe(0);
      // Far keeps trunks out (FAR_SKIP) and replaces crowns with impostors only.
      // Impostors use the source facet counts (7-side cones, 8-triangle diamonds), so far
      // canopy is ~half of near here (146 vs 324), not the old quarter from 3-side cones.
      // Exact per material, derived from the fixture clusters: 10 oak clusters pick
      // canopy_a (side crowns out-tally the canopy_b main crown 16:8) = 80, the merged
      // big-cone cell ties a/b 6:6 and picks a = 7, the 3 light trees map c/d/e -> b = 24,
      // and the 5 pine-card clusters impostor to b cones = 35. Hence a=87, b=59.
      expect(farM.get("tree_trunk") ?? 0).toBe(0);
      expect(farM.get("tree_canopy_a")).toBe(87);
      expect(farM.get("tree_canopy_b")).toBe(59);
      expect(canopy(farM)).toBe(146);
      expect(canopy(farM)).toBeLessThan(canopy(nearM) * 0.5);
      // Dark only: no light crown material (c/d/e) survives into far at any count.
      const farCanopyMats = [...farM.keys()].filter((k) => k.startsWith("tree_canopy"));
      expect(farCanopyMats.every((k) => k === "tree_canopy_a" || k === "tree_canopy_b")).toBe(true);
    } finally {
      rmSync(cdir, { recursive: true, force: true });
    }
  }, 60_000);

  test("far impostors ground on their own trunk base, not on the crown bbox", async () => {
    const gdir = mkdtempSync(join(tmpdir(), "okh-g3-ground-"));
    const gout = join(gdir, "tiles");
    try {
      await writeGroundedWorld(gdir);
      const gm = await tile(gdir, gout);
      const nearPos = new Map<string, { tris: number; minY: number }>();
      const farPos = new Map<string, { tris: number; minY: number }>();
      const addPos = (
        into: Map<string, { tris: number; minY: number }>,
        from: Map<string, { tris: number; minY: number }>,
      ) => {
        for (const [k, v] of from) {
          const prev = into.get(k) ?? { tris: 0, minY: Number.POSITIVE_INFINITY };
          prev.tris += v.tris;
          prev.minY = Math.min(prev.minY, v.minY);
          into.set(k, prev);
        }
      };
      for (const c of gm.chunks) {
        addPos(nearPos, await positionsByMaterial(join(gout, c.glb)));
        // The tiler omits `far` for tiles whose far build is empty; the trees' own tile
        // is asserted present by the material checks below.
        if (c.far) addPos(farPos, await positionsByMaterial(join(gout, c.far.glb)));
      }
      // Near sanity: the source crowns float at miny 3.5 (octa) and base y=4 (cone).
      expect(nearPos.get("tree_canopy_a")!.tris).toBe(8);
      expect(nearPos.get("tree_canopy_a")!.minY).toBeCloseTo(3.5, 1);
      expect(nearPos.get("tree_canopy_b")!.tris).toBe(7);
      expect(nearPos.get("tree_canopy_b")!.minY).toBeCloseTo(4, 1);
      // Far: one 8-triangle diamond and one 7-side cone, both seated on the trunk base
      // (miny 0 -> -0.3). Dropping groundAt() would leave them at 3.5 / 4-0.5 instead.
      expect(farPos.get("tree_canopy_a")!.tris).toBe(8);
      expect(farPos.get("tree_canopy_a")!.minY).toBeCloseTo(-0.3, 1);
      expect(farPos.get("tree_canopy_b")!.tris).toBe(7);
      expect(farPos.get("tree_canopy_b")!.minY).toBeCloseTo(-0.3, 1);
    } finally {
      rmSync(gdir, { recursive: true, force: true });
    }
  }, 60_000);

  test("D22: default tiling is the 920 m city grid, not the 924 m world bounds", () => {
    expect(manifest.value.tileSize).toBe(920);
    expect(manifest.value.origin).toEqual([-4600, -4600]);
  });

  test("D36: build_world.py does not write world.glb into the client package", () => {
    const src = readFileSync(resolve(HERE, "build_world.py"), "utf8");
    expect(src).not.toMatch(/\(OUT\s*\/\s*'world\.glb'\)\.write_bytes/);
    expect(src).toMatch(/GATES_OUT\s*\/\s*'world\.glb'/);
  });

  test("far tiles keep the solid ground-floor grid: no merged mega-triangles in green_forest", async () => {
    // Regression (2026-12-15 overview patches): far simplification merged the flat
    // 33 m forest-floor grid into single facets up to ~15 600 m2 in the real package
    // (near max 652 m2), reading as large flat lime patches from a high overview.
    // Ground floors (green_*/ground_*) are exempt from far simplification, so far must
    // carry exactly the near triangles at the near grid size (2 m2 here), while a
    // road_asphalt plane in the same tiler still simplifies (test above).
    const gdir = mkdtempSync(join(tmpdir(), "okh-g3-ground-"));
    const gout = join(gdir, "tiles");
    try {
      const srcTris = await writeSoupWorld(gdir, 40, 2, "green_forest");
      const gm = await tile(gdir, gout);
      let near = { tris: 0, maxArea: 0 };
      let far = { tris: 0, maxArea: 0 };
      for (const c of gm.chunks) {
        const n = (await areasByMaterial(join(gout, c.glb))).get("green_forest");
        const f = (await areasByMaterial(join(gout, c.far.glb))).get("green_forest");
        if (n) { near.tris += n.tris; near.maxArea = Math.max(near.maxArea, n.maxArea); }
        if (f) { far.tris += f.tris; far.maxArea = Math.max(far.maxArea, f.maxArea); }
      }
      expect(near.tris).toBe(srcTris);
      expect(far.tris).toBe(near.tris);
      // source right triangles are 2 m2; quantization may wobble the measured area a little
      expect(far.maxArea).toBeLessThan(3);
      expect(far.maxArea).toBeLessThanOrEqual(near.maxArea * 1.5);
    } finally {
      rmSync(gdir, { recursive: true, force: true });
    }
  }, 60_000);

  test("cleanup", () => rmSync(dir, { recursive: true, force: true }));
});
