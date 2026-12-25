// The ground around cars, trains and people: the dark place under them, their shade in the sun and
// the light of the headlamps. Two draws of the page renderer after the streets, before Babylon draws
// the things themselves, so nothing has to be kept off the bodies.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { createCityProgram, type CityContext, type CityLayer } from '../city/city-layer';
import { FIRST_LAYER_UNIT } from '../city/texture-units';
import {
  PEOPLE_FRAGMENT,
  PEOPLE_VERTEX,
  VEHICLE_ATTRIBUTE,
  VEHICLE_FRAGMENT,
  VEHICLE_REACH_M,
  VEHICLE_VERTEX,
} from './babylon-light-shades-glsl';
import { VEHICLE_KIND } from './page-light-state';

/** Matrix, half width, half length, height, kind. */
const ROW_FLOATS = 20;
const MATRIX_FLOATS = 16;
/** Vehicles whose shades are drawn at the same time; a full street has about sixty. */
const MOST = 256;

/** A thing with a mesh of its own that throws the shade of a box, m. */
export interface ShadeSize {
  width: number;
  length: number;
  height: number;
}

export interface GroundShades extends CityLayer {
  clear(): void;
  /** One car: `from` holds its world matrix at `at`; sizes in model metres. */
  add(
    from: ArrayLike<number>,
    at: number,
    halfWidth: number,
    halfLength: number,
    height: number,
    kind: number,
  ): void;
  /** The shade of a box under every mesh, as long as it is shown. */
  follow(mesh: AbstractMesh, size: ShadeSize): void;
  /** How many rows of a crowd texture hold somebody; 0 forgets the texture. */
  setPeople(rows: RawTexture, count: number): void;
}

export function createGroundShades(context: CityContext): GroundShades {
  const { gl } = context;
  const defines = ['SUN_MAP'];
  const vehicles = createCityProgram(context, {
    name: 'vehicle-shades',
    vertex: VEHICLE_VERTEX,
    fragment: VEHICLE_FRAGMENT,
    defines,
  });
  const people = createCityProgram(context, {
    name: 'people-shades',
    vertex: PEOPLE_VERTEX,
    fragment: PEOPLE_FRAGMENT,
    defines,
    units: { uRows: FIRST_LAYER_UNIT },
  });
  const rows = new Float32Array(MOST * ROW_FLOATS);
  const buffer = gl.createBuffer();
  const vertices = gl.createVertexArray();
  const empty = gl.createVertexArray();
  context.raw(() => {
    gl.bindVertexArray(vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, rows.byteLength, gl.DYNAMIC_DRAW);
    for (const place of Object.values(VEHICLE_ATTRIBUTE)) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, 4, gl.FLOAT, false, ROW_FLOATS * 4, place * 16);
      gl.vertexAttribDivisor(place, 1);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  });
  const followed = new Map<AbstractMesh, ShadeSize>();
  let used = 0;
  const persons = new Map<RawTexture, number>();

  const add: GroundShades['add'] = (from, at, halfWidth, halfLength, height, kind) => {
    if (used >= MOST) return;
    const row = used++ * ROW_FLOATS;
    for (let i = 0; i < MATRIX_FLOATS; i++) rows[row + i] = from[at + i]!;
    rows[row + 16] = halfWidth;
    rows[row + 17] = halfLength;
    rows[row + 18] = height;
    rows[row + 19] = kind;
  };
  /** Cars come anew with every `clear`; the followed ones are added behind them. */
  function addFollowed(eye: ArrayLike<number>): void {
    for (const [mesh, size] of followed) {
      if (!mesh.isEnabled()) continue;
      const { m } = mesh.getWorldMatrix();
      const far = Math.hypot(m[12]! - eye[0]!, m[14]! - eye[2]!) > VEHICLE_REACH_M;
      if (far) continue;
      add(m, 0, size.width / 2, size.length / 2, size.height, VEHICLE_KIND.block);
    }
  }

  return {
    ready: () => [vehicles, people].map(program => program.ready()).every(Boolean),
    clear() {
      used = 0;
    },
    add,
    follow(mesh, size) {
      followed.set(mesh, size);
      mesh.onDisposeObservable.addOnce(() => void followed.delete(mesh));
    },
    setPeople(texture, count) {
      if (count > 0) persons.set(texture, count);
      else persons.delete(texture);
    },
    drawLate(view) {
      const cars = used;
      addFollowed(view.eye);
      const total = used;
      used = cars;
      if (!total && !persons.size) return;
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      if (total) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, rows, 0, total * ROW_FLOATS);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        gl.useProgram(vehicles.program);
        gl.bindVertexArray(vertices);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, total);
      }
      if (persons.size) {
        gl.useProgram(people.program);
        gl.activeTexture(gl.TEXTURE0 + FIRST_LAYER_UNIT);
        gl.bindVertexArray(empty);
        for (const [crowd, count] of persons) {
          const texture = crowd.getInternalTexture()?._hardwareTexture?.underlyingResource as
            WebGLTexture | undefined;
          if (!texture) continue;
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
        }
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vertices);
      gl.deleteVertexArray(empty);
      for (const { program } of [vehicles, people]) gl.deleteProgram(program);
      followed.clear();
      persons.clear();
    },
  };
}
