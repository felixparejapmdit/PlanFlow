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
