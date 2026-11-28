import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { NotFound } from './Misc';
import { ImportsPage } from './inventory/Imports';
import { OccupancyPage } from './inventory/Occupancy';
import { PropertiesPage } from './inventory/Properties';
import { PropertyDetail } from './inventory/PropertyDetail';
import { RentFeesPage } from './inventory/RentFees';
import { CustomFieldsPage, StructuresPage, TagsPage } from './inventory/Setup';
import { UnitsPage } from './inventory/Units';
import { AddPropertyWizard } from './inventory/Wizard';

function Moved({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={`/properties/${to}${search}`} replace />;
}

/* The list, the wizard and an open property share one element type, so moving between them keeps the list mounted:
   its scroll position holds when a row opens its panel (2026-11-29), instead of remounting and jumping to the top. */
function PropertiesWith({ overlay }: { overlay?: 'new' | 'detail' }) {
  return <><PropertiesPage />{overlay === 'new' && <AddPropertyWizard />}{overlay === 'detail' && <PropertyDetail />}</>;
}

export function InventoryRoutes() {
  return (
    <Routes>
      <Route index element={<PropertiesWith />} />
      {/* The wizard is a centred modal over the Properties list (Figma 3884:40957). */}
      <Route path="new" element={<PropertiesWith overlay="new" />} />
      {/* A property opens as a centred modal over the list, not a page. */}
      <Route path=":id" element={<PropertiesWith overlay="detail" />} />
      <Route path="units" element={<UnitsPage />} />
      <Route path="occupancy" element={<OccupancyPage />} />
      <Route path="layouts" element={<StructuresPage />} />
      <Route path="custom-fields" element={<CustomFieldsPage />} />
      <Route path="tags" element={<TagsPage />} />
      <Route path="pricing" element={<RentFeesPage />} />
      {/* Old addresses for Property layouts and Pricing, kept so saved links still open. */}
      <Route path="structures" element={<Moved to="layouts" />} />
      <Route path="rent-fees" element={<Moved to="pricing" />} />
      <Route path="imports" element={<ImportsPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
