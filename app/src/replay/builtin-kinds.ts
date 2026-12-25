// The things the game records today.
import { carKind } from './kind-car';
import { heliKind, trainKind } from './kind-craft';
import { heroKind } from './kind-hero';
import { peopleKind } from './kind-people';
import { rideKind } from './kind-ride';
import { registerActorKind } from './kinds';

export function registerBuiltinKinds(): void {
  for (const kind of [carKind, heroKind, peopleKind, heliKind, trainKind, rideKind])
    registerActorKind(kind);
}
