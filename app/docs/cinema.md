# Cinema «Кнєжа»

The town's model (`map/assets/civic/knezha-cinema`) is walkable: a glass door in the front
(between two piers, right of the middle), two billboards, foyer with ticket desk and snack bar
(the shop of [economy](economy.md), `G`), corridor, and a hall that steps down to the screen.
`G` sits into the free seat in front of you, `G` or a step gets up. No photo of the real building's
inside is known; the rooms are invented. Code: `src/site/cinema/`.

## The show

`src/site/cinema/show.ts` holds the video id. It plays in the official YouTube embedded player
(`youtube-nocookie.com`), laid over the in-world screen with a CSS `matrix3d` recomputed after
every frame. Rules that keep it within YouTube's terms: nothing of the game is drawn over the
player, its controls stay, it pauses when out of sight and is removed on leaving the hall, and the
video is never downloaded or proxied. So the hall's heads and seats never cover the picture, the
screen hangs high. Offline, blocked or embed-refused: the screen says so in the world.

The site needs no CSP change (`deploy/city.caddy` sets none). Keep the `Referrer-Policy` at
`strict-origin-when-cross-origin`: the player refuses to play without a referrer. A future CSP
would need `frame-src https://www.youtube-nocookie.com`, `script-src https://www.youtube.com` and
`img-src https://i.ytimg.com`.
