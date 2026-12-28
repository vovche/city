// All Babylon side-effect imports live here (docs/architecture.md).
import '@babylonjs/loaders/glTF/2.0/glTFLoader';
import { registerBuiltInGLTFExtensions } from '@babylonjs/loaders/glTF/2.0/Extensions/dynamic';
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/core/Materials/Textures/baseTexture.polynomial';
import './meshopt';

// Keep custom GLBs supported while loading extension code only when a model needs it.
registerBuiltInGLTFExtensions();
