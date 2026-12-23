import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { HALLS, useRms, type Priority } from './residents';

/* ------------------------------------------------------------------ */
/* Residents setup (RMS PRD R9): desks and contacts, repair categories */
/* ------------------------------------------------------------------ */

/** The customer-wide fallback contact (R9.1). Its name can be changed. */
export type Office = { name: string; phone: string; email: string; hours: string; emergency: string };
/** One property's desk (R9.1). Missing fields are ''. `emergency` is the property's emergency message. */
export type Desk = { name: string; phone: string; email: string; hours: string; emergency: string };
export type CatPriority = 'Urgent' | 'Routine';
/** A repair category (R9.2): renamed or switched off, never deleted. */
export type Category = { id: string; name: string; priority: CatPriority; goesTo: string; on: boolean };

/** The five halls (HALLS without 'All properties'). */
export const SETUP_HALLS: string[] = HALLS.filter((h) => h !== 'All properties');
export const GOES_TO = ['Maintenance team', 'Housekeeping', 'IT service desk'] as const;
export const CAT_PRIORITIES: CatPriority[] = ['Urgent', 'Routine'];

const EMPTY_DESK: Desk = { name: '', phone: '', email: '', hours: '', emergency: '' };
const EMERGENCY_SEED = (hall: string) => `Fire, flood or a threat to safety: call 999 first, then ${hall.replace(' College', '')} porters on the desk number. Out of hours, call the accommodation emergency line on 0191 334 2999.`;

/* Dummy seed per the spec: Ustinov and St Mary's ready; Collingwood and Josephine Butler lack an emergency message;
   Van Mildert has neither. */
const seedDesks = (): Record<string, Desk> => ({
  'Ustinov College': { name: 'Ustinov reception', phone: '0191 334 5600', email: 'ustinov.reception@durham.ac.uk', hours: 'Every day, 08:00–22:00', emergency: EMERGENCY_SEED('Ustinov College') },
  Collingwood: { name: 'Collingwood porters', phone: '0191 334 5000', email: 'collingwood.porters@durham.ac.uk', hours: 'Mon–Fri 08:00–18:00', emergency: '' },
  'Van Mildert': { ...EMPTY_DESK },
  'St Mary’s College': { name: 'St Mary’s lodge', phone: '0191 334 5700', email: 'st-marys.lodge@durham.ac.uk', hours: 'Every day, 07:00–23:00', emergency: EMERGENCY_SEED('St Mary’s College') },
  'Josephine Butler': { name: 'Josephine Butler desk', phone: '0191 334 7260', email: '', hours: 'Mon–Fri 09:00–17:00', emergency: '' },
});

const seedOffice = (): Office => ({ name: 'Accommodation office', phone: '0191 334 2000', email: 'accommodation@durham.ac.uk', hours: 'Mon–Fri 09:00–17:00', emergency: '0191 334 2999' });

const cat = (id: string, name: string, priority: CatPriority = 'Routine', goesTo = 'Maintenance team', on = true): Category => ({ id, name, priority, goesTo, on });
const seedCategories = (): Category[] => [
  cat('c1', 'Heating and hot water', 'Urgent'),
  cat('c2', 'Plumbing and drains'),
  cat('c3', 'Electrics and lighting'),
  cat('c4', 'Kitchen appliances'),
  cat('c5', 'Furniture and fittings'),
  cat('c6', 'Doors, windows and locks', 'Urgent'),
  cat('c7', 'Internet and Wi-Fi', 'Routine', 'IT service desk'),
  cat('c8', 'Pests', 'Urgent'),
  cat('c9', 'Cleaning', 'Routine', 'Housekeeping', false),
  cat('c10', 'Something else'),
];

/* ---------------- Helpers ---------------- */
/** A desk is ready once it has a name and phone AND an emergency message. */
export const deskReady = (d: Desk | undefined): boolean => !!d && !!d.name.trim() && !!d.phone.trim() && !!d.emergency.trim();
/** What a desk still lacks, as plain text for the table ('' when ready). */
export const missingOf = (d: Desk | undefined): string => {
  const contacts = !!d && !!d.name.trim() && !!d.phone.trim();
  const message = !!d && !!d.emergency.trim();
  if (contacts && message) return '';
  if (!contacts && !message) return 'No desk contacts, no emergency message';
  return contacts ? 'No emergency message' : 'No desk contacts';
};

/** The seed's older fault categories, mapped onto the PRD categories (same map Maintenance uses). */
export const OLD_CATEGORY: Record<string, string> = {
  Plumbing: 'Plumbing and drains', Heating: 'Heating and hot water', Electrical: 'Electrics and lighting', Access: 'Doors, windows and locks', Windows: 'Doors, windows and locks',
  IT: 'Internet and Wi-Fi', Furniture: 'Furniture and fittings', Appliances: 'Kitchen appliances', Laundry: 'Kitchen appliances', Damp: 'Cleaning',
};
/** A fault's category name as a PRD category. A name that is a current category wins (so an added or renamed
 *  "Laundry" stays itself); otherwise old seed labels are mapped. Unknown names stay as they are. */
export const faultCategory = (c: string): string =>
  useSetup.getState().categories.some((x) => x.name === c) ? c : OLD_CATEGORY[c] ?? c;
/** How many repairs (useRms faults) use this category. Not reactive: call it in a handler or a render that already re-renders. */
export const usesOf = (categoryName: string): number => useRms.getState().faults.filter((f) => faultCategory(f.category) === categoryName).length;

/** A category's default priority as the faults' Priority ('High' = PRD Urgent, 'Normal' = PRD Routine). */
export const PRIORITY_OF = (categoryName: string): Priority => {
  const c = useSetup.getState().categories.find((x) => x.name === categoryName);
  return c?.priority === 'Urgent' ? 'High' : 'Normal';
};

/* ---------------- Store ---------------- */
type Data = { office: Office; desks: Record<string, Desk>; categories: Category[] };
type SetupState = Data & {
  setOffice: (patch: Partial<Office>) => void;
  /** Patch one property's desk (creates it from empty fields if missing). */
  setDesk: (hall: string, patch: Partial<Desk>) => void;
  /** Add a category; id is generated when omitted. Returns the new id. */
  addCategory: (c: Omit<Category, 'id'> & { id?: string }) => string;
  updateCategory: (id: string, patch: Partial<Omit<Category, 'id'>>) => void;
};

export const useSetup: UseBoundStore<StoreApi<SetupState>> = create<SetupState>()(
  persist(
    (set) => ({
      office: seedOffice(),
      desks: seedDesks(),
      categories: seedCategories(),
      setOffice: (patch) => set((s) => ({ office: { ...s.office, ...patch } })),
      setDesk: (hall, patch) => set((s) => ({ desks: { ...s.desks, [hall]: { ...EMPTY_DESK, ...s.desks[hall], ...patch } } })),
      addCategory: (c) => {
        const id = c.id ?? `c${Date.now().toString(36)}`;
        /* New categories go before the catch-all 'Something else', which stays last in every list. */
        set((s) => {
          const at = s.categories.findIndex((x) => x.name === 'Something else');
          const next = [...s.categories];
          next.splice(at < 0 ? next.length : at, 0, { ...c, id });
          return { categories: next };
        });
        return id;
      },
      updateCategory: (id, patch) => set((s) => ({ categories: s.categories.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
    }),
    { name: 'pms-setup', version: 1, storage: createJSONStorage(() => sessionStorage), partialize: (s) => ({ office: s.office, desks: s.desks, categories: s.categories }) },
  ),
);
