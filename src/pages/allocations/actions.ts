import { toast } from 'sonner';
import { ME, NOW, TODAY, addDays, firstName, revertData, type App, type Data, type Offer, useAlloc } from '../../data/allocations';

/** Mutations shared by the Applications, Offers and Bookings screens. Each returns nothing and toasts with Undo. */
export function useAllocActions() {
  const up = useAlloc((s) => s.up);
  const snap = useAlloc((s) => s.snap);
  const restore = useAlloc((s) => s.restore);
  /* Call before a change. Undo puts back only what that one change did (caught on the store's next update),
     so undoing an earlier action never wipes out a later one. */
  const withUndo = () => {
    const before = snap();
    let after: Data | null = null;
    const stop = useAlloc.subscribe((st) => { after = st.snap(); stop(); });
    return { label: 'Undo', onClick: () => { if (after) restore(revertData(before, after, snap())); } };
  };
  /* A second click lands before the screen updates; read the store, not the stale row, and do nothing twice. */
  const now = (a: App) => useAlloc.getState().apps.find((x) => x.id === a.id) ?? a;

  const setApp = (d: Data, id: string, p: Partial<App>) => d.apps.map((a) => (a.id === id ? { ...a, ...p, log: [...(p.log ?? []), ...(a.log ?? [])] } : a));

  /** Allocate a unit and send the offer (unless email is off, then the offer waits). */
  function allocate(a: App, hall: string, room: string, code: string, opt: { days: number; email: boolean; override?: string; by?: string }) {
    const unit = `${hall} · ${code}`;
    if (now(a).status === 'allocated' && now(a).unit === unit) return;
    const undo = withUndo();
    const by = opt.by ?? ME;
    up((d) => {
      const offer: Offer = { id: `o${Date.now()}${a.ref}`, name: a.name, appId: a.id, hall, room, unit: code, status: 'open', sent: TODAY, expires: addDays(NOW.replace(' 10:42', ' 17:00'), opt.days), leftH: opt.days * 24, reminders: 0, next: opt.email ? 'Offer emailed · reminder at 48h' : 'Offer ready · not emailed yet', recent: true };
      return {
        apps: setApp(d, a.id, { status: 'allocated', unit, allocBy: by, allocOn: TODAY, offer: 'Offer open', override: opt.override, log: [{ t: `Allocated ${unit} and ${opt.email ? 'emailed the offer' : 'saved the offer'} · ${by}`, when: NOW.replace(' 10:42', ', 10:42'), sub: opt.override ? `override: “${opt.override}”` : undefined }] }),
        offers: [offer, ...d.offers.filter((o) => !(o.name === a.name && o.status === 'open'))],
        recent: [offer.id, ...d.recent],
        used: { ...d.used, [`${hall}|${room}`]: (d.used[`${hall}|${room}`] ?? 0) + 1 },
        usedUnits: [...d.usedUnits, unit],
        cycles: d.cycles.map((c) => (c.name === a.cycle ? { ...c, allocated: c.allocated + 1 } : c)),
      };
    });
    toast.success(`${a.name} allocated to ${hall} ${code} · offer ${opt.email ? 'sent' : 'saved'}`, { action: undo });
  }

  function reject(a: App, reason: string, email: boolean) {
    if (now(a).status === 'rejected') return;
    const undo = withUndo();
    up((d) => ({ apps: setApp(d, a.id, { status: 'rejected', reason, rejBy: ME, rejOn: TODAY, emailed: email, log: [{ t: `Rejected by ${ME}`, when: '27 Oct, 10:44', sub: reason }] }) }));
    toast(`${a.name}’s application rejected`, { description: `${reason}${email ? ` · ${firstName(a.name)} has been emailed` : ''}`, action: undo });
  }

  function toQueue(a: App) {
    if (now(a).status === 'review') return;
    up((d) => ({ apps: setApp(d, a.id, { status: 'review', reason: undefined, why: undefined, log: [{ t: `Moved back to To review by ${ME}`, when: '27 Oct, 10:45' }] }) }));
    toast.success(`${a.name} is back in To review`);
  }

  function verify(a: App, req: string) {
    up((d) => ({ apps: setApp(d, a.id, { toCheck: (a.toCheck ?? []).filter((r) => r !== req), log: [{ t: `${ME} verified ${req.toLowerCase()}`, when: '27 Oct, 10:43' }] }) }));
    toast.success(`${req} verified`, { description: `Counted for ${a.name}’s matching from now on` });
  }

  return { allocate, reject, toQueue, verify, withUndo };
}
