import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowCounterClockwise, DotsThree, Monitor } from '../../components/icons';
import { Button, Confirm, PageHeader, Pill, Sheet, SheetHero, SheetRow, SheetSection, listNav } from '../../components/ui';
import { Grid, Person, type C } from '../allocations/common';
import { Menu } from '../inventory/common';
import { useOpen } from '../hooks';
import { changeCount, useSite, type Version } from './Builder';

/* Booking site › History: every publish, newest first. A row opens the version; Restore copies it into the draft,
   and it goes live only when published. */

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function SiteHistory() {
  const s = useSite();
  const [open, setOpen] = useOpen();
  const [restoring, setRestoring] = useState<Version | null>(null);
  const pending = changeCount(s, s.published);
  const liveId = s.history[0]?.id;
  const sel = s.history.find((v) => v.id === open);

  const restore = (v: Version) => {
    s.restore(v.id); setRestoring(null);
    toast.success(`Version ${v.no} restored`, { description: 'Publish changes to make it live.' });
  };
  const ask = (v: Version) => (pending ? setRestoring(v) : restore(v));

  const cols: C<Version>[] = [
    { key: 'no', label: 'Version', className: 'w-[72px]', render: (v) => <span className="font-mono tabular-nums">v{v.no}</span> },
    { key: 'at', label: 'Published', className: 'w-[128px] whitespace-nowrap', render: (v) => <span className="tabular-nums">{v.at.split(', ')[0]}</span> },
    { key: 'time', label: 'Time', className: 'w-[80px] whitespace-nowrap', render: (v) => <span className="tabular-nums text-[#737373]">{v.at.split(', ')[1]}</span> },
    { key: 'by', label: 'Published by', className: 'w-[180px]', render: (v) => <Person name={v.by} /> },
    { key: 'what', label: 'What changed', className: 'max-w-[320px]', render: (v) => <span className="block truncate" title={v.notes.map((n) => n.text).join(' · ')}>{v.notes.length ? v.notes.map((n) => n.text).join(' · ') : 'First publish'}</span> },
    { key: 'n', label: 'Changes', className: 'w-[96px]', render: (v) => <span className="tabular-nums">{v.changes}</span> },
    { key: 'term', label: 'Term', className: 'w-[96px]', render: (v) => <span className="tabular-nums">{v.content.cycle}</span> },
    { key: 'st', label: 'Status', className: 'w-[96px]', render: (v) => (v.id === liveId ? <Pill tone="green">Live</Pill> : <Pill>Replaced</Pill>) },
    { key: 'act', label: '', className: 'w-[56px]', render: (v) => v.id === liveId ? null : (
      <Menu items={[{ label: 'Restore', icon: ArrowCounterClockwise, onClick: () => ask(v) }]} trigger={() => (
        <button type="button" aria-label={`More for version ${v.no}`} className="size-8 rounded-lg border border-[#E5E5E5] bg-white hover:bg-[#F5F5F5] inline-flex items-center justify-center text-[#404040]">
          <DotsThree size={16} strokeWidth={1.75} />
        </button>
      )} />
    ) },
  ];

  return (
    <>
      <PageHeader icon={Monitor} crumbs={['Booking site']} title="Publishing history" />
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 overflow-auto">
          <Grid fill cols={cols} rows={s.history} onRow={(v) => setOpen(v.id)} selected={open ?? undefined} />
        </div>
      </div>
      {sel && (
        <Sheet open onClose={() => setOpen(null)} title="Version" width={520}
          nav={listNav(s.history, (x) => x.id === sel.id, (x) => setOpen(x.id))}
          footer={sel.id === liveId ? undefined : <Button variant="primary" onClick={() => ask(sel)}>Restore</Button>}>
          <SheetHero name={`Version ${sel.no}`} avatar={false} meta={`Published ${sel.at}`}
            facts={[['Published by', sel.by], ['Changes', String(sel.changes)], ['Term', sel.content.cycle]]}>
            {sel.id === liveId ? <Pill tone="green">Live</Pill> : <Pill>Replaced</Pill>}
          </SheetHero>
          <SheetSection title={`Changes · ${sel.notes.length ? plural(sel.notes.length, 'item') : 'first publish'}`}>
            {sel.notes.length
              ? sel.notes.map((n) => <SheetRow key={n.text} title={n.text} />)
              : <p className="text-sm text-[#737373]">The site's first version.</p>}
          </SheetSection>
          <SheetSection title="Site at this version" rows={[
            ['Site name', sel.content.name],
            ['Headline', sel.content.headline],
            ['Sections shown', String(sel.content.sections.filter((x) => x.on).length)],
            ['Form steps', String(sel.content.form.steps.filter((x) => x.visible).length + 1)],
            ['Theme', `${sel.content.font}, ${sel.content.corners} corners`],
            ['Search indexing', sel.content.seo ? 'On' : 'Off'],
          ]} />
        </Sheet>
      )}
      <Confirm open={!!restoring} onClose={() => setRestoring(null)} title={`Restore version ${restoring?.no ?? ''}?`}
        sub={`Your ${plural(pending, 'unpublished change')} will be replaced.`}
        confirm="Restore" onConfirm={() => restoring && restore(restoring)} />
    </>
  );
}
