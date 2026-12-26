// Passenger boarding, seat tracking, chase camera, and exit logic for riding in a friend's car.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Session } from '../app/session';
import { forwardFromYawPitch } from '../camera/pose';
import { carFootprintDistance } from '../drive/car-fleet';
import { findExitPlacement, type Ride } from '../drive/onfoot';
import type { Motion } from '../net/motion';
import type { Denial, GameEvent } from '../net/protocol';
import type { RoomLink } from '../net/room-link';
import { CAR_KINDS, carDimensions, type CarKind } from '../traffic/car-model';
import {
  compactCar,
  decodeCarModel,
  freeSeat,
  seatWorldPose,
  type CarDims,
  type CarPose3,
} from './car-key';

const BOARD_DIST_M = 3.5;
const SEAT_CAMERA_OFFSET_M = -0.8;
const OUTSIDE_M = 7.5;
const OUTSIDE_AIM_M = 1.4;
const EXIT_SIDE_GAP_M = 0.85;

export interface PassengerCandidate {
  driverId: number;
  nick: string;
  kind: CarKind;
  model: string;
  dist: number;
  place: number;
}

export interface FriendsPassenger {
  near(): PassengerCandidate | null;
  board(candidate: PassengerCandidate): void;
  frame(): void;
  leave(): void;
  prompt(hint: HTMLElement | null, candidate?: PassengerCandidate | null): void;
  riding(): boolean;
  onEvent(by: number, e: GameEvent): void;
  onDenied(id: number, why: Denial): void;
  reset(): void;
  dispose(): void;
}

interface PendingSit {
  id: number;
  driver: number;
  place: number;
  tried: Set<number>;
}

interface ActiveRide {
  driver: number;
  place: number;
  nick: string;
  dims: CarDims;
  pose: CarPose3;
  shownYaw: number;
  outside: boolean;
}

function resolveKind(raw: string): CarKind | null {
  return CAR_KINDS.some(k => k === raw) ? (raw as CarKind) : null;
}

function nextFreePlace(
  link: RoomLink,
  driverId: number,
  maxSeats: number,
  tried: Set<number>,
): number | null {
  const taken = new Set<number>();
  for (const p of link.players.values()) if (p.seat?.driver === driverId) taken.add(p.seat.place);
  for (let place = 1; place <= maxSeats; place++) {
    if (!taken.has(place) && !tried.has(place)) return place;
  }
  return null;
}

export function createFriendsPassenger(
  s: Session,
  link: RoomLink,
  getDriverPose: (id: number) => Motion | null,
  notify: (text: string) => void,
): FriendsPassenger {
  let pendingSit: PendingSit | null = null;
  let active: ActiveRide | null = null;

  const outsideView = (on: boolean, pose?: CarPose3): void => {
    if (!on || !pose) return s.playerCamera.setScene(null);
    const { yaw, pitch } = s.input.getLook();
    const way = forwardFromYawPitch(yaw, Math.min(0.15, pitch - 0.18));
    const aim = new Vector3(pose.x, pose.y + OUTSIDE_AIM_M, pose.z);
    const eye = aim.subtract(new Vector3(way[0], way[1], way[2]).scale(OUTSIDE_M));
    s.playerCamera.setScene({ eye, aim });
  };

  const rideTick: Ride = input => {
    const ride = active;
    if (!ride) return { x: 0, y: 0, z: 0, yaw: 0 };
    const p = getDriverPose(ride.driver);
    if (p) ride.pose = { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
    const seat = seatWorldPose(ride.pose, ride.place, ride.dims);
    return { x: seat.x, y: seat.y + SEAT_CAMERA_OFFSET_M, z: seat.z, yaw: input.yaw };
  };

  const finishRide = (sendStand: boolean, placeExit: boolean): void => {
    const ride = active;
    active = null;
    if (!ride) return;
    outsideView(false);
    s.playerCamera.setHidden(false);
    s.playerCamera.setBodyVisible(true);
    if (sendStand && link.players.get(link.you)?.seat != null) link.event({ k: 'stand' });
    if (!placeExit || !s.walker?.riding() || !s.collision) return;
    const { x, y, z, yaw } = ride.pose;
    const halfLength = ride.dims.length / 2;
    const halfWidth = ride.dims.width / 2;
    const preferredExit = { x: halfWidth + EXIT_SIDE_GAP_M, z: 0 };
    const exit = findExitPlacement(s.collision, s.water, {
      x,
      y,
      z,
      yaw,
      halfLength,
      halfWidth,
      preferredExit,
    }) ?? { x, z, yaw };
    s.walker.place(exit.x, exit.z, exit.yaw);
    s.snapToWalker();
    s.input.setLook(exit.yaw, 0);
  };

  const near = (): PassengerCandidate | null => {
    if (active || !s.onFoot() || !s.walker || s.walker.aloft() || s.walker.riding()) return null;
    const me = s.walker.get();
    let best: PassengerCandidate | null = null;
    for (const [id, player] of link.players) {
      if (id === link.you || !player.car) continue;
      const kind = resolveKind(player.car.kind);
      const pose = kind ? getDriverPose(id) : null;
      if (!kind || !pose) continue;
      const model = decodeCarModel(player.car.model);
      const dist = carFootprintDistance(me.x, me.z, pose, kind, model || undefined);
      if (dist > BOARD_DIST_M) continue;
      const place = freeSeat(link.players.values(), id, compactCar(model) ? 1 : 3);
      if (place !== null && (!best || dist < best.dist)) {
        best = { driverId: id, nick: player.nick, kind, model, dist, place };
      }
    }
    return best;
  };

  return {
    near,
    board(candidate) {
      if (active || pendingSit) return;
      const id = link.event({ k: 'sit', driver: candidate.driverId, place: candidate.place });
      pendingSit = {
        id,
        driver: candidate.driverId,
        place: candidate.place,
        tried: new Set([candidate.place]),
      };
    },
    onEvent(by, e) {
      if (by !== link.you || e.k !== 'sit') return;
      pendingSit = null;
      const driver = link.players.get(e.driver);
      const pose = getDriverPose(e.driver);
      const kind = driver?.car ? resolveKind(driver.car.kind) : null;
      if (
        !driver?.car ||
        !kind ||
        !pose ||
        !s.walker ||
        !s.onFoot() ||
        s.walker.riding() ||
        s.stage ||
        s.impacts.kind() ||
        s.law?.detained()
      ) {
        if (link.players.get(link.you)?.seat != null) link.event({ k: 'stand' });
        return;
      }
      const model = decodeCarModel(driver.car.model);
      const dims = carDimensions(kind, model || undefined);
      const startPose: CarPose3 = { x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw };
      const seat = seatWorldPose(startPose, e.place, dims);
      s.emotes?.stop();
      s.walker.place(seat.x, seat.z, seat.yaw);
      s.walker.mount(rideTick, true);
      s.playerCamera.setHidden(true);
      s.playerCamera.setBodyVisible(false);
      active = {
        driver: e.driver,
        place: e.place,
        nick: driver.nick,
        dims,
        pose: startPose,
        shownYaw: startPose.yaw,
        outside: false,
      };
      s.snapToWalker();
      s.input.setLook(startPose.yaw, -0.05);
      const outside = s.playerCamera.shown !== 'first';
      active.outside = outside;
      if (outside) outsideView(true, startPose);
    },
    onDenied(id, why) {
      if (!pendingSit || id !== pendingSit.id) return;
      if (why !== 'busy') return void (pendingSit = null);
      const driver = link.players.get(pendingSit.driver);
      const maxSeats = driver?.car ? (compactCar(decodeCarModel(driver.car.model)) ? 1 : 3) : 0;
      const retry =
        pendingSit.tried.size < maxSeats
          ? nextFreePlace(link, pendingSit.driver, maxSeats, pendingSit.tried)
          : null;
      if (retry !== null) {
        pendingSit.tried.add(retry);
        pendingSit.place = retry;
        pendingSit.id = link.event({ k: 'sit', driver: pendingSit.driver, place: retry });
        return;
      }
      pendingSit = null;
      notify('Місце зайнято');
    },
    frame() {
      const ride = active;
      if (!ride) return;
      if (!s.walker?.riding()) return finishRide(true, false);
      const driver = link.players.get(ride.driver);
      const seated = link.players.get(link.you)?.seat != null;
      if (!driver?.car || !seated || !s.walk || s.site || s.impacts.kind() || s.law?.detained())
        return finishRide(seated, true);
      const p = getDriverPose(ride.driver);
      if (p) ride.pose = { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
      const look = s.input.getLook();
      const round = ride.pose.yaw - ride.shownYaw;
      ride.shownYaw = ride.pose.yaw;
      s.input.setLook(look.yaw + Math.atan2(Math.sin(round), Math.cos(round)), look.pitch);
      const outside = s.playerCamera.shown !== 'first';
      if (outside || ride.outside) outsideView(outside, ride.pose);
      ride.outside = outside;
    },
    leave: () => finishRide(true, true),
    prompt(hint, candidate) {
      if (!hint) return;
      const text = active
        ? `У машині (${active.nick}) · G — вийти · V — вид`
        : candidate
          ? `G — сісти до ${candidate.nick}`
          : '';
      if (!text) return;
      if (hint.textContent !== text) hint.textContent = text;
      hint.style.display = '';
      s.touchControls.setCanEnter(true);
    },
    riding: () => active !== null,
    reset() {
      pendingSit = null;
      if (active) finishRide(false, true);
    },
    dispose() {
      pendingSit = null;
      if (active) finishRide(false, true);
    },
  };
}
