import { EMPTY_CONFIG, type GameConfig, type ManagedSettings } from '../operations/config';
// The one mutable state of a running game, shared by the small modules in this folder.
// Nothing here has behaviour beyond trivial queries: look for that in the module named after it.
import { DEFAULT_SCENARIOS, type ScenarioChoices } from '../scenarios/scenarios';
import type { SurveyStream } from './survey-stream';
import { TOWN } from './town';
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { AudioEngine } from '../audio/engine';
import type { BuildMode } from '../build/editor-types';
import type { createFreeCamera } from '../camera/free-camera';
import type { createPlayerCamera } from '../camera/player-camera';
import type { CarFleet } from '../drive/car-fleet';
import type { CityCollision, NearProbe } from '../drive/city-collision';
import type { EnterCandidate } from '../drive/city-enter';
import type { PostArm } from '../inspection/arm';
import type { CrossingDynamics } from '../drive/crossing-dynamics';
import type { DriveMode, DriveSurface } from '../drive/drive';
import type { PhysicsChoice } from '../drive/realistic';
import type { DriftEffects } from '../drive/drift-effects';
import type { Destruction } from '../destruction/destruction';
import type { PropTown } from '../destruction/prop-stage';
import type { CityWalker } from '../drive/onfoot';
import type { ParkedCars } from '../drive/parked-cars';
import type { ParkedMask } from '../drive/parked-mask';
import type { StreetLocator } from '../drive/street-locator';
import { createLowRoofs } from '../drive/low-roofs';
import { createSurfaceIndex } from '../drive/surface-index';
import type { VisitTops } from '../drive/tops';
import type { WaterField } from '../drive/water-field';
import type { BridgeRailings } from '../render/bridge-railings';
import type { PlayerState } from '../game/state';
import { DEFAULT_LOOK, type PlayerLook } from '../render/avatars/player-look';
import type { createPlayerInput } from '../input/player-input';
import type { CityPedestrians } from '../render/city-pedestrians';
import type { Helicopter } from '../drive/helicopter';
import type { HeroLodManager, HeroState } from '../render/hero-lod';
import type { CathedralSite } from '../site/cathedral/site';
import type { CinemaSite } from '../site/cinema/site';
import type { PlanetariumSite } from '../site/planetarium/site';
import type { LyceumSite } from '../site/lyceum/site';
import type { StationSite } from '../site/police/site';
import type { SchoolSite } from '../site/school-site';
import type { WalkSite } from '../site/walk-site';
import type { LayerController, LayerState } from '../render/layers';
import type { Lighting } from '../render/lighting';
import type { Pace } from '../render/pace/pace';
import type { QualityControl } from '../render/quality';
import type { Quality } from '../render/quality-levels';
import type { LoadedWorld, WorldSource } from '../render/world';
import type { CarLibrary } from '../traffic/car-library';
import type { CarKind } from '../traffic/car-model';
import type { CityTraffic } from '../traffic/traffic';
import type { Diagnostics } from '../ui/diagnostics';
import type { Hud } from '../ui/hud';
import type { Dashboard } from '../ui/dashboard/dashboard';
import type { TouchControls } from '../ui/touch-controls';
import type { Brawl } from './brawl';
import type { Buses } from './buses';
import type { Stage } from './car-entry';
import type { CityImpacts } from './city-impacts';
import type { Economy } from './economy';
import type { TreeSearch } from '../render/forest/forest-layer';
import type { Holiday } from './holiday';
import type { DrivingExam } from './driving-exam';
import type { BungeePlay } from './bungee-play';
import type { CastleGate } from './castle-gate';
import type { Orders } from './orders';
import type { AirRace } from './air-race';
import type { GliderPlay } from './glider-play';
import type { StadiumKicks } from './stadium-kicks';
import type { Arena } from './arena';
import type { Night } from '../render/city/night/night';
import type { Emotes } from './emotes';
import type { Pumps } from './pumps';
import type { PumpPlace } from './pump-things';
import type { Law } from './law';
import type { Rescue } from './rescue';
import type { Sinking } from './sinking';
import type { Birds } from './birds';
import type { Boating } from './boating';
import type { Vitals } from './vitals';
import type { Ladders } from '../drive/climb';
import type { Rides } from './rides';
import type { Suspension } from './suspension';
import type { PageCity } from './page-city';
import type { TileStreamer } from './page-streamer';
import type { TimeChoice } from './day-clock';
import type { DayCycle } from './day-cycle';
import type { AppParams } from './params';
import type { PlayStats } from './play-stats';
import type { Replays } from './replays';
import type { Restart } from './restart';
import type { Resume } from './resume';
import type { ZpLook } from './zp-look';

export const CITY_ROOT = TOWN.root;

/** A panel or text field that owns the keyboard while it is open or focused. */
export type KeyboardOwner =
  | 'appearance'
  | 'settings'
  | 'map'
  | 'map-input'
  | 'coordinates-input'
  | 'radio-input'
  | 'emotes'
  | 'cinema'
  | 'shop'
  | 'bag'
  | 'orders'
  | 'exam'
  | 'castle'
  | 'kicks'
  | 'arena'
  | 'quest'
  | 'quiz'
  | 'race'
  | 'replay'
  | 'chat';

export interface DrivenCar {
  kind: CarKind;
  paint: number;
  model?: string;
  mesh: Mesh;
  source: 'free' | 'runtime' | 'parked' | 'traffic';
  /** Tells this very car from the others, also on the next visit: its radio is remembered. */
  key: string;
}

/** The car the drive page starts in. */
export const START_CAR_KEY = 'start';

export interface LayerControls {
  get(): LayerState;
  set(id: keyof LayerState, on: boolean): void;
}

export class Session {
  operations: GameConfig = EMPTY_CONFIG;
  managedSettings: ManagedSettings = {};
  friends: Awaited<ReturnType<typeof import('../friends/game').enter>> | null = null;
  readonly kiosks: { x: number; z: number; kind: 'kiosk_a' | 'kiosk_b' }[] = [];
  /** The street pumps that are there so far (pump-things.ts). */
  readonly pumpPlaces: PumpPlace[] = [];
  // Created before the first frame (app.ts), in this order.
  scene!: Scene;
  engine!: Engine;
  lighting!: Lighting;
  free!: ReturnType<typeof createFreeCamera>;
  playerCamera!: ReturnType<typeof createPlayerCamera>;
  input!: ReturnType<typeof createPlayerInput>;
  impacts!: CityImpacts;
  touchControls!: TouchControls;
  hud!: Hud;
  /** Top-right button row of the HUD. */
  hudTop!: HTMLElement;
  settings!: Dashboard;
  quality!: QualityControl;
  audio!: AudioEngine;
  layerControls!: LayerControls;
  zp!: ZpLook;

  /** Frame times and what the picture gives up for them; null on the classic path. */
  pace: Pace | null = null;
  restart!: Restart;
  /** Stop this session until a new page owns the WebGL context. */
  readonly graphicsLost = new AbortController();
  get contextLost(): boolean {
    return this.graphicsLost.signal.aborted;
  }
  /** The place the page left a moment ago, see `restart.ts`. */
  resume: Resume | null = null;
  /** The level for «Авто». */
  autoQuality: Quality = 'medium';
  /** Why the classic renderer draws although pages were asked for. */
  classicReason: string | null = null;

  diagnostics: Diagnostics | null = null;
  layers: LayerController | null = null;

  // Player
  /** True on foot or in a car; false for the free camera and the map editor. */
  walk = true;
  /** While the first car loads the walker is only a placeholder. */
  startingInCar = false;
  driveActive = false;
  previous: PlayerState | null = null;
  current: PlayerState | null = null;
  look: PlayerLook = DEFAULT_LOOK;
  /** A scene that moves the player now, such as getting into a car: the keys wait. */
  stage: Stage | null = null;
  /** Fights with passers-by and the moves the player shows; they steer the walker too. */
  brawl: Brawl | null = null;
  emotes: Emotes | null = null;
  /** Drinking at a street pump; it steers the walker for a moment too. */
  pumps: Pumps | null = null;
  /** Police and the wanted level; the saved option «Поліція». */
  law: Law | null = null;
  /** What the hang glider's instruments show while it is in use (glider-play.ts). */
  gliding: { kmh: number; metres: number } | null = null;
  glider: GliderPlay | null = null;
  /** The race under the Strimka Lan bridge of Kamianets (air-race.ts). */
  race: AirRace | null = null;
  /** Fire ladders of the town (ladder-climb.ts). */
  ladders: Ladders | null = null;
  /** Bicycles and scooters (rides.ts). */
  rides: Rides | null = null;
  /** City and intercity buses (buses.ts). */
  buses: Buses | null = null;
  /** The driven car going down in the river (sinking.ts). */
  sinking: Sinking | null = null;
  /** The rowing boats of the rivers (boating.ts). */
  boating: Boating | null = null;
  /** Health of the player (vitals.ts). */
  vitals: Vitals | null = null;
  /** Wear and repair of the driven car (suspension.ts). */
  suspension: Suspension | null = null;
  /** Money, hunger and the bag of food (economy.ts). */
  economy: Economy | null = null;
  standingTrees: TreeSearch | null = null;
  /** The day of the calendar and its quest (holiday.ts). */
  holiday: Holiday | null = null;
  /** Work for hire: the order the player drives (orders.ts). */
  orders: Orders | null = null;
  /** The exam of the driving school (driving-exam.ts). */
  exam: DrivingExam | null = null;
  castleGate: CastleGate | null = null;
  bungee: BungeePlay | null = null;
  /** Five shots at the goal of the stadium (stadium-kicks.ts). */
  kicks: StadiumKicks | null = null;
  /** Lights of the evening on the pages of the town; null in the classic renderer. */
  townLights: Night['lights'] | null = null;
  /** Bouts on the ring of the roundabout (arena.ts). */
  arena: Arena | null = null;
  watchingFootball = false;
  get indoors() {
    return !!this.site && !this.boating?.aboard();
  }
  get localHud() {
    return this.watchingFootball || this.indoors;
  }
  rescue: Rescue | null = null;
  /** What the player has switched on in the list of scenarios (scenarios/scenarios.ts). */
  scenarios: ScenarioChoices = { ...DEFAULT_SCENARIOS };
  intakeActive = false;
  inspectorWatching: (() => boolean) | null = null;
  mockInspector: (() => void) | null = null;
  cancelInspection: (() => void) | null = null;
  patrolAttempt = false;
  localCarPassenger: (() => boolean) | null = null;
  localPassengerModel: (() => string | undefined) | null = null;
  /** Guarded cars outside the station, also selectable while on foot. */
  stationPatrols: {
    car: import('../police/police-car-mesh').PoliceCar;
    x: number;
    y: number;
    z: number;
    yaw: number;
  }[] = [];
  /** The saved option «Фізика водіння». */
  physics: PhysicsChoice = 'real';
  /** Smoke over the chimneys in winter, by the player's settings. */
  smoke = true;
  /** Recording and showing the epic moments (replays.ts). */
  replays: Replays | null = null;
  /** Anonymous statistics; null where nothing is counted (play-stats.ts). */
  stats: PlayStats | null = null;
  /** Materials whose shader did not compile, so far. */
  shaderErrors: () => number = () => 0;
  pitch = 0;
  sequence = 0;
  /** Held on-screen fly buttons, read by the free camera every frame. */
  readonly flyTouch = { up: false, down: false, boost: false };
  /** Last rendered frame, ms: the city streamer defers imports when it is over its budget. */
  lastFrameMs = 0;

  // City
  world: LoadedWorld | null = null;
  /** The town as pages; null on the classic path. */
  city: PageCity | null = null;
  worldSource: WorldSource | null = null;
  cityRoot = CITY_ROOT;
  surface: DriveSurface | null = null;
  collision: CityCollision | null = null;
  water: WaterField | null = null;
  railings: BridgeRailings | null = null;
  walker: CityWalker | null = null;
  streetLocator: StreetLocator | null = null;
  /** Rendered ground/road/track surfaces of the loaded tiles, shared by parked and traffic cars. */
  readonly surfaceIndex = createSurfaceIndex();
  /** Drawn roofs of the loaded tiles that are low enough to climb. */
  readonly lowRoofs = createLowRoofs();
  /** Yard things that stand near a point and can be climbed; null before their library is there. */
  thingTops: VisitTops | null = null;
  survey: SurveyStream | null = null;
  streamer: TileStreamer | null = null;
  /** Lazy full hero models swapped against tile LODs; null when the package has no heroes. */
  heroes: HeroLodManager | null = null;
  /** The same models on the pages, for the debug API. */
  heroStates: (() => HeroState[]) | null = null;
  /** Which city tiles are drawn in full detail; gates parked-car and speed-bump colliders. */
  nearProbe: NearProbe | null = null;
  /** Streams the respawn area instead of the knocked-out player's surroundings. */
  respawnFocus: { x: number; z: number } | null = null;

  // Helicopter: parked on its pad near the centre, or carrying the player.
  helicopter: Helicopter | null = null;
  heliActive = false;
  heliCandidate: { dist: number; x: number; z: number; yaw: number } | null = null;

  // Detailed sites: the city walker hands over while the player is inside one (`site`).
  school: SchoolSite | null = null;
  cathedral: CathedralSite | null = null;
  lyceum: LyceumSite | null = null;
  station: StationSite | null = null;
  cinema: CinemaSite | null = null;
  planetarium: PlanetariumSite | null = null;
  site: WalkSite | null = null;

  // Cars, trains and people
  drive: DriveMode | null = null;
  drivenCar: DrivenCar | null = null;
  /** Tyre marks, smoke and squeal of the driven car. */
  drift: DriftEffects | null = null;
  /** What the driven car breaks and pushes; exists as long as the car does. */
  destruction: Destruction | null = null;
  /** Street furniture of the pages; null on the classic path, whose meshes tell. */
  breakables: PropTown | null = null;
  fleet: CarFleet | null = null;
  /** Licensed car models (public/assets/cars) shared by traffic, parked cars and the fleet. */
  carLibrary: CarLibrary | null = null;
  parkedCars: ParkedCars | null = null;
  parkedMask: ParkedMask | null = null;
  enterCandidate: EnterCandidate | null = null;
  traffic: CityTraffic | null = null;
  pedestrians: CityPedestrians | null = null;
  crossings: CrossingDynamics | null = null;
  /** Pigeons of the square and hens of the yards (birds.ts); null on the classic path. */
  birds: Birds | null = null;
  postArm: PostArm | null = null;
  returnArm: PostArm | null = null;
  patrolArea: import('../traffic/traffic-bodies').RoadBody | null = null;
  custodyArea: (import('../traffic/traffic-bodies').RoadBody & { model: string }) | null = null;
  vanDriver: import('../traffic/car-renderer').CarDrivers | null = null;
  /** A van and the short length of shoulder behind it left clear by traffic. */
  postArea: import('../traffic/traffic-bodies').RoadBody | null = null;
  roadObstacles() {
    const rail = this.crossings?.obstacles ?? null;
    const across = this.returnArm?.alongside(rail) ?? rail;
    return this.postArm?.alongside(across) ?? across;
  }
  /** Bumped when the crossings are replaced, so a late load of the old ones is dropped. */
  crossingGeneration = 0;
  /** The hour the player asked for; `params.time` is the one on screen. */
  timeChoice: TimeChoice;
  /** Changes the hour of the pages of the town live; null where only a restart can. */
  dayCycle: DayCycle | null = null;

  /** The map editor: owns the camera and the keyboard once it has loaded. */
  editor: BuildMode | null = null;

  readonly errors: string[] = [];
  private readonly keyboardOwners = new Set<KeyboardOwner>();
  private readonly disposers: (() => void)[] = [];

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly params: AppParams,
  ) {
    this.timeChoice = params.timeChoice;
  }

  readonly problem = (message: string): void => {
    this.errors.push(message);
    console.error(message);
  };

  /** On foot: the city walker owns movement and the camera follows the avatar. */
  onFoot(): boolean {
    return (
      this.walker !== null &&
      this.walk &&
      !this.driveActive &&
      !this.heliActive &&
      this.site === null &&
      this.editor === null
    );
  }

  /** The live walker for traffic and impacts; null in a car, in the air, on a roof. */
  walkerOnRoad(): PlayerState | null {
    if (
      !this.onFoot() ||
      this.walker!.aloft() ||
      this.localCarPassenger?.() ||
      this.buses?.aboard() ||
      this.friends?.passenger?.riding()
    )
      return null;
    return this.walker!.get();
  }

  /** Places the walker's state without gliding there from the old position. */
  snapToWalker(): void {
    if (this.walker) this.previous = this.current = this.walker.get();
  }

  /** Loads the surroundings of a jump at once instead of at the next streaming tick. */
  refreshStreaming(): void {
    this.streamer?.update(performance.now());
    this.heroes?.update();
  }

  /** `owner` starts or stops owning the keyboard; the game input is blocked while anyone does. */
  setKeyboardOwner(owner: KeyboardOwner, owns: boolean): void {
    if (owns) this.keyboardOwners.add(owner);
    else this.keyboardOwners.delete(owner);
    this.syncInputBlocked();
  }

  /** True when a panel owns the keyboard, `except` one. */
  keyboardOwned(except?: KeyboardOwner): boolean {
    for (const owner of this.keyboardOwners) if (owner !== except) return true;
    return false;
  }

  owns(owner: KeyboardOwner): boolean {
    return this.keyboardOwners.has(owner);
  }

  syncInputBlocked(): void {
    this.input.setBlocked(this.keyboardOwned(), this.impacts.kind() !== null);
  }

  /** Runs `dispose` when the page goes away, in registration order. */
  onDispose(dispose: () => void): void {
    this.disposers.push(dispose);
  }

  dispose(): void {
    for (const dispose of this.disposers.splice(0)) dispose();
  }
}
