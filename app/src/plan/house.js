// =============================================================================================
//  3177 Gunsmoke Dr — floor plan model (single source of truth)
// ---------------------------------------------------------------------------------------------
//  Units: INCHES.  x = east (right, standing in the street looking at the front door)
//                  y = north (away from the street).  Origin = front-left corner of the porch.
//  Traced from tools/Gunsmoke-Residential-Floor-Plan.dxf, with the garage rebuilt as a
//  SIDE-LOAD garage: its overhead door is in the right-hand (east) wall and faces the side yard.
//
//  Everything in the 3D house is generated from this file:
//    WALLS     continuous wall centre-lines. Openings are cut out of them, so a door can never
//              float in mid-air or leave a gap the way separate gap-segments could.
//    OPENINGS  doors / arches / windows / the garage door, each attached to a wall by id with a
//              span measured in plan coordinates along that wall (x for E-W walls, y for N-S).
//    ROOMS     floor polygons (used for floors, labels, clicking, device rooms, walk-mode bounds).
//  `npm run check` validates the model (spans inside walls, no overlapping rooms, every room
//  reachable through a door) and writes tools/plan-preview.svg so you can eyeball it.
// =============================================================================================

export const H = 96;           // wall plate height (8 ft)
export const EXT_T = 6;        // exterior wall thickness
export const INT_T = 4.5;      // interior wall thickness
export const DOOR_H = 80;      // standard door head
export const ARCH_H = 84;      // cased opening / arch head
export const BOUNDS = { x0: 0, y0: 0, x1: 457.7, y1: 807.3 };  // whole house incl. porches

// Conditioned house + garage outline (porches are outside this, but under the roof).
export const FOOTPRINT = [
  [0, 68.2], [138.6, 68.2], [138.6, 95.2], [231.7, 95.2], [231.7, 0], [457.7, 0],
  [457.7, 807.3], [186.9, 807.3], [186.9, 694.3], [0, 694.3],
];

// ---------------------------------------------------------------------------------------------
// WALLS  { id, a:[x,y], b:[x,y], ext?: true, t? }
// ---------------------------------------------------------------------------------------------
const w = (id, a, b, ext = false) => ({ id, a, b, ext, t: ext ? EXT_T : INT_T });
export const WALLS = [
  // ---- exterior
  w('x_front_dining',  [0, 68.2],      [138.6, 68.2], true),
  w('x_jog',           [138.6, 68.2],  [138.6, 95.2], true),
  w('x_foyer',         [138.6, 95.2],  [231.7, 95.2], true),
  w('x_garage_porch',  [231.7, 0],     [231.7, 95.2], true),
  w('x_garage_front',  [231.7, 0],     [457.7, 0],    true),   // faces the street: windows only (side-load)
  w('x_east',          [457.7, 0],     [457.7, 807.3], true),  // garage door is in this wall
  w('x_rear',          [186.9, 807.3], [457.7, 807.3], true),
  w('x_primary_west',  [186.9, 694.3], [186.9, 807.3], true),
  w('x_living_rear',   [0, 694.3],     [186.9, 694.3], true),
  w('x_west',          [0, 68.2],      [0, 694.3],    true),
  // ---- interior
  w('i_dining_n',   [0, 216.1],     [138.6, 216.1]),
  w('i_dining_e',   [138.6, 95.2],  [138.6, 240.9]),
  w('i_y240',       [138.6, 240.9], [457.7, 240.9]),   // kitchen | foyer | laundry  //  garage | retreat
  w('i_pantry_s',   [0, 267.9],     [30.6, 267.9]),
  w('i_pantry_d',   [30.6, 267.9],  [53.3, 245.9]),    // angled pantry door wall
  w('i_pantry_e',   [53.3, 245.9],  [53.3, 216.1]),
  w('i_x189',       [189.8, 240.9], [189.8, 489]),     // kitchen/breakfast | laundry, hall bath
  w('i_laundry_e',  [274.3, 240.9], [274.3, 321.9]),
  w('i_laundry_n',  [189.8, 321.9], [236.7, 321.9]),
  w('i_y364',       [189.8, 364.6], [457.7, 364.6]),   // laundry hall, retreat | hall bath, bedroom 3
  w('i_bath_e',     [263, 398.7],   [263, 489]),
  w('i_cl3_s',      [263, 398.7],   [311.3, 398.7]),
  w('i_cl3_n',      [263, 449.9],   [311.3, 449.9]),
  w('i_bed3_w',     [311.3, 364.6], [311.3, 449.9]),
  w('i_y489_w',     [0, 489],       [186.9, 489]),     // breakfast | living (three arches)
  w('i_y489_e',     [186.9, 489],   [457.7, 489]),     // hall bath, bedroom 3 | bedroom hall, bedroom 2
  w('i_living_e',   [186.9, 526.6], [186.9, 694.3]),
  w('i_y531',       [186.9, 531.6], [309.9, 531.6]),
  w('i_y571',       [186.9, 571.4], [260.8, 571.4]),
  w('i_x260',       [260.8, 531.6], [260.8, 611.9]),
  w('i_y555',       [260.8, 555.8], [309.9, 555.8]),
  w('i_x309',       [309.9, 489],   [309.9, 611.9]),
  w('i_y611',       [260.8, 611.9], [457.7, 611.9]),
  w('i_x351',       [351.1, 611.9], [351.1, 807.3]),
  w('i_y689',       [351.1, 689.4], [457.7, 689.4]),
];

// ---------------------------------------------------------------------------------------------
// OPENINGS  { id, wall, from, to, kind, ... }
//   kind: door | bifold | arch | open | window | garage
//   door:   into = room the leaf swings into, hinge = 'from' | 'to' end of the span, h (head)
//   window: sill, head (inches above floor)
//   `assumed: true` marks things the DXF does not show that were added so the house works
//   (bedrooms need a window and a door). Correct them here if they differ from the real house.
// ---------------------------------------------------------------------------------------------
export const OPENINGS = [
  // ---- exterior doors
  { id: 'front',        wall: 'x_foyer',        from: 165.6, to: 204.0, kind: 'door', into: 'foyer',  hinge: 'from', ext: true, name: 'Front door' },
  { id: 'back',         wall: 'x_living_rear',  from: 147.1, to: 176.3, kind: 'door', into: 'living', hinge: 'from', ext: true, name: 'Back door' },
  { id: 'garage_door',  wall: 'x_east',         from: 24,    to: 216,   kind: 'garage', h: 84, name: 'Garage door (side-load, faces the side yard)' },
  // ---- interior doors
  { id: 'garage_entry', wall: 'i_y240',   from: 236.0, to: 270.0, kind: 'door', into: 'laundry', hinge: 'to', name: 'Garage entry door' },
  { id: 'pantry_d',     wall: 'i_pantry_d', from: 2,   to: 29.5,  kind: 'door', into: 'kitchen', hinge: 'from', along: true },
  { id: 'bath_s',       wall: 'i_y364',   from: 228.0, to: 258.0, kind: 'door', into: 'hallbath', hinge: 'from', name: 'Hall bath (laundry side)' },
  { id: 'bath_n',       wall: 'i_y489_e', from: 226.0, to: 258.0, kind: 'door', into: 'hallbath', hinge: 'to', name: 'Hall bath' },
  { id: 'bed3_d',       wall: 'i_y489_e', from: 268.0, to: 300.0, kind: 'door', into: 'bed3', hinge: 'to', assumed: true, name: 'Bedroom 3 door' },
  { id: 'closet3_d',    wall: 'i_bed3_w', from: 414.3, to: 434.9, kind: 'door', into: 'bed3', hinge: 'from' },
  { id: 'prim_d',       wall: 'i_y531',   from: 223.0, to: 259.0, kind: 'door', into: 'prim_entry', hinge: 'from', name: 'Primary bedroom door' },
  { id: 'linen_d',      wall: 'i_y531',   from: 268.6, to: 299.9, kind: 'bifold', into: 'hall_n' },
  { id: 'bed2_d',       wall: 'i_x309',   from: 492.0, to: 524.0, kind: 'door', into: 'bed2', hinge: 'from', name: 'Bedroom 2 door' },
  { id: 'closet2_d',    wall: 'i_x309',   from: 567.1, to: 589.2, kind: 'door', into: 'bed2', hinge: 'to' },
  { id: 'primbath_d',   wall: 'i_x351',   from: 724.9, to: 754.8, kind: 'door', into: 'primbath', hinge: 'from', name: 'Primary bath door' },
  { id: 'walkin_d',     wall: 'i_y689',   from: 385.9, to: 417.9, kind: 'door', into: 'walkin', hinge: 'from' },
  // ---- cased openings / arches
  { id: 'arch_df',    wall: 'i_dining_e', from: 110.9, to: 203.3, kind: 'arch' },
  { id: 'arch_kf',    wall: 'i_y240',     from: 138.6, to: 189.8, kind: 'arch' },
  { id: 'laundry_op', wall: 'i_x189',     from: 322.7, to: 361.0, kind: 'arch' },
  { id: 'arch1',      wall: 'i_y489_w',   from: 8.5,   to: 60.4,  kind: 'arch' },
  { id: 'arch2',      wall: 'i_y489_w',   from: 67.5,  to: 122.9, kind: 'arch' },
  { id: 'arch3',      wall: 'i_y489_w',   from: 130.1, to: 179.8, kind: 'arch' },
  { id: 'prim_op',    wall: 'i_y571',     from: 221.0, to: 250.2, kind: 'open', h: DOOR_H },
  // ---- windows (ids are stable: blind/cover devices reference them)
  { id: 'dining_l',    wall: 'x_front_dining', from: 17.1,  to: 51.2,  kind: 'window' },
  { id: 'dining_r',    wall: 'x_front_dining', from: 78.2,  to: 112.3, kind: 'window' },
  { id: 'breakfast_a', wall: 'x_west', from: 390.9, to: 425.0, kind: 'window' },
  { id: 'breakfast_b', wall: 'x_west', from: 438.5, to: 472.6, kind: 'window' },
  { id: 'living_w',    wall: 'x_west', from: 588.5, to: 622.6, kind: 'window' },
  { id: 'living_back', wall: 'x_living_rear', from: 84.6, to: 124.4, kind: 'window' },
  { id: 'primary_l',   wall: 'x_rear', from: 210.4, to: 244.5, kind: 'window' },
  { id: 'primary_m',   wall: 'x_rear', from: 253.7, to: 287.8, kind: 'window' },
  { id: 'primary_r',   wall: 'x_rear', from: 297.1, to: 331.2, kind: 'window' },
  { id: 'bath_e',      wall: 'x_east', from: 764.0, to: 794.6, kind: 'window', sill: 54 },
  { id: 'bed2_e',      wall: 'x_east', from: 526.5, to: 574.5, kind: 'window', assumed: true },
  { id: 'bed3_e',      wall: 'x_east', from: 402.8, to: 450.8, kind: 'window', assumed: true },
  { id: 'retreat_e',   wall: 'x_east', from: 278.8, to: 326.8, kind: 'window', assumed: true },
  { id: 'garage_w1',   wall: 'x_garage_front', from: 282, to: 318, kind: 'window', sill: 48, head: 74, assumed: true },
  { id: 'garage_w2',   wall: 'x_garage_front', from: 372, to: 408, kind: 'window', sill: 48, head: 74, assumed: true },
];
export const WINDOW_SILL = 30, WINDOW_HEAD = 80;

// ---------------------------------------------------------------------------------------------
// ROOMS  floor: wood | tile | carpet | concrete | porch
// ---------------------------------------------------------------------------------------------
export const ROOMS = [
  { id: 'living',    name: 'Living room',     floor: 'wood',   poly: [[0, 489], [186.9, 489], [186.9, 694.3], [0, 694.3]] },
  { id: 'breakfast', name: 'Breakfast area',  floor: 'tile',   poly: [[0, 395], [189.8, 395], [189.8, 489], [0, 489]] },
  { id: 'kitchen',   name: 'Kitchen',         floor: 'tile',   poly: [[53.3, 216.1], [138.6, 216.1], [138.6, 240.9], [189.8, 240.9], [189.8, 395], [0, 395], [0, 267.9], [30.6, 267.9], [53.3, 245.9]], center: [100, 320] },
  { id: 'pantry',    name: 'Pantry',          floor: 'tile',   poly: [[0, 216.1], [53.3, 216.1], [53.3, 245.9], [30.6, 267.9], [0, 267.9]] },
  { id: 'dining',    name: 'Formal dining',   floor: 'wood',   poly: [[0, 68.2], [138.6, 68.2], [138.6, 216.1], [0, 216.1]] },
  { id: 'foyer',     name: 'Foyer',           floor: 'tile',   poly: [[138.6, 95.2], [231.7, 95.2], [231.7, 240.9], [138.6, 240.9]] },
  { id: 'garage',    name: 'Two-car garage',  floor: 'concrete', poly: [[231.7, 0], [457.7, 0], [457.7, 240.9], [231.7, 240.9]] },
  { id: 'laundry',   name: 'Laundry',         floor: 'tile',   poly: [[189.8, 240.9], [274.3, 240.9], [274.3, 321.9], [189.8, 321.9]] },
  { id: 'hall_s',    name: 'Laundry hall',    floor: 'wood',   poly: [[189.8, 321.9], [274.3, 321.9], [274.3, 364.6], [189.8, 364.6]] },
  { id: 'retreat',   name: 'Open retreat',    floor: 'carpet', poly: [[274.3, 240.9], [457.7, 240.9], [457.7, 364.6], [274.3, 364.6]] },
  { id: 'hallbath',  name: 'Hall bath',       floor: 'tile',   poly: [[189.8, 364.6], [311.3, 364.6], [311.3, 398.7], [263, 398.7], [263, 489], [189.8, 489]], center: [226, 430] },
  { id: 'closet3',   name: 'Bedroom 3 closet', floor: 'carpet', poly: [[263, 398.7], [311.3, 398.7], [311.3, 449.9], [263, 449.9]] },
  { id: 'bed3',      name: 'Bedroom 3',       floor: 'carpet', poly: [[311.3, 364.6], [457.7, 364.6], [457.7, 489], [263, 489], [263, 449.9], [311.3, 449.9]], center: [384, 427] },
  { id: 'hall_n',    name: 'Bedroom hall',    floor: 'wood',   poly: [[186.9, 489], [309.9, 489], [309.9, 531.6], [186.9, 531.6]] },
  { id: 'linen',     name: 'Linen closet',    floor: 'carpet', poly: [[260.8, 531.6], [309.9, 531.6], [309.9, 555.8], [260.8, 555.8]] },
  { id: 'closet2',   name: 'Bedroom 2 closet', floor: 'carpet', poly: [[260.8, 555.8], [309.9, 555.8], [309.9, 611.9], [260.8, 611.9]] },
  { id: 'bed2',      name: 'Bedroom 2',       floor: 'carpet', poly: [[309.9, 489], [457.7, 489], [457.7, 611.9], [309.9, 611.9]] },
  { id: 'prim_entry', name: 'Primary entry',  floor: 'carpet', poly: [[186.9, 531.6], [260.8, 531.6], [260.8, 571.4], [186.9, 571.4]] },
  { id: 'primary',   name: 'Primary bedroom', floor: 'carpet', poly: [[186.9, 571.4], [260.8, 571.4], [260.8, 611.9], [351.1, 611.9], [351.1, 807.3], [186.9, 807.3]], center: [270, 705] },
  { id: 'primbath',  name: 'Primary bath',    floor: 'tile',   poly: [[351.1, 689.4], [457.7, 689.4], [457.7, 807.3], [351.1, 807.3]] },
  { id: 'walkin',    name: 'Walk-in closet',  floor: 'carpet', poly: [[351.1, 611.9], [457.7, 611.9], [457.7, 689.4], [351.1, 689.4]] },
  { id: 'frontporch', name: 'Front porch',    floor: 'porch', outdoor: true, poly: [[0, 0], [231.7, 0], [231.7, 95.2], [138.6, 95.2], [138.6, 68.2], [0, 68.2]], center: [90, 34] },
  { id: 'backporch', name: 'Back porch',      floor: 'porch', outdoor: true, poly: [[0, 694.3], [186.9, 694.3], [186.9, 807.3], [0, 807.3]] },
  { id: 'driveway',  name: 'Driveway',        floor: 'drive', outdoor: true, poly: [[457.7, -6], [760, -6], [760, 250], [457.7, 250]], center: [610, 120] },
];

// Vaulted ceilings (from interior photos): ceiling rises from H to H+lift over `ramp` inches from the walls.
export const VAULT = { kitchen: { lift: 36, ramp: 60 }, breakfast: { lift: 36, ramp: 48 }, living: { lift: 42, ramp: 64 } };

// Where "Step inside" puts you: [x, y, facing°]  (facing: 0 = east/right, 90 = north/back, -90 = south/street)
export const VIEWS = {
  living: [172, 505, 132], kitchen: [165, 300, 180], breakfast: [165, 470, 200], dining: [128, 100, 135], foyer: [185, 112, 90],
  pantry: [40, 240, 160], garage: [252, 226, -35], laundry: [245, 300, -150], hall_s: [205, 340, 0], retreat: [290, 345, -20],
  hallbath: [230, 478, -100], closet3: [287, 425, 90], bed3: [300, 470, -20], hall_n: [198, 512, 0], linen: [285, 540, 90],
  closet2: [300, 583, 180], bed2: [330, 505, 30], prim_entry: [230, 540, 90], primary: [330, 640, 140], primbath: [372, 750, -20],
  walkin: [404, 675, -90], frontporch: [175, -80, 80], backporch: [110, 900, -90], driveway: [700, 120, 180],
};

// Room chips order in the bottom bar
export const ROOM_ORDER = ['living', 'kitchen', 'breakfast', 'dining', 'foyer', 'hall_n', 'primary', 'primbath', 'walkin', 'bed2', 'bed3', 'hallbath', 'retreat', 'laundry', 'garage', 'driveway', 'frontporch', 'backporch'];

// ---------------------------------------------------------------------------------------------
// BUILT-INS (from the DXF "Built-ins" layer, adjusted to sit inside the walls)
// ---------------------------------------------------------------------------------------------
export const BUILTINS = {
  island: [[44.8, 351.8], [92.4, 351.8], [125.1, 330.5], [125.1, 286.4], [107.3, 286.4], [107.3, 318.4], [86.0, 333.3], [44.8, 333.3]],
  fireplace: [[2, 692], [50.5, 692], [2, 642.5]],
};

// ---------------------------------------------------------------------------------------------
// SITE  (lot, road, side-load driveway). Plan coordinates; negative y = toward the road.
// Traced from aerial imagery of the lot: the house faces west onto Gunsmoke Dr, so plan +y is
// east and plan +x (the garage side) is south. One-acre lot, about 120 ft wide and 400 ft deep.
// ---------------------------------------------------------------------------------------------
export const SITE = {
  lot: { x0: -472, x1: 976, y0: -790, y1: 3950 },
  roadY: -790,                        // edge of the road pavement (no curb, no sidewalk)
  roadW: 260,                         // county road width
  // Side-load drive: a long straight run from the road down the south side yard, then a wide
  // apron in front of the south-facing garage door so cars swing in sideways.
  drive: [[630, -790], [790, -790], [790, 250], [457.7, 250], [457.7, -6], [630, -6]],
  walkToDrive: [[196, -2], [196, -110], [630, -110], [630, -70], [236, -70], [236, -2]],
  // Wood privacy fence around the back yard; it ties into the side walls of the house.
  fence: [[0, 472], [-472, 472], [-472, 1827], [976, 1827], [976, 567], [460.7, 567]],
  shop: { x0: 600, x1: 960, y0: 1290, y1: 1790 },   // metal shop building, south-east corner of the yard
  firepit: [-170, 630],                // round feature in the north side yard
  // Small ornamental trees in the front yard (from the aerial), [x, y, height, spread]
  trees: [[315, -567, 200, 70], [-95, -189, 180, 60], [-300, -420, 220, 75], [470, -260, 170, 55], [-380, 330, 230, 80]],
  // Neighbouring houses [x, y, w, d] and their shops; across the road on the west side too.
  neighbours: [[-1500, 60, 460, 760], [1500, 60, 460, 760], [-1000, -2350, 460, 760], [500, -2350, 460, 760], [2000, -2350, 460, 760]],
  shops: [[-1350, 1250, 360, 420], [1650, 1400, 340, 400], [-900, -3600, 340, 380], [650, -3500, 300, 360]],
};

// Front door direction → plan-up compass bearing (deg). 0 = plan up is true north.
export const FACING = { S: 0, SW: 45, W: 90, NW: 135, N: 180, NE: 225, E: 270, SE: 315 };
export const GEO = { lat: 33.1088, lon: -96.3384 }; // 3177 Gunsmoke Dr, Farmersville, TX
