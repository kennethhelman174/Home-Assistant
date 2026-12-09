// =============================================================================================
//  Furniture layout (single source of truth for the dashboard and for blender/furniture.py).
//  Plan inches. { t: type, x, y, r: rotation° (plan CCW), ...size }
//  Every piece is modelled with its FRONT facing plan -y; r turns it:  r=0 front faces -y (street),
//  r=90 → faces +x (east), r=180 → faces +y, r=-90 → faces -x (west).
// =============================================================================================
export const FURNITURE = [
  // ---- Living room (corner fireplace in the NW corner)
  { t: 'fireplace', x: 0, y: 0 },
  { t: 'tv_wall', x: 28, y: 665, r: 45, w: 50 },          // over the corner fireplace, facing the room
  { t: 'rug', x: 92, y: 606, w: 110, d: 80, color: '#8b7d6b' },
  { t: 'sofa', x: 96, y: 538, r: 180, w: 96 },
  { t: 'sofa', x: 166, y: 610, r: -90, w: 72 },
  { t: 'coffee_table', x: 92, y: 600, w: 46, d: 24 },
  { t: 'armchair', x: 30, y: 562, r: 160 },
  { t: 'plant', x: 172, y: 674 },
  // ---- Breakfast
  { t: 'round_table', x: 95, y: 442, d: 44 },
  { t: 'chair', x: 95, y: 476, r: 180 }, { t: 'chair', x: 95, y: 408, r: 0 }, { t: 'chair', x: 129, y: 442, r: 90 }, { t: 'chair', x: 61, y: 442, r: -90 },
  // ---- Kitchen
  { t: 'cabinets', x: 96.9, y: 228.4, r: 180, w: 82, sink: true },     // south run (backs onto the dining wall)
  { t: 'cabinets', x: 12.5, y: 320.5, r: 90, w: 101, gap: [-15.5, 30] }, // west run, with the range in the gap
  { t: 'uppers', x: 96.9, y: 224.5, r: 180, w: 82 },
  { t: 'range', x: 12.5, y: 305, r: 90 },
  { t: 'hood', x: 12.5, y: 305, r: 90 },
  { t: 'fridge', x: 17, y: 383, r: 90 },
  { t: 'island', x: 0, y: 0 },
  { t: 'stool', x: 60, y: 364 }, { t: 'stool', x: 82, y: 364 },
  // ---- Pantry
  { t: 'shelves', x: 6, y: 242, r: 90, w: 50, d: 12 },
  { t: 'shelves', x: 32, y: 222, r: 180, w: 30, d: 10 },
  // ---- Formal dining
  { t: 'rug', x: 69, y: 142, w: 100, d: 80, color: '#6d4d3a' },
  { t: 'dining_table', x: 69, y: 142, w: 72, d: 40 },
  { t: 'chair', x: 47, y: 170, r: 180 }, { t: 'chair', x: 69, y: 170, r: 180 }, { t: 'chair', x: 91, y: 170, r: 180 },
  { t: 'chair', x: 47, y: 114, r: 0 }, { t: 'chair', x: 69, y: 114, r: 0 }, { t: 'chair', x: 91, y: 114, r: 0 },
  { t: 'buffet', x: 69, y: 205, r: 0, w: 56 },
  // ---- Foyer
  { t: 'console', x: 222, y: 170, r: -90, w: 40 },
  { t: 'plant', x: 152, y: 108 },
  // ---- Laundry
  { t: 'washer', x: 204, y: 272, r: 90 }, { t: 'dryer', x: 204, y: 300, r: 90 },
  { t: 'wall_shelf', x: 197, y: 286, r: 90, w: 60 },
  // ---- Open retreat
  { t: 'rug', x: 370, y: 300, w: 100, d: 80, color: '#7a8a96' },
  { t: 'sofa', x: 330, y: 300, r: 90, w: 84 },
  { t: 'coffee_table', x: 372, y: 300, r: 90, w: 40, d: 22 },
  { t: 'tv_console', x: 447, y: 300, r: -90, w: 60 },
  { t: 'desk', x: 300, y: 352, r: 0, w: 48 }, { t: 'office_chair', x: 300, y: 336, r: 180 },
  // ---- Hall bath (L-shaped: tub on the west wall, vanity in the alcove)
  { t: 'tub', x: 205, y: 459, w: 30, d: 59 },
  { t: 'toilet', x: 205, y: 412, r: 90 },
  { t: 'vanity', x: 287, y: 387.5, r: 0, w: 46 },
  // ---- Bedroom 3
  { t: 'bed', x: 410, y: 427, r: -90, w: 60, l: 80 },
  { t: 'nightstand', x: 446, y: 391, r: -90 }, { t: 'nightstand', x: 446, y: 463, r: -90 },
  { t: 'dresser', x: 345, y: 374, r: 180, w: 50 },
  { t: 'shelves', x: 287, y: 424, w: 44, d: 14 },
  // ---- Bedroom 2
  { t: 'bed', x: 410, y: 550, r: -90, w: 60, l: 80 },
  { t: 'nightstand', x: 446, y: 514, r: -90 }, { t: 'nightstand', x: 446, y: 586, r: -90 },
  { t: 'dresser', x: 365, y: 600, r: 0, w: 50 },
  { t: 'shelves', x: 285, y: 583, r: 90, w: 44, d: 14 },
  // ---- Primary bedroom
  { t: 'rug', x: 240, y: 705, w: 110, d: 120, color: '#9a8f80' },
  { t: 'bed', x: 228, y: 705, r: 90, w: 76, l: 80 },
  { t: 'nightstand', x: 197, y: 658, r: 90 }, { t: 'nightstand', x: 197, y: 752, r: 90 },
  { t: 'dresser', x: 340, y: 660, r: -90, w: 64 },
  { t: 'bench', x: 278, y: 705, r: 90, w: 48 },
  { t: 'desk', x: 330, y: 794, r: 0, w: 40 }, { t: 'office_chair', x: 330, y: 778, r: 180 },
  { t: 'plant', x: 340, y: 622 },
  // ---- Primary bath
  { t: 'tub', x: 442, y: 762, w: 30, d: 60 },
  { t: 'shower', x: 374, y: 712, w: 42, d: 42 },
  { t: 'vanity', x: 393, y: 796, r: 0, w: 70, double: true },
  { t: 'toilet', x: 440, y: 705, r: 180 },
  // ---- Walk-in closet
  { t: 'shelves', x: 356, y: 650, r: 90, w: 66, d: 14, clothes: true },
  { t: 'shelves', x: 452, y: 650, r: -90, w: 66, d: 14, clothes: true },
  { t: 'shelves', x: 404, y: 618, r: 180, w: 80, d: 14, clothes: true },
  // ---- Garage: two cars nose-to-the-door (they drive in from the side yard)
  { t: 'car', x: 330, y: 66, r: 90, color: '#2a3d5c' },
  { t: 'car', x: 330, y: 176, r: 90, color: '#8b1e1e' },
  { t: 'water_heater', x: 250, y: 20 },
  { t: 'workbench', x: 242, y: 140, r: 90, w: 70 },
  // ---- Porches
  { t: 'patio_chair', x: 40, y: 30, r: 0 }, { t: 'patio_chair', x: 90, y: 30, r: 0 },
  { t: 'plant', x: 125, y: 20 },
  { t: 'patio_table', x: 80, y: 760, d: 40 },
  { t: 'patio_chair', x: 56, y: 760, r: -90 }, { t: 'patio_chair', x: 104, y: 760, r: 90 },
  { t: 'grill', x: 150, y: 790, r: 0 },
];
