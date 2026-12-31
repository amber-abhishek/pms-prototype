import { useState } from 'react';
import { Plus, SlidersHorizontal } from '../../components/icons';
import { Button, Tabs, Toolbar } from '../../components/ui';
import { RHeader } from './kit';
import { useTab } from '../hooks';
import { DesksTab } from './setup/DesksTab';
import { CategoriesTab } from './setup/CategoriesTab';

/* Residents setup (RMS PRD R9): each property's desk and emergency message (R9.1), and the customer-wide repair
   categories (R9.2). The header's one action belongs to the categories tab. */
export type SetupTab = 'desks' | 'categories';

export function SetupPage() {
  const [tab, setTab] = useTab<SetupTab>('desks');
  const [adding, setAdding] = useState(false);
  return (
    <>
      <RHeader icon={SlidersHorizontal} crumbs={[['Residents']]} title="Setup">
        {tab === 'categories' && <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Add a category</Button>}
      </RHeader>
      <Toolbar>
        <Tabs value={tab} onChange={setTab} tabs={[{ id: 'desks', label: 'Desks and contacts' }, { id: 'categories', label: 'Repair categories' }]} />
      </Toolbar>
      {/* Both tabs are full-width tables, like the other Residents lists. */}
      {tab === 'desks' ? <DesksTab /> : <CategoriesTab adding={adding} onAddingChange={setAdding} />}
    </>
  );
}
