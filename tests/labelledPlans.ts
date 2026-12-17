import type { Layout, Opening, Room } from '../src/layout/project.ts'

/**
 * Rooms measured by hand on the four sample plans, written down before the finder first ran.
 * Each room is [tap x, tap y, left, top, right, bottom] in picture pixels. Two numbers for one edge mean either is fine.
 */
type Edge = number | [number, number]
export const labelledPlans: Record<string, Record<string, [number, number, Edge, Edge, Edge, Edge]>> = {
  'radford-bungalow': {
    'first bedroom': [190, 240, 57, 97, 322, 385],
    bath: [480, 180, 405, 92, 550, 286],
    'second bedroom': [695, 330, 565, 92, 828, 380],
    library: [1080, 190, 925, 90, 1238, 292],
    living: [1080, 490, [905, 932], 307, 1238, 672],
    dining: [690, 480, 485, 397, [903, 932], [695, 720]],
    kitchen: [360, 500, 255, 397, 470, 692],
    pantry: [190, 620, 143, 487, 238, 692],
    hall: [440, 340, 335, 302, 550, 383],
  },
  'radford-two-porches': {
    dining: [500, 310, 288, 172, 722, 457],
    living: [520, 580, 288, 470, 722, 750],
    kitchen: [930, 200, 737, 85, 1110, 297],
    pantry: [1180, 270, 1125, 226, 1338, 322],
    bath: [1200, 400, 1122, 335, 1338, 463],
    hall: [920, 425, 737, 393, 1110, 460],
    'first bedroom': [870, 720, 735, 570, 1012, 872],
    'second bedroom': [1180, 620, 1027, 478, 1338, 755],
    vestibule: [660, 815, 605, 768, 720, 870],
  },
  'gordon-front-hall': {
    kitchen: [400, 350, 105, 205, 724, 570],
    dining: [1075, 450, 750, 197, 1398, 738],
    living: [980, 1000, 577, 765, 1402, 1300],
    'front hall': [320, 1120, 110, 770, 550, 1305],
    hall: [465, 670, 385, 600, 640, 742],
  },
  'gordon-two-bedrooms': {
    'first bedroom': [320, 400, 90, 188, 562, 760],
    bath: [730, 450, 590, 188, 890, 618],
    kitchen: [1240, 680, 1105, 385, 1445, 845],
    hall: [690, 740, 595, 650, 800, 845],
    'second bedroom': [320, 1200, 95, 882, 568, 1545],
    living: [1020, 1200, 598, 880, 1455, 1540],
  },
}

/**
 * The doors and windows around those rooms, measured by hand before the finder for them was written.
 * Each one is [side, from, to, kind]: sides are numbered left, top, right, bottom, and a gap counts as a door.
 * "Either" marks spots that can be read two ways, such as a cupboard set into a wall, so they don't count.
 */
type LabelledOpening = [side: number, from: number, to: number, kind: 'door' | 'window' | 'either']
export const labelledOpenings: Record<string, Record<string, LabelledOpening[]>> = {
  'radford-bungalow': {
    'first bedroom': [[1, 135, 197, 'window'], [0, 211, 273, 'window'], [2, 107, 159, 'door'], [2, 314, 372, 'door']],
    bath: [[1, 444, 505, 'window'], [0, 166, 206, 'either'], [3, 480, 525, 'door']],
    'second bedroom': [[1, 588, 646, 'window'], [1, 741, 801, 'window'], [2, 298, 343, 'door'], [0, 311, 368, 'door']],
    library: [[1, 1045, 1115, 'window'], [2, 148, 241, 'window'], [0, 104, 175, 'door'], [3, 1011, 1156, 'door']],
    living: [
      [1, 1011, 1156, 'door'], [2, 316, 339, 'window'], [2, 353, 423, 'door'], [2, 437, 460, 'window'], [2, 536, 630, 'window'],
      [0, 404, 672, 'door'], [3, 940, 998, 'window'], [3, 1062, 1111, 'either'], [3, 1173, 1231, 'window'],
    ],
    dining: [
      [1, 488, 543, 'door'], [0, 517, 575, 'door'], [2, 404, 672, 'door'], [3, 617, 686, 'window'], [3, 704, 772, 'window'],
    ],
    kitchen: [
      [0, 404, 465, 'door'], [0, 484, 516, 'either'], [0, 532, 577, 'door'], [2, 517, 575, 'door'], [3, 325, 397, 'window'],
    ],
    pantry: [[1, 153, 196, 'either'], [2, 484, 516, 'either'], [2, 532, 577, 'door'], [3, 179, 228, 'window']],
    hall: [
      [1, 343, 385, 'door'], [1, 480, 525, 'door'], [0, 314, 372, 'door'], [2, 311, 368, 'door'], [3, 488, 543, 'door'],
    ],
  },
  'radford-two-porches': {
    dining: [
      [1, 404, 466, 'window'], [1, 478, 538, 'window'], [1, 549, 614, 'window'], [0, 189, 271, 'window'], [0, 352, 425, 'door'],
      [2, 183, 246, 'door'], [2, 310, 324, 'either'], [2, 398, 452, 'door'], [3, 407, 595, 'door'],
    ],
    living: [
      [1, 407, 595, 'door'], [0, 498, 567, 'door'], [0, 645, 726, 'window'], [3, 306, 363, 'window'], [3, 413, 482, 'either'],
      [3, 506, 561, 'window'], [3, 627, 696, 'door'],
    ],
    kitchen: [
      [1, 851, 920, 'window'], [1, 932, 1003, 'window'], [2, 110, 183, 'door'], [2, 205, 228, 'either'], [2, 236, 293, 'door'],
      [3, 738, 765, 'either'], [3, 874, 930, 'door'], [0, 183, 246, 'door'],
    ],
    pantry: [[1, 1300, 1333, 'either'], [2, 232, 293, 'window'], [0, 236, 293, 'door']],
    bath: [[2, 364, 425, 'window'], [0, 400, 455, 'door']],
    hall: [
      [1, 772, 829, 'door'], [1, 1039, 1100, 'door'], [0, 398, 452, 'door'], [2, 400, 455, 'door'], [3, 749, 803, 'door'],
      [3, 1039, 1093, 'door'],
    ],
    'first bedroom': [[1, 750, 803, 'door'], [1, 845, 891, 'door'], [3, 763, 835, 'window'], [3, 917, 986, 'window']],
    'second bedroom': [[1, 1039, 1093, 'door'], [0, 493, 547, 'door'], [2, 506, 578, 'window'], [3, 1224, 1296, 'window']],
    vestibule: [[1, 627, 696, 'door'], [0, 780, 855, 'door'], [3, 620, 702, 'window']],
  },
  'gordon-front-hall': {
    kitchen: [
      [1, 282, 400, 'window'], [1, 517, 642, 'door'], [0, 326, 458, 'window'], [2, 216, 345, 'door'], [3, 409, 527, 'door'],
    ],
    dining: [
      [1, 1006, 1141, 'window'], [0, 216, 345, 'door'], [0, 614, 732, 'door'], [2, 315, 452, 'window'], [2, 476, 604, 'window'],
      [3, 932, 1220, 'door'],
    ],
    living: [
      [1, 932, 1220, 'door'], [0, 893, 1181, 'door'], [2, 963, 1096, 'window'], [3, 861, 981, 'window'], [3, 1008, 1127, 'window'],
    ],
    'front hall': [
      [1, 110, 250, 'either'], [1, 409, 527, 'door'], [2, 893, 1181, 'door'], [0, 1033, 1169, 'window'], [3, 270, 396, 'door'],
    ],
    hall: [[1, 409, 527, 'door'], [3, 409, 527, 'door'], [0, 616, 731, 'door']],
  },
  'gordon-two-bedrooms': {
    'first bedroom': [
      [1, 248, 388, 'window'], [0, 402, 566, 'window'], [2, 674, 760, 'door'], [3, 100, 202, 'door'], [3, 393, 562, 'either'],
    ],
    bath: [[1, 664, 810, 'window'], [3, 604, 746, 'door']],
    kitchen: [
      [1, 1272, 1445, 'either'], [2, 385, 496, 'window'], [2, 528, 694, 'window'], [0, 645, 845, 'either'], [3, 1127, 1271, 'door'],
    ],
    hall: [[1, 604, 746, 'door'], [0, 674, 820, 'door'], [3, 607, 746, 'door'], [2, 656, 760, 'door']],
    'second bedroom': [[1, 247, 352, 'door'], [0, 1002, 1151, 'window'], [2, 915, 1058, 'door'], [3, 273, 440, 'window']],
    living: [
      [1, 607, 746, 'door'], [1, 1127, 1271, 'door'], [0, 915, 1058, 'door'], [2, 1120, 1283, 'window'], [3, 700, 853, 'door'],
      [3, 1050, 1284, 'window'],
    ],
  },
}

/** A sample plan as it is once somebody has traced and checked all of it. */
export function layoutOf(plan: string): Layout {
  const rooms = Object.entries(labelledPlans[plan]).map(([name, [x, y, ...box]], i): Room => ({
    id: i + 1, name, tap: [x, y], approved: true, box: box.map((edge) => [edge].flat()[0]) as Room['box'],
  }))
  const openings = rooms.flatMap(({ id, name }) =>
    labelledOpenings[plan][name!].flatMap(([side, from, to, kind]) =>
      kind === 'either' ? [] : [{ room: id, side, from, to, kind: kind === 'door' && to - from > 130 ? 'gap' : kind, approved: true } satisfies Omit<Opening, 'id'>],
    ),
  )
  return { rooms, openings: openings.map((one, i) => ({ ...one, id: i + 1 })) }
}
