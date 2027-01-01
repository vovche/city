// The city under the player: drive.json, collision, water, parked cars and the tile registration
// that keeps them in step with streaming.
import { drawCrossings } from '../render/raised-crossings';
import { raisedCrossings } from './road-rules';
import { createWinterFir } from './winter-fir';
import { setIceWater } from '../season/ice';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { createCarFleet } from '../drive/car-fleet';
import { boxFromPose, createCityCollision } from '../drive/city-collision';
import { parseDriveSurface, type DriveSurface } from '../drive/drive';
import { createHelicopter } from '../drive/helicopter';
import { carQuads } from '../drive/helicopter-cars';
import { createHelicopterWorld } from '../drive/helicopter-obstacles';
import {
  HELIPAD,
  HELI_HALF_LENGTH_M,
  HELI_HALF_WIDTH_M,
  HELI_RUNTIME_ID,
} from '../drive/helicopter-site';
import { loadDriveData } from '../drive/drive-data';
import { createCityWalker, type CityWalker } from '../drive/onfoot';
import { climbWorld, type Roofs } from '../drive/climb-world';
import { roofHeights } from '../drive/roof-walk';
import { createParkedCars } from '../drive/parked-cars';
import { createParkedMask, hideBakedParkedCars } from '../drive/parked-mask';
import { createWaterField, waterTrianglesFromMeshes } from '../drive/water-field';
import { createGroundProbe } from '../render/pedestrian-ground';
import { createBridgeRailings } from '../render/bridge-railings';
import { createLadders } from '../drive/climb';
import LADDERS from '../drive/ladders.json';
import { createFireLadders } from '../render/fire-ladders';
import { loadCarLibrary, type CarLibrary } from '../traffic/car-library';
import { createCathedralSite } from '../site/cathedral/site';
import { createCinema } from './cinema';
import { createPlanetarium } from './planetarium';
import { createKnezhaPark } from '../site/knezha-park/site';
import { withFootbridge } from '../site/knezha-park/plan';
import { createPoliceCar, PATROL_MODELS } from '../police/police-car-mesh';
import { createLyceumSite } from '../site/lyceum/site';
import { createStationSite } from '../site/police/site';
import { createSchoolSite } from '../site/school-site';
import { effectLight } from './crashes';
import { cityWaterBed } from './city-downloads';
import { pageCars } from './page-cars';
import type { Session } from './session';
import { createStandTops } from './stand-tops';
import { AT_HOME, homeOnly } from './town';
import { isTileRegistered, rememberTile } from './tile-registry';

/** Tile id whose published centre is nearest to (x, z): regular city grid Voronoi cell. */
function tileIdFor(s: Session, x: number, z: number): string {
  let best = '';
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const { id, centre } of s.worldSource?.chunks ?? []) {
    const distance = Math.hypot(centre[0] - x, centre[1] - z);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = id;
    }
  }
  return best;
}

const railed = new WeakSet<Session>();

async function loadSurface(s: Session): Promise<DriveSurface> {
  const surface = parseDriveSurface(await loadDriveData(s.cityRoot + '/drive.json'));
  // The footbridge is a place of Okhtyrka.
  return AT_HOME ? withFootbridge(surface) : surface;
}

/** Collision, water, the walker and the parked cars; safe to call again, it only fills gaps. */
export async function ensureCityGround(
  s: Session,
): Promise<{ surface: DriveSurface; walker: CityWalker }> {
  // `??=` asks for the file only when nothing has set the surface, such as a preview of the editor.
  const surface = (s.surface ??= await loadSurface(s));
  const collision = (s.collision ??= createCityCollision(surface, s.nearProbe, (x, z, r, visit) =>
    s.survey?.visitFences(x, z, r, visit),
  ));
  s.city?.groundReady();
  const water = (s.water ??= createWaterField());
  setIceWater((x, z) => water.surfaceAt(x, z));
  const bed = cityWaterBed(s);
  // A preloaded bed may already be ready. Let the browser paint the loading screen
  // between collision setup and creating the fleet and sites, as a late bed would.
  if (!s.walker) await new Promise(done => setTimeout(done));
  water.setBed?.(await bed);
  s.surfaceIndex.setUnder?.((x, z, ground) => water.under?.(x, z, ground) ?? ground);
  s.fleet ??= createCarFleet(s.scene, { library: () => s.carLibrary });
  s.parkedMask ??= createParkedMask({
    tileIdFor: (x, z) => tileIdFor(s, x, z),
    meshesOf: id => s.world?.chunkMeshes.get(id),
    baseHeight: (x, z) => s.collision?.heightAt(x, z) ?? 0,
  });
  const classic = s.city ? null : createGroundProbe(s.scene);
  const standTops = createStandTops(s);
  let roofs: Roofs | null = null;
  const walker = (s.walker ??= createCityWalker(
    collision,
    water,
    classic
      ? (x, z) => {
          const drawn = classic.surfaceYAt(x, z);
          return drawn === null ? null : (water.under?.(x, z, drawn) ?? drawn);
        }
      : s.surfaceIndex.heightAt,
    () => (s.playerCamera.body.hipM() ?? 0.85) / 0.85,
    (x, z) => s.survey?.heightAt(x, z) ?? null,
    () => {
      const { helicopter } = s;
      // Not in handcuffs, not in the yard of the station and not out of a scene.
      if (!helicopter || s.law?.detained() || s.stage || s.impacts.kind()) return null;
      const pose = helicopter.pose();
      const box = boxFromPose(pose.x, pose.z, pose.yaw, HELI_HALF_LENGTH_M, HELI_HALF_WIDTH_M);
      const world = (roofs ??= climbWorld(helicopter.world, standTops));
      return { roofs: world, heights: () => roofHeights(world, pose, box) };
    },
  ));
  attachParkedCars(s);
  registerLoadedTiles(s);
  if (!railed.has(s)) {
    railed.add(s);
    if (AT_HOME) s.onDispose(createKnezhaPark(s.scene, s.surfaceIndex));
    if (!s.editor && s.params.mode !== 'build')
      s.onDispose(
        drawCrossings(
          s.scene,
          s.surfaceIndex,
          raisedCrossings(s),
          (x, z) => s.nearProbe?.(x, z) ?? true,
          s.city?.renderer,
        ),
      );
    const railings = (s.railings = createBridgeRailings(s.scene, surface.railings ?? []));
    s.onDispose(() => {
      railings.dispose();
      s.railings = null;
      railed.delete(s);
    });
  }
  if (!s.helicopter && s.params.mode !== 'build') {
    const helicopter = createHelicopter(s.scene, {
      world: createHelicopterWorld({
        surface,
        groundAt: (x, z) => s.survey?.heightAt(x, z) ?? collision.heightAt(x, z),
        deckAt: (x, z) => collision.deckAt(x, z),
        treesInBox: (minX, minZ, maxX, maxZ) => s.zp.treesInBox(minX, minZ, maxX, maxZ),
        ...(s.city && { drawnRoof: s.lowRoofs.topAt }),
        carsNear: (x, z, reach) => carQuads(collision, x, z, reach),
      }),
      effects: { audio: s.audio, quality: s.quality.get(), light: effectLight(s) },
    });
    s.helicopter = helicopter;
    s.playerCamera.setWalls(helicopter.world.wallLimit);
    collision.addRuntime(
      HELI_RUNTIME_ID,
      boxFromPose(HELIPAD.x, HELIPAD.z, HELIPAD.yaw, HELI_HALF_LENGTH_M, HELI_HALF_WIDTH_M),
    );
    s.onDispose(() => {
      s.playerCamera.setWalls(undefined);
      s.helicopter?.dispose();
      s.helicopter = null;
    });
  }
  if (!s.ladders) {
    s.ladders = createLadders(homeOnly(LADDERS), s.helicopter?.world);
    const ladders = createFireLadders(s.scene, s.ladders.all, (x, z) => collision.heightAt(x, z));
    s.onDispose(() => {
      ladders.dispose();
      s.ladders = null;
    });
  }
  // The detailed sites stand in Okhtyrka.
  if (!AT_HOME) return { surface, walker };
  if (!s.school && s.params.mode !== 'build') {
    const school = createSchoolSite({
      scene: s.scene,
      getRenderer: () => s.city?.renderer ?? null,
      ownTrees: !s.city,
      isActive: () => s.site !== null && s.site === s.school,
      quality: () => s.quality.get(),
      time: () => s.params.time,
      setGround: ground => s.surfaceIndex.setOverlay(ground),
    });
    s.school = school;
    s.onDispose(() => {
      school.dispose();
      if (s.school === school) s.school = null;
    });
  }
  if (!s.cathedral && s.params.mode !== 'build') {
    let watching = false;
    const cathedral = createCathedralSite({
      elapsed: s.friends?.clock.elapsed,
      candleHost: {
        pay: cost => s.economy?.ticket(cost) ?? false,
        say: line => s.economy?.say(line),
        pose: s.playerCamera.body.candle,
        hand: (out, rotation) => s.playerCamera.body.handAt(0, out, rotation),
        look: yaw => {
          s.emotes?.stop();
          s.playerCamera.body.stop();
          s.input.setLook(yaw, 0);
        },
        view(shot) {
          document.body.classList.toggle('bell--offering', !!shot);
          s.playerCamera.setScene(shot);
        },
        get storage() {
          try {
            return localStorage;
          } catch {
            return null;
          }
        },
      },
      visitor: {
        scarf: s.playerCamera.body.needsScarf,
        pray: s.playerCamera.body.pray,
        watch(on) {
          if (on && s.playerCamera.shown === 'first') {
            s.playerCamera.borrow('third');
            watching = true;
          } else if (!on && watching) {
            watching = false;
            s.playerCamera.borrow(null);
          }
        },
      },
      scene: s.scene,
      groundAt: (x, z) => collision.heightAt(x, z),
      isActive: () => s.site !== null && s.site === s.cathedral,
      quality: () => s.quality.get(),
      setTownPaused: paused => s.city?.renderer.setPaused(paused),
      setCameraClip: clip => s.playerCamera.setClip(clip),
    });
    s.cathedral = cathedral;
    s.onDispose(() => {
      cathedral.dispose();
      if (s.cathedral === cathedral) s.cathedral = null;
    });
  }
  if (!s.lyceum && s.params.mode !== 'build') {
    const lyceum = createLyceumSite({
      scene: s.scene,
      groundAt: (x, z) => collision.heightAt(x, z),
      isActive: () => s.site !== null && s.site === s.lyceum,
      quality: () => s.quality.get(),
      setTownPaused: paused => s.city?.renderer.setPaused(paused),
      setCameraClip: clip => s.playerCamera.setClip(clip),
    });
    s.lyceum = lyceum;
    s.onDispose(() => {
      lyceum.dispose();
      if (s.lyceum === lyceum) s.lyceum = null;
    });
  }
  if (!s.station && s.params.mode !== 'build') {
    const station = createStationSite({
      scene: s.scene,
      groundAt: (x, z) => collision.heightAt(x, z),
      isActive: () => s.site !== null && s.site === s.station,
      quality: () => s.quality.get(),
      setTownPaused: paused => s.city?.renderer.setPaused(paused),
      setCameraClip: clip => s.playerCamera.setClip(clip),
      addSolid: box => collision.addSolid(box),
      detained: () => s.law?.detained() ?? false,
      night: () => (s.dayCycle?.state().time ?? s.params.time) === 'night',
      cars: {
        createCar: index =>
          s.fleet &&
          createPoliceCar(
            s.scene,
            s.fleet,
            s.carLibrary?.specs ?? [],
            'police',
            PATROL_MODELS[index % PATROL_MODELS.length],
          ),
        placeCar(car, x, y, z, yaw) {
          s.fleet!.setPose(car.mesh, x, y, z, yaw);
          const parked = { car, x, y, z, yaw };
          s.stationPatrols.push(parked);
          car.mesh.onDisposeObservable.addOnce(() => {
            const index = s.stationPatrols.indexOf(parked);
            if (index >= 0) s.stationPatrols.splice(index, 1);
          });
        },
      },
    });
    s.station = station;
    s.onDispose(() => {
      station.dispose();
      if (s.station === station) s.station = null;
    });
  }
  if (!s.cinema && s.params.mode !== 'build') {
    createCinema(s, collision);
    createWinterFir(s, collision);
    createPlanetarium(s, collision);
  }
  return { surface, walker };
}

/** Tiles that streaming or an earlier call has registered in the same services are skipped. */
export function registerLoadedTiles(s: Session): void {
  for (const [id, meshes] of s.world?.chunkMeshes ?? []) registerTile(s, id, meshes);
}

function registerTile(s: Session, id: string, meshes: readonly AbstractMesh[]): void {
  const services = { ground: s.surfaceIndex, water: s.water, mask: s.parkedMask };
  if (isTileRegistered(meshes, services)) return;
  // Licensed parked cars own the footprints; the baked generator boxes never show.
  hideBakedParkedCars(meshes);
  s.parkedCars?.applyTile(meshes);
  s.parkedCars?.refreshBounds(s.surfaceIndex.addTile(id, meshes));
  if (!s.water) return;
  s.water.addTile(id, waterTrianglesFromMeshes(meshes));
  s.parkedMask?.applyTile(id);
  // Without parked cars the optional call above skipped its argument, the ground index, as well:
  // such a tile is not finished and comes again with the next call.
  if (s.parkedCars) rememberTile(meshes, services);
}

/** Needs both the car models and drive.json; whichever arrives last calls it. */
export function attachParkedCars(s: Session): void {
  if (s.parkedCars || !s.collision || !s.surface || !s.carLibrary) return;
  s.parkedCars = createParkedCars(s.scene, s.surface, s.carLibrary, {
    fitBody: s.collision.fitParked,
    baseHeight: (x, z) => s.collision?.heightAt(x, z) ?? 0,
    surface: s.surfaceIndex,
    onProblem: message => console.warn(message),
  });
  for (const [, meshes] of s.world?.chunkMeshes ?? []) s.parkedCars.applyTile(meshes);
}

const libraries = new WeakMap<Session, Promise<CarLibrary>>();

/** One download of the car models per session. */
export function loadCars(s: Session): Promise<CarLibrary> {
  let loading = libraries.get(s);
  if (!loading) {
    const models =
      pageCars(s)?.library ??
      loadCarLibrary(s.scene, { onProblem: message => console.warn(message) });
    loading = models.then(library => {
      s.carLibrary = library;
      attachParkedCars(s);
      return library;
    });
    loading.catch(error => {
      console.warn(`cars: ${error instanceof Error ? error.message : String(error)}`);
    });
    libraries.set(s, loading);
  }
  return loading;
}
