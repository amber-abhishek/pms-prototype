import { Route, Routes } from 'react-router-dom';
import { NotFound } from './Misc';
import { ResidentDetail, ResidentsList } from './residents/ResidentsPage';
import { RequestDetail, RequestsList } from './residents/Requests';
import { NoticePage } from './residents/Notices';
import { FaultDetail, MaintenanceList } from './residents/Maintenance';
import { SetupPage } from './residents/Setup';

/**
 * Residents (RMS). Lists keep `?open=<id>` deep links working by redirecting to the
 * record's own page: /residents/maintenance?open=m1 → /residents/maintenance/m1.
 */
export function ResidentsRoutes() {
  return (
    <Routes>
      <Route index element={<ResidentsWith />} />
      <Route path="maintenance" element={<MaintenanceList />} />
      <Route path="maintenance/:id" element={<FaultDetail />} />
      <Route path="requests" element={<RequestsList />} />
      <Route path="requests/:id" element={<RequestDetail />} />
      <Route path="notices" element={<NoticePage />} />
      <Route path="notices/:id" element={<NoticePage />} />
      <Route path="setup" element={<SetupPage />} />
      <Route path=":id" element={<ResidentsWith detail />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

/* One element type for the list and a resident's sheet over it, so opening the sheet keeps the list mounted and
   scrolled where it was (2026-11-29), as Properties does. */
function ResidentsWith({ detail }: { detail?: boolean }) {
  return <><ResidentsList />{detail && <ResidentDetail />}</>;
}
