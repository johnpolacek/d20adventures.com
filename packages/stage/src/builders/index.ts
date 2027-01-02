import { bladeRack, boards, canvas, curioShelf, curtain, lanternString, treasureCounter } from "./blackmarket"
import { cask, torch, wineRack } from "./cellar"
import { dragonSkull, innHearth } from "./dragonbone"
import { awning, bannerHanging, bannerPole, barrier, brazier, cart, ledgerTable, pennantPole, ropeLine } from "./checkpoint"
import { branch, bush, fern, lightShaft, log, mistBank, trail, tree } from "./forest"
import { archScreen, curtainWall, dome, drumTower, gatehouse, roundTower, skyline, squareTower } from "./fortifications"
import { aisle, dais, lectern, ringGallery, rotunda, theatreChair } from "./hall"
import { bollard, cage, crane, galleon, skiff, warehouse } from "./harbour"
import { group, row, scatter } from "./layouts"
import { archHead, armchair, bookcase, candleStand, column, cupola, desk, gallery, globe, panel, vault } from "./library"
import { northernDrake } from "./longhouse/drake"
import { harvestHall } from "./longhouse/hall"
import { greatHearth } from "./longhouse/hearth"
import { houseSupper, oakTap } from "./longhouse/taproom"
import { barrelProp, basketProp, bunting, crateProp, farTown, goodsPile, gourds, house, kiosk, lanternProp, potProp, prizeWheel, sackProp, sail, sheaf, spearRack, stall, standard } from "./market"
import { anchor, serpent, shipWheel } from "./nautical"
import { decal } from "./decals"
import { BERTH } from "./berth"
import { DOCKSIDE } from "./dockside"
import { ELDERWOOD } from "./elderwood"
import { FORGESPAN } from "./forgespan"
import { BLACKTHORN } from "./blackthorn"
import { BLACKTHORN_HOUSE } from "./blackthorn-house"
import { BLACKTHORN_STUDY } from "./blackthorn-study"
import { BLACKTHORN_CELLAR } from "./blackthorn-cellar"
import { BLACKTHORN_COURT } from "./blackthorn-court"
import { BLACKTHORN_CATACOMBS } from "./blackthorn-catacombs"
import { FAIR } from "./fair"
import { GREENWOOD } from "./greenwood"
import { HIGHROAD } from "./highroad"
import { QUAYSHIPS } from "./quayships"
import { CELL } from "./cell"
import { DEN } from "./hideout"
import { TEMPLE } from "./temple"
import { AUCTION } from "./auctionhall"
import { MARKET } from "./nightmarket"
import { LANES } from "./lanes"
import { QUAYSIDE } from "./quayside"
import { HOMESTEAD } from "./homestead"
import { OATH } from "./oath"
import { RIVERWOOD } from "./riverwood"
import { ROADSIDE } from "./roadside"
import { LIBRARY } from "./grandlibrary"
import { SERPENT } from "./serpenthall"
import { WILD } from "./wild"
import { WYRM } from "./wyrmhall"
import { beamPrim, boxPrim, conePrim, cylinderPrim, extrudePrim, groundDisc, heightfieldPrim, lathePrim, openingPrim, spherePrim, sweepPrim, torusPrim } from "./primitives"
import { chainLine, hangingRope, pier, riverboat, ship, strongbox } from "./river"
import { fortuneTable, plankCrate, poleLantern, shrine, wagon } from "./road"
import { hangingSign, laundry, tenement, wallLantern } from "./streets"
import { bar, bench, chair, chandelier, flame, hearth, stairs, stool, table, wall } from "./tavern"
import { bore, cave } from "./tunnels"
import type { BuilderDef } from "./types"
import { cellBars, strawPallet, tallowLantern, watchAshlar, watchTallies } from "./watchhouse"
import { flagstones, grassPatch, leafLitter, mountain, rock, standingStone } from "./wilds"

// Every object `type` a set spec may use. The spec is data; only these builders run.
export const BUILDERS: Record<string, BuilderDef> = {
  // layouts
  group,
  row,
  scatter,
  // primitives
  box: boxPrim,
  decal,
  cylinder: cylinderPrim,
  cone: conePrim,
  sphere: spherePrim,
  torus: torusPrim,
  lathe: lathePrim,
  beam: beamPrim,
  sweep: sweepPrim,
  extrude: extrudePrim,
  heightfield: heightfieldPrim,
  mist: mistBank,
  opening: openingPrim,
  groundDisc,
  // fortifications
  gatehouse,
  drumTower,
  curtainWall,
  roundTower,
  squareTower,
  archScreen,
  skyline,
  dome,
  // town and market
  house,
  farTown,
  stall,
  kiosk,
  sail,
  spearRack,
  standard,
  crate: crateProp,
  barrel: barrelProp,
  sack: sackProp,
  pot: potProp,
  basket: basketProp,
  lantern: lanternProp,
  prizeWheel,
  goodsPile,
  // festival
  bunting,
  sheaf,
  gourds,
  ...FAIR,
  ...BERTH,
  ...WILD,
  ...OATH,
  ...GREENWOOD,
  ...HOMESTEAD,
  ...HIGHROAD,
  ...RIVERWOOD,
  ...ROADSIDE,
  ...ELDERWOOD,
  ...QUAYSHIPS,
  ...QUAYSIDE,
  ...DOCKSIDE,
  ...LANES,
  ...CELL,
  ...DEN,
  ...TEMPLE,
  ...FORGESPAN,
  ...MARKET, ...AUCTION,
  ...WYRM,
  ...SERPENT,
  ...LIBRARY,
  ...BLACKTHORN,
  ...BLACKTHORN_HOUSE,
  ...BLACKTHORN_STUDY,
  ...BLACKTHORN_CELLAR,
  ...BLACKTHORN_COURT,
  ...BLACKTHORN_CATACOMBS,
  // woodland
  tree,
  fern,
  bush,
  rock,
  log,
  branch,
  trail,
  lightShaft,
  flagstones,
  grass: grassPatch,
  leafLitter,
  mountain,
  standingStone,
  // rivers and harbours
  riverboat,
  strongbox,
  rope: hangingRope,
  chain: chainLine,
  pier,
  ship,
  galleon,
  cage,
  crane,
  warehouse,
  skiff,
  bollard,
  // taverns and rooms
  cellBars,
  strawPallet,
  tallowLantern,
  watchAshlar,
  watchTallies,
  wall,
  hearth,
  bar,
  table,
  bench,
  stool,
  chair,
  stairs,
  chandelier,
  flame,
  dragonSkull,
  innHearth,
  northernDrake,
  greatHearth,
  oakTap,
  houseSupper,
  harvestHall,
  // old town streets
  tenement,
  laundry,
  wallLantern,
  hangingSign,
  // the black market
  curtain,
  lanternString,
  curioShelf,
  treasureCounter,
  bladeRack,
  boards,
  canvas,
  // libraries and halls
  rotunda,
  ringGallery,
  aisle,
  theatreChair,
  dais,
  lectern,
  panel,
  archHead,
  bookcase,
  vault,
  cupola,
  gallery,
  column,
  desk,
  armchair,
  globe,
  candleStand,
  // sailors' taverns
  serpent,
  shipWheel,
  anchor,
  // cellars
  cask,
  wineRack,
  torch,
  // tunnels and caves
  bore,
  cave,
  // checkpoint and dressing
  barrier,
  ropeLine,
  brazier,
  ledgerTable,
  cart,
  awning,
  bannerPole,
  banner: bannerHanging,
  pennant: pennantPole,
  // the road
  wagon,
  shrine,
  fortuneTable,
  poleLantern,
  plankCrate,
}
