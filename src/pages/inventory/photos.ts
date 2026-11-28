/* Dummy property photos (the backend has none yet). The Properties list, the property header and its Photos tab share
   them: a property's own photo is its cover, and the rest of the set stands in for its other photos. */
export const PHOTO: Record<string, string> = { col: '/properties/p1.jpg', jb: '/properties/p2.jpg', ust: '/properties/p3.jpg', ste: '/properties/p4.jpg', hb: '/properties/p5.jpg', js: '/properties/p6.jpg', erh: '/properties/p7.jpg',
  /* The Bailey (2026-11-29), 500px copies from Wikimedia Commons: p8 "Durham - Castle - 03" by Benjamin Smith (CC BY-SA 4.0);
     p9 "Hatfieldkitchenblock" by Leonstojka (CC BY-SA 4.0); p10 "St Chad's College, Durham" by Vbrown1904 (CC BY-SA 4.0);
     p11 "Haughton House, North Bailey, Durham" by Stephen Richards (CC BY-SA 2.0); p12 "8, 9, 10 South Bailey Durham" by
     Tilman2007 (CC BY-SA 4.0). */
  univ: '/properties/p8.jpg', hat: '/properties/p9.jpg', chad: '/properties/p10.jpg', sjc: '/properties/p11.jpg', cuth: '/properties/p12.jpg' };
const ALL = Object.values(PHOTO);

/** The i-th photo of a property: 0 is its cover, later ones cycle through the other stock photos. Undefined if it has none. */
export function photoOf(id: string, i = 0): string | undefined {
  const cover = PHOTO[id];
  if (!cover) return undefined;
  if (i === 0) return cover;
  const rest = ALL.filter((x) => x !== cover);
  return rest[(i - 1) % rest.length];
}
