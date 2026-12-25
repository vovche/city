// Paints the atlas of one church: every picture once, and hands out where each one is.
import { createAtlas, type Atlas, type Painter, type Region } from './atlas';
import * as decor from './paint-decor';
import * as effects from './paint-effects';
import * as gilding from './paint-gilding';
import * as icons from './paint-icons';

export interface Pictures {
  white: Region;
  window: Region;
  door: Region;
  crest: Region;
  archangel: Region;
  ornament: Region;
  royal: Region;
  carpet: Region;
  slabs: Region;
  tiles: Region;
  sky: Region;
  halo: Region;
  shaft: Region;
  veil: Region;
  supper: Region;
  saints: Region[];
  feasts: Region[];
  mothers: Region[];
  medals: Region[];
}

export function paintPictures(ctx: CanvasRenderingContext2D, pixels: number): Pictures {
  const atlas: Atlas = createAtlas(ctx, pixels);
  const many = (count: number, w: number, h: number, paint: (i: number) => Painter): Region[] =>
    Array.from({ length: count }, (_, i) => atlas.add(w, h, paint(i)));
  const royal = atlas.add(
    384,
    768,
    gilding.royalDoors((c, x, y, r, i) => {
      c.save();
      c.translate(x - r, y - r);
      icons.medallion(300 + i)(c, r * 2, r * 2);
      c.restore();
    }),
  );
  return {
    royal,
    veil: atlas.add(512, 768, icons.veil),
    door: atlas.add(512, 768, decor.doorWood),
    archangel: atlas.add(512, 768, gilding.archangel),
    window: atlas.add(256, 512, decor.windowPane),
    carpet: atlas.add(512, 768, decor.carpet),
    crest: atlas.add(1024, 384, gilding.crest),
    sky: atlas.add(1024, 512, effects.skyCeiling),
    supper: atlas.add(768, 320, icons.supper),
    slabs: atlas.add(512, 512, decor.floorSlabs),
    tiles: atlas.add(512, 512, decor.floorPattern),
    ornament: atlas.add(1024, 128, gilding.ornament),
    saints: many(18, 224, 384, i => icons.saint(100 + i)),
    feasts: many(10, 384, 288, i => icons.feast(200 + i, 3 + (i % 4))),
    mothers: many(3, 288, 384, i => icons.motherAndChild(400 + i)),
    medals: many(8, 224, 224, i => icons.medallion(500 + i)),
    halo: atlas.add(128, 128, effects.halo),
    shaft: atlas.add(64, 256, effects.shaft),
    white: atlas.add(16, 16, decor.white),
  };
}
