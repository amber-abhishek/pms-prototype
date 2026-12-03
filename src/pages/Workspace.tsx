import { Navigate, Route, Routes } from 'react-router-dom';
import { NotFound } from './Misc';
import { ApplicationsReport, OccupancyReport, ReportsLibrary, SimpleReport } from './workspace/Reports';
import { EmailBuilder } from './workspace/EmailTemplates';
import { SettingsAcademicYear, SettingsEmails, SettingsGeneral, SettingsIntegrations, SettingsNotifications, SettingsPayments } from './workspace/Settings';

export function ReportsRoutes() {
  return (
    <Routes>
      <Route index element={<OccupancyReport />} />
      <Route path="library" element={<ReportsLibrary />} />
      <Route path="applications" element={<ApplicationsReport />} />
      <Route path=":id" element={<SimpleReport />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export function SettingsRoutes() {
  return (
    <Routes>
      <Route index element={<SettingsGeneral />} />
      <Route path="academic-year" element={<SettingsAcademicYear />} />
      <Route path="notifications" element={<SettingsNotifications />} />
      <Route path="payments" element={<SettingsPayments />} />
      <Route path="integrations" element={<SettingsIntegrations />} />
      <Route path="emails" element={<SettingsEmails />} />
      <Route path="emails/:id" element={<EmailBuilder />} />
      <Route path="branding" element={<Navigate to="/settings/emails" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
