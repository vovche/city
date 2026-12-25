// The shared interior builder, lit by the church's own light.
import {
  createBuilder as createIndoorBuilder,
  type Builder as IndoorBuilder,
} from '../indoor/builder';
import type { Region } from './atlas';
import { lightAt, type Zone } from './light';

export { add, cross, dot, scale, sub, unit } from '../indoor/builder';
export type { Paint, Rgb, Vertex } from '../indoor/builder';

export type Builder = IndoorBuilder<Zone>;
export const createBuilder = (white: Region): Builder =>
  createIndoorBuilder<Zone>(white, lightAt, 'nave');
