// The corners and triangles of all tree models on the GPU.
import { VERTEX, type TreeLibrary } from './tree-library';
import { TREE_ATTRIBUTE } from './tree-shaders';

export interface TreeGeometry {
  readonly vertices: WebGLVertexArrayObject;
  readonly bytes: number;
  dispose(): void;
}

export function createTreeGeometry(gl: WebGL2RenderingContext, library: TreeLibrary): TreeGeometry {
  const vertices = gl.createVertexArray();
  const vertexBuffer = gl.createBuffer();
  const indexBuffer = gl.createBuffer();
  gl.bindVertexArray(vertices);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, library.vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, library.indices, gl.STATIC_DRAW);
  const attribute = (at: number, size: number, type: number, unit: boolean, offset: number) => {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, type, unit, VERTEX.bytes, offset);
  };
  attribute(TREE_ATTRIBUTE.place, 4, gl.SHORT, false, VERTEX.place);
  attribute(TREE_ATTRIBUTE.bend, 2, gl.UNSIGNED_BYTE, true, VERTEX.sway);
  attribute(TREE_ATTRIBUTE.normal, 4, gl.BYTE, true, VERTEX.normal);
  attribute(TREE_ATTRIBUTE.uv, 2, gl.UNSIGNED_SHORT, false, VERTEX.uv);
  attribute(TREE_ATTRIBUTE.kind, 4, gl.UNSIGNED_BYTE, false, VERTEX.kind);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  return {
    vertices,
    bytes: library.vertices.byteLength + library.indices.byteLength,
    dispose() {
      gl.deleteBuffer(vertexBuffer);
      gl.deleteBuffer(indexBuffer);
      gl.deleteVertexArray(vertices);
    },
  };
}
