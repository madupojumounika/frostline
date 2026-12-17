import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import { api } from '../services/api';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { KpiGridSkeleton, CardSkeleton } from '../components/ui/Skeletons';

export default function AnalyticsPage() {
  const [region, setRegion] = useState('all');
  const [days, setDays] = useState('30');

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', region, days],
    queryFn: async () => (await api.get(`/analytics?region=${region}&days=${days}`)).data,
  });

  const summary = data?.summary || {};

  return (
    <DashboardLayout
      title="Operational Analytics & Impact"
      subtitle="Track request resolution velocity, regional demand, stock capacity, and volunteer participation."
      actionSlot={
        <div className="flex items-center gap-2">
          {data?.isDemoDataPresent && (
            <span className="hidden rounded-md border border-glacier-200 bg-glacier-100 px-2.5 py-1 font-mono text-[10px] font-semibold text-glacier-700 sm:inline-block">
              INCLUDES SIMULATED DEMO DATA
            </span>
          )}
          <select
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="input-field w-36 py-1.5 text-xs"
          >
            <option value="all">All Regions</option>
            <option value="Metro Core">Metro Core</option>
            <option value="Metro North">Metro North</option>
            <option value="Metro South">Metro South</option>
            <option value="East Metro">East Metro</option>
          </select>
          <select
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="input-field w-28 py-1.5 text-xs"
          >
            <option value="7">Last 7d</option>
            <option value="30">Last 30d</option>
            <option value="90">Last 90d</option>
          </select>
        </div>
      }
    >
      {isLoading ? (
        <div className="space-y-6">
          <KpiGridSkeleton count={4} />
          <CardSkeleton rows={6} />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="panel p-5">
              <p className="text-xs text-glacier-500">Requests Received</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-navy-900">
                {summary.requestsReceived ?? 0}
              </p>
            </div>
            <div className="panel p-5">
              <p className="text-xs text-glacier-500">Requests Resolved</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700">
                {summary.requestsResolved ?? 0}
              </p>
            </div>
            <div className="panel p-5">
              <p className="text-xs text-glacier-500">Pending Requests</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-urgent-600">
                {summary.pendingRequests ?? 0}
              </p>
            </div>
            <div className="panel p-5">
              <p className="text-xs text-glacier-500">Avg Resolution Time</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-arctic-700">
                {summary.avgResolutionMinutes ?? 0} min
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="panel p-5">
              <h2 className="text-sm font-semibold text-navy-900">
                Requests Received vs Resolved Over Time
              </h2>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.dailyTrend || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area
                      type="monotone"
                      dataKey="received"
                      name="Received"
                      stroke="#1E6091"
                      fill="#BAE0FB"
                    />
                    <Area
                      type="monotone"
                      dataKey="resolved"
                      name="Resolved"
                      stroke="#059669"
                      fill="#A7F3D0"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel p-5">
              <h2 className="text-sm font-semibold text-navy-900">Request Categories Breakdown</h2>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.requestsByCategory || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Requests" fill="#081221" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel p-5">
              <h2 className="text-sm font-semibold text-navy-900">Regional Assistance Distribution</h2>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.regionalDistribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="region" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="total" name="Total" fill="#1E6091" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="resolved" name="Resolved" fill="#059669" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="critical" name="Critical" fill="#EA580C" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel p-5">
              <h2 className="text-sm font-semibold text-navy-900">
                Available Resource Capacity by Centre
              </h2>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.resourceDistribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="centerName" tick={{ fontSize: 9 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="bedsAvailable" name="Beds" fill="#081221" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="blanketsAvailable" name="Blankets" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="border-b border-glacier-100 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-navy-900">Volunteer Participation Summary</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-glacier-50 text-[11px] uppercase tracking-wider text-glacier-500">
                  <tr>
                    <th className="px-5 py-3">Volunteer</th>
                    <th className="px-5 py-3">Region</th>
                    <th className="px-5 py-3">Current Status</th>
                    <th className="px-5 py-3 text-right">Completed Assists</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-glacier-100">
                  {(data?.volunteerParticipation || []).map((v) => (
                    <tr key={v.name}>
                      <td className="px-5 py-3 font-medium text-navy-900">{v.name}</td>
                      <td className="px-5 py-3 text-glacier-600">{v.region}</td>
                      <td className="px-5 py-3 capitalize">{v.status}</td>
                      <td className="px-5 py-3 text-right font-mono font-semibold text-navy-900">
                        {v.completed}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
