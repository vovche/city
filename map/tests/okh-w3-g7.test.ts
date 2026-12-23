// OKH-W3-G7: pieces of one material in a tile become one mesh (fewer draw calls), triangles are conserved.
import { describe, expect, test } from "bun:test";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const TILER = join(import.meta.dir, "../generator/tile_world.mjs");

/** [node name, material, x offset, with uv] */
const NODES: [string, string, number, boolean][] = [
  ["static/okhtyrka/green_grass", "green_grass", 100, true],
  ["static/asset/a", "landmark_trim", 110, true],
  ["static/asset/b", "landmark_trim", 120, true],
  ["static/okhtyrka/landmark_trim", "landmark_trim", 130, true],
  ["static/asset/c", "road_minor", 140, false],
  ["static/okhtyrka/road_minor", "road_minor", 150, false],
  ["static/okhtyrka/water", "water", 160, true],
];

async function writeWorld(dir: string): Promise<number> {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const mats = new Map<string, ReturnType<Document["createMaterial"]>>();
  const scene = doc.createScene();
  const acc = (type: "VEC3" | "VEC2", data: number[]) =>
    doc
      .createAccessor()
      .setType(type)
      .setArray(new Float32Array(data))
      .setBuffer(buffer);
  let tris = 0;
  for (const [name, material, x, uv] of NODES) {
    if (!mats.has(material)) mats.set(material, doc.createMaterial(material));
    const pos: number[] = [];
    const nrm: number[] = [];
    const uvs: number[] = [];
    for (let k = 0; k < 3; k++) {
      const o = x + k * 3;
      for (const v of [
        [o, 0, 0],
        [o, 0, 2],
        [o + 2, 0, 0],
      ]) {
        pos.push(...v);
        nrm.push(0, 1, 0);
        uvs.push(v[0]! % 1, v[2]! % 1);
      }
      tris++;
    }
    const prim = doc
      .createPrimitive()
      .setMaterial(mats.get(material)!)
      .setAttribute("POSITION", acc("VEC3", pos))
      .setAttribute("NORMAL", acc("VEC3", nrm));
    if (uv) prim.setAttribute("TEXCOORD_0", acc("VEC2", uvs));
    scene.addChild(
      doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)),
    );
  }
  await new NodeIO().write(join(dir, "world.glb"), doc);
  await Bun.write(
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
}

async function summary(file: string) {
  const doc = await new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder })
    .read(file);
  const nodes = doc.getRoot().listNodes();
  let tris = 0;
  const byMaterial = new Map<string, number>();
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) {
      tris +=
        (p.getIndices()?.getCount() ?? p.getAttribute("POSITION")!.getCount()) /
        3;
      const n = p.getMaterial()!.getName();
      byMaterial.set(n, (byMaterial.get(n) ?? 0) + 1);
    }
  return { names: nodes.map((n) => n.getName()).sort(), tris, byMaterial };
}

describe("OKH-W3-G7 mesh merge per material", () => {
  const dir = mkdtempSync(join(tmpdir(), "okh-w3-g7-"));
  const merged = join(dir, "merged");
  const again = join(dir, "again");
  const plain = join(dir, "plain");
  let source = 0;

  test("setup", async () => {
    await MeshoptDecoder.ready;
    source = await writeWorld(dir);
    await tile(dir, merged);
    await tile(dir, again);
    await tile(dir, plain, "--no-merge");
  }, 120_000);

  const tileFile = (out: string, far = false) => {
    const m = JSON.parse(readFileSync(join(out, "chunks.json"), "utf8"));
    expect(m.chunks.length).toBe(1);
    return join(out, far ? m.chunks[0].far.glb : m.chunks[0].glb);
  };

  test("one mesh per material, triangles conserved, names stay in the okhtyrka/asset namespace", async () => {
    const s = await summary(tileFile(merged));
    expect(s.tris).toBe(source);
    expect(s.names.length).toBe(4); // green_grass, landmark_trim, road_minor, water
    for (const count of s.byMaterial.values()) expect(count).toBe(1);
    for (const n of s.names) expect(n).toMatch(/^static\/(okhtyrka|asset)\//);
  });

  test("--no-merge keeps one mesh per source node", async () => {
    const s = await summary(tileFile(plain));
    expect(s.names.length).toBe(NODES.length);
    expect(s.tris).toBe(source);
  });

  test("far tile is merged too", async () => {
    const s = await summary(tileFile(merged, true));
    expect(s.names.length).toBeLessThanOrEqual(4);
    for (const count of s.byMaterial.values()) expect(count).toBe(1);
  });

  test("deterministic: two runs give identical tile bytes", () => {
    for (const far of [false, true])
      expect(
        readFileSync(tileFile(merged, far)).equals(
          readFileSync(tileFile(again, far)),
        ),
      ).toBe(true);
  });
});
