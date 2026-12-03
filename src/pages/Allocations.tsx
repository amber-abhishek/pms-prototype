import { Navigate, Route, Routes } from 'react-router-dom';
import { OccupancyPage } from './inventory/Occupancy';
import { NotFound } from './Misc';
import { Applications } from './allocations/Applications';
import { Bookings } from './allocations/Bookings';
import { Cycles } from './allocations/Cycles';
import { Offers } from './allocations/Offers';

/** Allocations (BMS): the application queue (tabs: All, To review…), offers, bookings, cycles. Data lives in data/allocations.ts. */
export function AllocationsRoutes() {
  return (
    <Routes>
      <Route index element={<Navigate to="occupancy" replace />} />
      <Route path="occupancy" element={<OccupancyPage />} />
      <Route path="cycles" element={<Cycles />} />
      <Route path="applications" element={<Applications />} />
      <Route path="offers" element={<Offers />} />
      <Route path="bookings" element={<Bookings />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
