// The same discs the weather director builds for the classic renderer.
// Draw once after the road so the stones can use the town's scan and light maps.
import type { RoadSpotMesh } from '../../../weather/road-spots';
import { createCityProgram, type CityContext, type CityLayer } from '../city-layer';
import type { PassStats } from '../city-pass';
import { ROAD_SPOT_FRAGMENT, ROAD_SPOT_VERTEX } from '../shaders/ground/road-spot';
import { bindStreet, STREET_UNITS } from '../street-sampling';

export interface RoadSpots extends CityLayer {
  visible: boolean;
  raining: boolean;
  replace(mesh: RoadSpotMesh): void;
}

const STRIDE = 8; // xyz, local uv, seed, depth / radius, radius in metres

export function createRoadSpots(context: CityContext, stats: PassStats): RoadSpots {
  const { gl, raw, street } = context;
  const program = createCityProgram(context, {
    name: 'potholes and puddles',
    vertex: ROAD_SPOT_VERTEX,
    fragment: ROAD_SPOT_FRAGMENT,
    defines: ['SUN_MAP'],
    units: STREET_UNITS,
  });
  const { vao, vertices, order } = raw(() => {
    const vao = gl.createVertexArray();
    const vertices = gl.createBuffer(),
      order = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    let offset = 0;
    for (const [location, width] of [3, 2, 3].entries()) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, width, gl.FLOAT, false, STRIDE * 4, offset);
      offset += width * 4;
    }
    gl.bindVertexArray(null);
    return { vao, vertices, order };
  });
  let pending: RoadSpotMesh | null = null;
  let count = 0;
  let bytes = 0;
  const release = context.memory.add('layers', 'вибоїни та калюжі', () => bytes);

  function upload({ positions, uvs, holes, indices }: RoadSpotMesh) {
    // At most two 13-vertex discs per 6 m square in a 17×17 neighbourhood.
    // The local list is rebuilt every 8 m, not every frame.
    const corners = positions.length / 3;
    const data = new Float32Array(corners * STRIDE);
    for (let i = 0; i < corners; i++) {
      const row = i * STRIDE;
      for (let j = 0; j < 3; j++) {
        data[row + j] = positions[3 * i + j]!;
        data[row + 5 + j] = holes[3 * i + j]!;
      }
      data[row + 3] = uvs[2 * i]!;
      data[row + 4] = uvs[2 * i + 1]!;
    }
    const ids = new Uint16Array(indices);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ids, gl.DYNAMIC_DRAW);
    gl.bindVertexArray(null);
    count = ids.length;
    bytes = data.byteLength + ids.byteLength;
  }

  function draw(measure: boolean) {
    if (!layer.visible || count === 0) return;
    gl.useProgram(program.program);
    if (street) {
      bindStreet(gl, program, street);
      gl.uniform1f(program.uniform('uRoadRain'), Number(layer.raining));
    }
    gl.bindVertexArray(vao);
    gl.enable(gl.BLEND);
    // Keep the alpha used by water and other effects in the final pass.
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    if (measure) {
      stats.draws++;
      stats.runs++;
      stats.triangles += count / 3;
    }
  }

  const layer: RoadSpots = {
    visible: false,
    raining: false,
    ready: program.ready,
    replace(mesh) {
      pending = mesh;
    },
    prepare() {
      if (!pending) return;
      upload(pending);
      pending = null;
    },
    drawLate: () => draw(true),
    drawRear: () => draw(false),
    dispose() {
      release();
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(order);
      gl.deleteProgram(program.program);
    },
  };
  return layer;
}
