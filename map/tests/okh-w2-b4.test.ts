// OKH-W2-B4 (B4 + D21): identical textures are written once to atlases/<sha>.<ext> and referenced by every tile.
import { describe, expect, test } from "bun:test";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import sharp from "sharp";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const TILER = join(import.meta.dir, "../generator/tile_world.mjs");
const CELL = 400; // m; 20 x 20 cells cover several 920 m tiles

async function writeWorld(dir: string): Promise<void> {
  const noise = Buffer.alloc(64 * 64 * 3);
  for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) >>> 24;
  const png = await sharp(noise, {
    raw: { width: 64, height: 64, channels: 3 },
  })
    .png()
    .toBuffer();
  const doc = new Document();
  const buffer = doc.createBuffer();
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  const n = 20;
  const tri = (a: number[], b: number[], c: number[]) => {
    for (const v of [a, b, c]) {
      pos.push(...v);
      nrm.push(0, 1, 0);
      uv.push((v[0]! % 7) / 7, (v[2]! % 5) / 5);
    }
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = i * CELL - (n * CELL) / 2;
      const z = j * CELL - (n * CELL) / 2;
      tri([x, 0, z], [x, 0, z + CELL], [x + CELL, 0, z]);
      tri([x + CELL, 0, z], [x, 0, z + CELL], [x + CELL, 0, z + CELL]);
    }
  const texture = doc
    .createTexture("kit-atlas")
    .setImage(new Uint8Array(png))
    .setMimeType("image/png");
  const material = doc.createMaterial("kit_atlas").setBaseColorTexture(texture);
  const acc = (type: "VEC3" | "VEC2", data: number[]) =>
    doc
      .createAccessor()
      .setType(type)
      .setArray(new Float32Array(data))
      .setBuffer(buffer);
  const prim = doc
    .createPrimitive()
    .setMaterial(material)
    .setAttribute("POSITION", acc("VEC3", pos))
    .setAttribute("NORMAL", acc("VEC3", nrm))
    .setAttribute("TEXCOORD_0", acc("VEC2", uv));
  doc
    .createScene()
    .addChild(
      doc
        .createNode("static/okhtyrka/kit")
        .setMesh(doc.createMesh("kit").addPrimitive(prim)),
    );
  await new NodeIO().write(join(dir, "world.glb"), doc);
  writeFileSync(
    join(dir, "world.json"),
    JSON.stringify({
      bounds: { min: [-4620, 0, -4620], max: [4620, 100, 4620] },
      spawn: { x: 0, y: 0, z: 0, yaw: 0 },
      render: { triangles: pos.length / 9 },
    }),
  );
}

async function run(dir: string, out: string, ...extra: string[]) {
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
  return { code, err: await new Response(p.stderr).text() };
}

const manifestOf = (out: string) =>
  JSON.parse(readFileSync(join(out, "chunks.json"), "utf8"));

function glbJson(file: string): any {
  const b = readFileSync(file);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8"));
}

const tileFiles = (out: string) =>
  readdirSync(out).filter((f) => /^okhtyrka-.*\.glb$/.test(f));

describe("OKH-W2-B4 shared atlases", () => {
  const dir = mkdtempSync(join(tmpdir(), "okh-w2-b4-"));
  const shared = join(dir, "shared");
  const embedded = join(dir, "embedded");
  const again = join(dir, "again");

  test("setup: tile the fixture shared, embedded and shared again", async () => {
    await MeshoptDecoder.ready;
    await writeWorld(dir);
    for (const [out, extra] of [
      [shared, []],
      [embedded, ["--embed-atlases"]],
      [again, []],
    ] as const) {
      const r = await run(dir, out, ...extra);
      if (r.code !== 0) throw new Error(r.err);
    }
  }, 120_000);

  test("tiles reference one external atlas file; no tile embeds image bytes", () => {
    const m = manifestOf(shared);
    expect(m.chunks.length).toBeGreaterThan(4);
    const uris = new Set<string>();
    for (const file of tileFiles(shared)) {
      const j = glbJson(join(shared, file));
      for (const image of j.images ?? []) {
        expect(image.bufferView).toBeUndefined();
        expect(image.uri).toMatch(/^atlases\/[0-9a-f]{16}\.(webp|jpg|png)$/);
        uris.add(image.uri);
      }
    }
    // near and far tiles hold a different encoding each, but never one copy per tile
    expect(uris.size).toBeLessThanOrEqual(2);
    expect(readdirSync(join(shared, "atlases")).sort()).toEqual(
      [...uris].map((u) => u.slice("atlases/".length)).sort(),
    );
    expect(m.atlases.map((a: { uri: string }) => a.uri).sort()).toEqual(
      [...uris].sort(),
    );
  });

  test("atlas files are content-addressed", () => {
    for (const a of manifestOf(shared).atlases as {
      uri: string;
      bytes: number;
    }[]) {
      const bytes = readFileSync(join(shared, a.uri));
      expect(bytes.length).toBe(a.bytes);
      expect(a.uri).toContain(
        createHash("sha256").update(bytes).digest("hex").slice(0, 16),
      );
    }
  });

  test("tile bytes shrink by the embedded atlas, triangle counts are unchanged", () => {
    const a = manifestOf(shared);
    const b = manifestOf(embedded);
    expect(a.totalTriangles).toBe(b.totalTriangles);
    expect(a.totalBytes).toBeLessThan(b.totalBytes);
    for (const c of a.chunks) {
      const e = b.chunks.find((x: { id: string }) => x.id === c.id);
      expect(c.bytes).toBeLessThan(e.bytes);
    }
  });

  test("--check passes, and fails when an atlas file is missing or corrupt", async () => {
    expect((await run(dir, shared, "--check")).code).toBe(0);
    const uri = manifestOf(shared).atlases[0].uri as string;
    const file = join(shared, uri);
    const good = readFileSync(file);
    writeFileSync(file, Buffer.concat([good, Buffer.from([1])]));
    const corrupt = await run(dir, shared, "--check");
    expect(corrupt.code).not.toBe(0);
    expect(corrupt.err).toContain("content hash");
    rmSync(file);
    const missing = await run(dir, shared, "--check");
    expect(missing.code).not.toBe(0);
    expect(missing.err).toContain(uri);
    writeFileSync(file, good);
  }, 60_000);

  test("embedded mode keeps the old self-contained tiles", async () => {
    expect(existsSync(join(embedded, "atlases"))).toBe(false);
    for (const file of tileFiles(embedded))
      for (const image of glbJson(join(embedded, file)).images ?? [])
        expect(image.uri).toBeUndefined();
    expect((await run(dir, embedded, "--embed-atlases", "--check")).code).toBe(
      0,
    );
  }, 60_000);

  test("deterministic: a second build is byte-identical", () => {
    const files = [
      ...tileFiles(shared),
      "chunks.json",
      ...readdirSync(join(shared, "atlases")).map((f) => `atlases/${f}`),
    ];
    for (const f of files) {
      expect(
        readFileSync(join(again, f)).equals(readFileSync(join(shared, f))),
      ).toBe(true);
    }
    expect(readdirSync(join(again, "atlases")).length).toBe(
      readdirSync(join(shared, "atlases")).length,
    );
  });

  test("cleanup", () => rmSync(dir, { recursive: true, force: true }));
});
