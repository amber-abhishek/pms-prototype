import { useState } from 'react';
import { toast } from 'sonner';
import { Button, Field, Input, Pill, Select, Table, cx } from '../../../components/ui';
import { CAT_PRIORITIES, GOES_TO, faultCategory, usesOf, useSetup, type CatPriority, type Category } from '../../../data/setup';
import { useRms } from '../../../data/residents';
import { RowMenu } from '../../org/parts';
import { Modal, RadioInline, undoToast, useOnce } from '../kit';

/* R9.2 Repair categories (customer-wide). A category can be renamed or switched off, never deleted (AC-9.2-1):
   a switched-off one stays on the repairs that use it and can't be picked for new ones. */
export type CategoriesTabProps = {
  /** The header's "Add a category" button sets this true; the tab opens its add dialog while it is true. */
  adding: boolean;
  /** Call with false when the add dialog closes (cancel or saved). */
  onAddingChange: (open: boolean) => void;
};

const PRIORITY_TONE: Record<CatPriority, 'orange' | 'grey'> = { Urgent: 'orange', Routine: 'grey' };
const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
/** '' when the name is fine, else the error to show under the field. `self` is the category being renamed. */
const nameError = (name: string, cats: Category[], self?: string) => {
  if (!name.trim()) return 'Enter a name';
  if (cats.some((c) => c.id !== self && norm(c.name) === norm(name))) return 'A category already has this name';
  return '';
};
const repairs = (n: number) => `${n} repair${n === 1 ? '' : 's'}`;

export function CategoriesTab({ adding, onAddingChange }: CategoriesTabProps) {
  const categories = useSetup((s) => s.categories);
  const updateCategory = useSetup((s) => s.updateCategory);
  const [renaming, setRenaming] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const faults = useRms((s) => s.faults);
  const uses: Record<string, number> = {};
  for (const f of faults) { const k = faultCategory(f.category); uses[k] = (uses[k] ?? 0) + 1; }

  const setOn = (c: Category, on: boolean) => {
    updateCategory(c.id, { on });
    if (on) toast.success(`${c.name} switched on`);
    else undoToast(`${c.name} switched off`, () => updateCategory(c.id, { on: true }));
  };

  return (
    <>
      {/* A full-width table like the desks tab: where a category goes, its default priority and how many repairs use it
          each get a column. Status says whether it can be picked for new repairs; the row menu switches it, as that is rare. */}
      <Table fill columns={false} footer={false} paginate={false} rows={categories}
        cols={[
          { key: 'n', label: 'Category', className: 'max-w-[280px]', render: (c) => <span className={cx('block truncate font-medium', !c.on && 'text-[#737373]')} title={c.name}>{c.name}</span> },
          { key: 'g', label: 'Goes to', className: 'max-w-[240px]', render: (c) => <span className="block truncate text-[#525252]">{c.goesTo}</span> },
          { key: 'p', label: 'Default priority', className: 'w-[180px] whitespace-nowrap', render: (c) => <Pill tone={PRIORITY_TONE[c.priority]}>{c.priority}</Pill> },
          { key: 'r', label: 'Repairs', className: 'w-[120px]', render: (c) => <span className="tabular-nums text-[#525252]">{uses[c.name] ?? 0}</span> },
          { key: 's', label: 'Status', className: 'w-[120px]', render: (c) => <Pill tone={c.on ? 'green' : 'grey'}>{c.on ? 'Active' : 'Off'}</Pill> },
          { key: 'm', label: '', className: 'w-[68px]', render: (c) => <RowMenu label={`More for ${c.name}`} items={[
            { label: 'Rename', onClick: () => setRenaming(c) },
            { label: c.on ? 'Switch off' : 'Switch on', onClick: () => setOn(c, !c.on) },
            { label: 'Delete', danger: true, onClick: () => setDeleting(c) },
          ]} /> },
        ]} />
      {adding && <AddCategory onClose={() => onAddingChange(false)} />}
      {renaming && <RenameCategory c={renaming} onClose={() => setRenaming(null)} />}
      {deleting && <DeleteRefused c={deleting} onClose={() => setDeleting(null)} onSwitchOff={() => { setOn(deleting, false); setDeleting(null); }} />}
    </>
  );
}

/** Add a category: name, default priority, goes to. */
function AddCategory({ onClose }: { onClose: () => void }) {
  const categories = useSetup((s) => s.categories);
  const addCategory = useSetup((s) => s.addCategory);
  const once = useOnce();
  const [name, setName] = useState('');
  const [priority, setPriority] = useState<CatPriority>('Routine');
  const [goesTo, setGoesTo] = useState<string>(GOES_TO[0]);
  const [tried, setTried] = useState(false);
  const err = nameError(name, categories);
  const submit = () => once(() => {
    setTried(true);
    if (err) return;
    const clean = name.trim().replace(/\s+/g, ' ');
    addCategory({ name: clean, priority, goesTo, on: true });
    toast.success(`${clean} added`);
    onClose();
  });
  return (
    <Modal open onClose={onClose} title="Add a category" width={480}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={null} onClick={submit}>Add category</Button></>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Name" error={tried ? err || undefined : undefined}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Fire safety" aria-invalid={(tried && !!err) || undefined} />
        </Field>
        <Field label="Default priority"><RadioInline label="Default priority" value={priority} onChange={setPriority} options={CAT_PRIORITIES} /></Field>
        <Field label="Goes to"><Select value={goesTo} onChange={(e) => setGoesTo(e.target.value)}>{GOES_TO.map((g) => <option key={g} value={g}>{g}</option>)}</Select></Field>
      </form>
    </Modal>
  );
}

/** Rename: unique and non-empty. Repairs that use the category follow the new name. */
function RenameCategory({ c, onClose }: { c: Category; onClose: () => void }) {
  const categories = useSetup((s) => s.categories);
  const updateCategory = useSetup((s) => s.updateCategory);
  const once = useOnce();
  const [name, setName] = useState(c.name);
  const [tried, setTried] = useState(false);
  const err = nameError(name, categories, c.id);
  const submit = () => once(() => {
    setTried(true);
    if (err) return;
    const clean = name.trim().replace(/\s+/g, ' ');
    if (clean !== c.name) {
      updateCategory(c.id, { name: clean });
      /* Repairs keep their category under its new name. */
      useRms.getState().patch('faults', (fs) => fs.map((f) => (faultCategory(f.category) === c.name ? { ...f, category: clean } : f)));
      toast.success(`Renamed to ${clean}`);
    }
    onClose();
  });
  return (
    <Modal open onClose={onClose} title="Rename category" width={440}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={null} onClick={submit}>Save</Button></>}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Name" error={tried ? err || undefined : undefined}>
          <Input value={name} onChange={(e) => setName(e.target.value)} aria-invalid={(tried && !!err) || undefined} />
        </Field>
      </form>
    </Modal>
  );
}

/** Delete is always refused (R9.2: never deleted, AC-9.2-1): offer Switch off instead. */
function DeleteRefused({ c, onClose, onSwitchOff }: { c: Category; onClose: () => void; onSwitchOff: () => void }) {
  const n = usesOf(c.name);
  const why = n > 0 ? `${c.name} is used by ${repairs(n)}, so it can’t be deleted.` : 'Categories can’t be deleted.';
  if (!c.on) {
    return (
      <Modal open onClose={onClose} title={`Can’t delete ${c.name}`} width={440} sub={`${why} It’s already switched off, so it can’t be picked for new repairs.`}
        footer={<Button onClick={onClose}>Close</Button>} />
    );
  }
  return (
    <Modal open onClose={onClose} title={`Switch off ${c.name} instead?`} width={440}
      sub={`${why} Switched off, it stays on ${n > 0 ? 'those repairs' : 'past repairs'} and can’t be picked for new ones.`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={null} onClick={onSwitchOff}>Switch off</Button></>} />
  );
}
