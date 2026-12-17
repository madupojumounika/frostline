import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldAlert,
  ArrowRight,
  Compass,
  CheckCircle2,
  Cpu,
  MapPin,
  Snowflake,
  Navigation,
  Radio,
  Flame,
  HeartHandshake,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { PublicNavbar } from '../components/layout/PublicNavbar';
import { FrostlineMap } from '../components/map/FrostlineMap';
import { OperatingStatusBadge, VerificationBadge } from '../components/ui/StatusBadge';
import { ROLE_DASHBOARD_PATH } from '../utils/formatters';

const WORKFLOW_STAGES = [
  {
    step: '01',
    key: 'request',
    title: 'Request',
    color: 'from-orange-500 to-rose-500',
    ring: 'ring-orange-400/50',
    dot: 'bg-orange-500',
    actor: 'Resident in Distress',
    headline: 'A distress signal pinpoints need, people count, and urgency in 45 seconds.',
    desc: 'Citizens report heating loss, shelter needs, or exposure from mobile or desktop with GPS coordinates and required winter gear.',
    metric: 'Instant EOC broadcast + unique reference code',
  },
  {
    step: '02',
    key: 'match',
    title: 'Match',
    color: 'from-cyan-500 to-sky-600',
    ring: 'ring-cyan-400/50',
    dot: 'bg-cyan-500',
    actor: 'Weighted Intelligence Engine',
    headline: 'Capacity, verification, and freshness outrank blind proximity.',
    desc: 'Frostline scores every open centre across 6 transparent factors—automatically skipping closer full annexes in favour of verified hubs with open beds.',
    metric: '0–100 auditable score + 3 backup alternatives',
  },
  {
    step: '03',
    key: 'assign',
    title: 'Assign',
    color: 'from-blue-600 to-indigo-600',
    ring: 'ring-blue-400/50',
    dot: 'bg-blue-600',
    actor: 'Atomic Reservation Guard',
    headline: 'Beds, blankets, and responders lock without double-booking.',
    desc: 'Conditional database updates reserve exact stock and claim a single available volunteer simultaneously so nothing is ever over-promised.',
    metric: 'Zero concurrent bed or volunteer conflicts',
  },
  {
    step: '04',
    key: 'assist',
    title: 'Assist',
    color: 'from-teal-500 to-emerald-500',
    ring: 'ring-teal-400/50',
    dot: 'bg-teal-500',
    actor: 'Verified Field Responder',
    headline: 'Guided navigation with automatic failover if plans change.',
    desc: 'Volunteers navigate directly to the resident and warming centre. If a responder declines or a shelter fills up, Frostline immediately re-routes.',
    metric: 'Live Socket.IO telemetry to citizen & EOC',
  },
  {
    step: '05',
    key: 'resolve',
    title: 'Resolve',
    color: 'from-emerald-500 to-green-600',
    ring: 'ring-emerald-400/50',
    dot: 'bg-emerald-500',
    actor: 'Confirmed Relief',
    headline: 'Verified completion frees capacity and updates regional impact.',
    desc: 'Confirmed delivery closes the request, returns the volunteer to available duty, and writes an immutable entry to the audit trail.',
    metric: 'Verified SLA tracking + regional analytics',
  },
];

const MATCH_SCENARIOS = [
  {
    id: 'shelter',
    label: 'Emergency Shelter (2 People)',
    badge: 'CRITICAL • -22°C',
    rejected: {
      name: 'Cedar-Riverside Warming Annex',
      dist: '0.4 km',
      issue: '0 open beds • Status: FULL — Disqualified despite being closest.',
    },
    winner: {
      name: 'North Loop Municipal Warming Hub',
      dist: '1.8 km',
      score: 94,
      reason: '18 verified beds available, updated 18m ago, 2 AWD volunteers nearby.',
      weights: [
        { name: 'Capacity', pct: 32, color: 'bg-emerald-400' },
        { name: 'Distance', pct: 22, color: 'bg-cyan-400' },
        { name: 'Verified', pct: 16, color: 'bg-sky-400' },
        { name: 'Suitability', pct: 14, color: 'bg-blue-400' },
        { name: 'Freshness', pct: 8, color: 'bg-teal-400' },
        { name: 'Volunteers', pct: 6, color: 'bg-amber-400' },
      ],
    },
  },
  {
    id: 'heating',
    label: 'Heating Outage (3 People)',
    badge: 'HIGH • POWER LOSS',
    rejected: {
      name: 'Powderhorn Community Hall',
      dist: '1.4 km',
      issue: 'Unverified listing • Inventory stale (>16h) — Penalized in ranking.',
    },
    winner: {
      name: 'Northeast Winter Medical & Heating Post',
      dist: '2.9 km',
      score: 91,
      reason: '22 portable heating units verified in stock, updated 24m ago.',
      weights: [
        { name: 'Capacity', pct: 30, color: 'bg-emerald-400' },
        { name: 'Distance', pct: 19, color: 'bg-cyan-400' },
        { name: 'Verified', pct: 16, color: 'bg-sky-400' },
        { name: 'Suitability', pct: 14, color: 'bg-blue-400' },
        { name: 'Freshness', pct: 8, color: 'bg-teal-400' },
        { name: 'Volunteers', pct: 6, color: 'bg-amber-400' },
      ],
    },
  },
  {
    id: 'supplies',
    label: 'Blankets & Coats (4 People)',
    badge: 'HIGH • OUTREACH',
    rejected: {
      name: 'Cedar-Riverside Warming Annex',
      dist: '1.1 km',
      issue: 'Only 6 blankets remaining • Low stock reserve warning.',
    },
    winner: {
      name: 'St. Paul Riverfront Relief Depot',
      dist: '4.6 km',
      score: 89,
      reason: '120 wool blankets & 85 coat kits verified, loading bay ready.',
      weights: [
        { name: 'Capacity', pct: 32, color: 'bg-emerald-400' },
        { name: 'Distance', pct: 17, color: 'bg-cyan-400' },
        { name: 'Verified', pct: 16, color: 'bg-sky-400' },
        { name: 'Suitability', pct: 14, color: 'bg-blue-400' },
        { name: 'Freshness', pct: 6, color: 'bg-teal-400' },
        { name: 'Volunteers', pct: 4, color: 'bg-amber-400' },
      ],
    },
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeStageIdx, setActiveStageIdx] = useState(1);
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [previewMode, setPreviewMode] = useState('map');

  const { data: publicData } = useQuery({
    queryKey: ['public-overview'],
    queryFn: async () => (await api.get('/public/overview')).data,
  });

  const handleGetHelp = () => {
    if (user) {
      navigate('/dashboard/citizen?newRequest=1');
    } else {
      navigate('/emergency-help');
    }
  };

  const activeStage = WORKFLOW_STAGES[activeStageIdx];
  const activeScenario = MATCH_SCENARIOS[scenarioIdx];
  const centers = publicData?.centers || [];

  return (
    <div className="min-h-screen bg-[#F4F9FD] text-navy-900 overflow-x-hidden">
      <PublicNavbar />

      <section className="relative overflow-hidden bg-[#040B16] text-white">
        <div className="absolute inset-0">
          <img
            src="/images/winter-corridor.jpg"
            alt="Snow-covered metropolitan winter corridor under twilight streetlights"
            className="h-full w-full object-cover opacity-70 brightness-75 contrast-105"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <div className="absolute -left-24 -top-28 h-[420px] w-[540px] rounded-full bg-cyan-500/20 blur-[110px]" />
          <div className="absolute right-[-80px] top-10 h-[380px] w-[480px] rounded-full bg-emerald-400/15 blur-[110px]" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#040B16]/85 via-[#061326]/55 to-[#040B16]/30" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#040B16] via-transparent to-[#040B16]/40" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 pb-28 pt-14 sm:px-6 sm:pt-20 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="space-y-6 lg:col-span-7"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-[#040B16]/60 px-4 py-1.5 text-xs font-medium text-cyan-200 backdrop-blur-md">
                <Snowflake className="h-3.5 w-3.5 text-cyan-300" />
                <span>Every Request. Every Resource. Every Life Matters.</span>
              </div>

              <h1 className="text-4xl font-bold tracking-tight text-white sm:text-6xl sm:leading-[1.04]">
                When Winter Gets Hard,{' '}
                <span className="bg-gradient-to-r from-cyan-300 via-sky-200 to-emerald-300 bg-clip-text text-transparent">
                  Help Should Be Closer.
                </span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Frostline orchestrates real-time winter relief—connecting people in freezing conditions with verified warming centres, live blanket and heater stock, and nearby volunteers through transparent intelligence.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={handleGetHelp}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition hover:brightness-110"
                >
                  <ShieldAlert className="h-4 w-4" />
                  Get Emergency Help
                </button>
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-2 rounded-full border border-cyan-300/35 bg-white/10 px-6 py-3.5 text-sm font-medium text-white backdrop-blur-md transition hover:bg-white/15"
                >
                  <Compass className="h-4 w-4 text-cyan-300" />
                  Explore Live Network
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium text-cyan-200 transition hover:text-white"
                >
                  Demo Console <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.1 }}
              className="relative flex flex-col items-center lg:col-span-5"
            >
              <div className="relative flex h-[320px] w-[320px] items-center justify-center sm:h-[360px] sm:w-[360px]">
                <div className="absolute inset-0 rounded-full border border-cyan-400/20 bg-gradient-to-br from-cyan-500/10 via-transparent to-emerald-500/10 backdrop-blur-sm" />
                <div className="absolute inset-7 rounded-full border border-dashed border-sky-300/25" />
                <div className="absolute inset-16 rounded-full border border-emerald-400/25 bg-navy-900/60" />

                <div className="relative z-10 text-center space-y-1">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    LIVE CORRIDOR
                  </span>
                  <p className="font-mono text-4xl font-bold text-white">
                    {publicData?.stats?.openBeds ?? 45}
                  </p>
                  <p className="text-xs text-cyan-100">Open Verified Beds</p>
                </div>

                <div className="absolute -left-2 top-10 rounded-full border border-cyan-400/35 bg-[#08162B]/90 px-3.5 py-2 shadow-elevated backdrop-blur-md">
                  <p className="font-mono text-xs font-bold text-cyan-300">
                    {publicData?.stats?.verifiedCenters ?? 4} Hubs
                  </p>
                  <p className="text-[10px] text-slate-300">Verified Stock</p>
                </div>

                <div className="absolute -right-2 top-16 rounded-full border border-emerald-400/35 bg-[#08162B]/90 px-3.5 py-2 shadow-elevated backdrop-blur-md">
                  <p className="font-mono text-xs font-bold text-emerald-300">
                    {publicData?.stats?.activeVolunteers ?? 3} Responders
                  </p>
                  <p className="text-[10px] text-slate-300">Active Fleet</p>
                </div>

                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-orange-400/40 bg-[#08162B]/90 px-4 py-2 shadow-elevated backdrop-blur-md whitespace-nowrap">
                  <span className="font-mono text-xs font-semibold text-orange-300">
                    {publicData?.stats?.activeDemandClusters ?? 3} Active Demand Zones (Simulated)
                  </span>
                </div>
              </div>
            </motion.div>
          </div>
        </div>

        <svg
          viewBox="0 0 1440 90"
          className="relative -mb-px block w-full text-[#F4F9FD]"
          preserveAspectRatio="none"
        >
          <path
            fill="currentColor"
            d="M0,48 C280,96 560,0 880,44 C1140,80 1320,30 1440,54 L1440,90 L0,90 Z"
          />
        </svg>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 -mt-4 mb-10">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-full border border-cyan-200/80 bg-gradient-to-r from-white via-cyan-50/70 to-emerald-50/70 px-6 py-3 text-xs shadow-subtle">
          <div className="flex items-center gap-2 font-medium text-navy-900">
            <Radio className="h-4 w-4 text-cyan-600" />
            <span>Live Frostline Coordination Pipeline</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-mono text-[11px] text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Atomic Capacity Guard
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-cyan-500" /> 12h Stock Freshness Audit
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-orange-500" /> Auto-Reassign & Escalation
            </span>
          </div>
        </div>
      </div>

      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <span className="bg-gradient-to-r from-cyan-600 to-blue-700 bg-clip-text font-mono text-xs font-bold uppercase tracking-widest text-transparent">
              Live Operational Surface
            </span>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
              Explore live shelters and anonymized demand right here.
            </h2>
          </div>

          <div className="inline-flex rounded-full border border-sky-200 bg-white p-1 shadow-subtle">
            <button
              type="button"
              onClick={() => setPreviewMode('map')}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                previewMode === 'map'
                  ? 'bg-gradient-to-r from-navy-900 to-blue-800 text-white'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Interactive Map
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('ledger')}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                previewMode === 'ledger'
                  ? 'bg-gradient-to-r from-navy-900 to-blue-800 text-white'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Live Shelter Ledger ({centers.length})
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-cyan-200/70 bg-gradient-to-br from-white via-sky-50/40 to-teal-50/40 p-3 shadow-elevated sm:p-4">
          {previewMode === 'map' ? (
            <div className="grid gap-5 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-8">
                <FrostlineMap
                  height="400px"
                  centers={centers}
                  anonymizedZones={publicData?.anonymizedDemandZones || []}
                />
              </div>
              <div className="space-y-5 px-2 py-2 lg:col-span-4">
                <div className="space-y-2">
                  <span className="inline-block rounded-full bg-cyan-100 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-800">
                    Simulated Corridor Dataset
                  </span>
                  <h3 className="text-xl font-bold text-navy-900">
                    Verified capacity meets privacy-first mapping.
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Click any marker to inspect live beds, blankets, and verification timestamps. Resident contact info and exact home locations are protected from public views.
                  </p>
                </div>

                <div className="space-y-2.5 border-l-2 border-cyan-400 pl-4 text-xs">
                  {centers.slice(0, 3).map((c) => (
                    <Link
                      key={c._id}
                      to={`/resources/${c._id}`}
                      className="flex items-center justify-between gap-2 py-1 hover:text-cyan-700"
                    >
                      <span className="truncate font-semibold">{c.name.replace(' [Simulated]', '')}</span>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-emerald-700">
                        {c.inventory?.bedsAvailable ?? 0} beds
                      </span>
                    </Link>
                  ))}
                </div>

                <div className="flex flex-col gap-2">
                  <Link to="/explore" className="btn-primary rounded-full">
                    Open Full Map Explorer <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl bg-white p-2">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Warming Hub (Simulated)</th>
                    <th className="px-4 py-3">Region</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Verification</th>
                    <th className="px-4 py-3">Available Stock</th>
                    <th className="px-4 py-3 text-right">Dossier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {centers.map((c) => (
                    <tr key={c._id} className="hover:bg-cyan-50/40">
                      <td className="px-4 py-3.5 font-semibold text-navy-900">{c.name}</td>
                      <td className="px-4 py-3.5 text-slate-600">{c.city} • {c.region}</td>
                      <td className="px-4 py-3.5"><OperatingStatusBadge status={c.operatingStatus} /></td>
                      <td className="px-4 py-3.5">
                        <VerificationBadge status={c.verificationStatus} isSimulated={c.isSimulated} />
                      </td>
                      <td className="px-4 py-3.5 font-mono text-navy-900">
                        {c.inventory?.bedsAvailable ?? 0} beds • {c.inventory?.blanketsAvailable ?? 0} blankets
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link to={`/resources/${c._id}`} className="font-semibold text-cyan-700 hover:underline">
                          View →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="bg-gradient-to-r from-orange-500 via-cyan-600 to-emerald-600 bg-clip-text font-mono text-xs font-bold uppercase tracking-widest text-transparent">
            Continuous Five-Stage Pipeline
          </span>
          <h2 className="text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
            REQUEST → MATCH → ASSIGN → ASSIST → RESOLVE
          </h2>
        </div>

        <div className="relative mt-12">
          <div className="hidden md:block absolute left-10 right-10 top-6 h-1 rounded-full bg-gradient-to-r from-orange-400 via-cyan-500 to-emerald-500 opacity-35" />

          <div className="relative grid grid-cols-2 gap-4 sm:grid-cols-5">
            {WORKFLOW_STAGES.map((stage, idx) => {
              const active = idx === activeStageIdx;
              return (
                <button
                  key={stage.key}
                  type="button"
                  onClick={() => setActiveStageIdx(idx)}
                  className="group flex flex-col items-center text-center focus:outline-none"
                >
                  <div
                    className={`relative z-10 flex h-12 w-12 items-center justify-center rounded-full font-mono text-xs font-bold text-white shadow-md transition-transform ${
                      active ? `scale-110 bg-gradient-to-br ${stage.color} ring-4 ${stage.ring}` : 'bg-navy-800/80 group-hover:scale-105'
                    }`}
                  >
                    {stage.step}
                  </div>
                  <span
                    className={`mt-3 text-sm font-bold transition ${
                      active ? 'text-navy-900' : 'text-slate-500 group-hover:text-navy-900'
                    }`}
                  >
                    {stage.title}
                  </span>
                  <span className="text-[11px] text-slate-500">{stage.actor}</span>
                </button>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeStage.key}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="mt-10 grid items-center gap-8 rounded-3xl bg-gradient-to-r from-navy-900 via-[#0C213D] to-[#0A2F42] p-8 text-white shadow-elevated sm:p-10 lg:grid-cols-12"
          >
            <div className="space-y-3 lg:col-span-8">
              <div className="flex items-center gap-2.5">
                <span className={`h-2.5 w-2.5 rounded-full ${activeStage.dot}`} />
                <span className="font-mono text-xs font-semibold uppercase tracking-widest text-cyan-200">
                  Stage {activeStage.step} • {activeStage.actor}
                </span>
              </div>
              <h3 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {activeStage.headline}
              </h3>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
                {activeStage.desc}
              </p>
            </div>
            <div className="border-t border-white/15 pt-5 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
              <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-300">
                Platform Guarantee
              </p>
              <p className="mt-2 text-sm font-medium text-white">{activeStage.guarantee}</p>
            </div>
          </motion.div>
        </AnimatePresence>
      </section>

      <section id="network" className="relative py-20 bg-gradient-to-b from-[#F4F9FD] via-white to-[#EEF7FC]">
        <div className="mx-auto max-w-7xl space-y-24 px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="relative lg:col-span-6">
              <div className="relative mx-auto max-w-lg">
                <div className="absolute -inset-4 rounded-[3rem] bg-gradient-to-tr from-cyan-400/30 via-sky-300/20 to-emerald-400/30 blur-2xl" />
                <div className="relative overflow-hidden rounded-tl-[5rem] rounded-br-[5rem] rounded-tr-2xl rounded-bl-2xl border-2 border-white shadow-elevated bg-gradient-to-br from-navy-900 via-blue-900 to-cyan-800 aspect-[4/3]">
                  <img
                    src="/images/hero-shelter.jpg"
                    alt="Warming shelter entrance glowing warmly against snowy evening"
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-950/70 via-transparent to-transparent" />
                  <div className="absolute bottom-5 left-6 right-6 flex items-center justify-between text-white">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-cyan-200">
                        Verified Warming Hubs
                      </p>
                      <p className="text-sm font-semibold">Timestamped Bed & Supply Truth</p>
                    </div>
                    <Flame className="h-6 w-6 text-orange-400" />
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-5 lg:col-span-6">
              <span className="inline-flex items-center gap-2 rounded-full bg-cyan-100 px-3 py-1 font-mono text-xs font-semibold text-cyan-900">
                <ShieldCheck className="h-3.5 w-3.5 text-cyan-700" />
                Verified Resource Network
              </span>
              <h2 className="text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
                Stop sending families to full shelters in freezing weather.
              </h2>
              <p className="text-base leading-relaxed text-slate-600">
                Shelter managers update open beds, wool blankets, winter coats, meals, and portable heaters in seconds. Frostline automatically stamps every update and flags stale data older than 12 hours as <span className="font-semibold text-rose-600">Outdated</span>.
              </p>
              <div className="flex flex-wrap gap-6 pt-2 text-sm font-medium text-navy-900">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Atomic bed locks
                </span>
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-cyan-600" /> Auto-reroute on rejection
                </span>
              </div>
            </div>
          </div>

          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-6">
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 font-mono text-xs font-semibold text-emerald-900">
                <HeartHandshake className="h-3.5 w-3.5 text-emerald-700" />
                Volunteer Coordination
              </span>
              <h2 className="text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
                One active dispatch per volunteer—zero duplicate calls.
              </h2>
              <p className="text-base leading-relaxed text-slate-600">
                Verified volunteers toggle availability, accept or claim nearby requests, launch OpenStreetMap directions straight to the resident, and mark completion. Declined tasks immediately auto-assign to the next closest responder.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/register?role=volunteer"
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-teal-600 to-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md transition hover:brightness-110"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Join Volunteer Fleet
                </Link>
                <Link to="/explore" className="text-xs font-semibold text-cyan-700 hover:underline">
                  Inspect Active Hubs →
                </Link>
              </div>
            </div>

            <div className="relative lg:col-span-6">
              <div className="relative mx-auto max-w-lg">
                <div className="absolute -inset-4 rounded-[3rem] bg-gradient-to-bl from-emerald-400/30 via-teal-300/20 to-orange-400/25 blur-2xl" />
                <div className="relative overflow-hidden rounded-tr-[5rem] rounded-bl-[5rem] rounded-tl-2xl rounded-br-2xl border-2 border-white shadow-elevated bg-gradient-to-br from-teal-900 via-navy-900 to-emerald-900 aspect-[4/3]">
                  <img
                    src="/images/volunteer-coordination.jpg"
                    alt="Volunteers sorting wool blankets and winter supply kits"
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-950/70 via-transparent to-transparent" />
                  <div className="absolute bottom-5 left-6 right-6 flex items-center justify-between text-white">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
                        Field Dispatch Fleet
                      </p>
                      <p className="text-sm font-semibold">Auto-Reassign & Live Turn-by-Turn</p>
                    </div>
                    <Snowflake className="h-6 w-6 text-cyan-300" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="matching" className="relative overflow-hidden bg-[#061326] py-20 text-white">
        <div className="absolute left-0 top-0 h-80 w-80 rounded-full bg-cyan-500/15 blur-[110px]" />
        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-orange-500/15 blur-[110px]" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <span className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-cyan-300">
                <Cpu className="h-4 w-4" />
                Interactive Matching Simulator
              </span>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Test how Frostline chooses the safest resource.
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {MATCH_SCENARIOS.map((sc, idx) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setScenarioIdx(idx)}
                  className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                    scenarioIdx === idx
                      ? 'bg-gradient-to-r from-cyan-500 to-teal-500 text-navy-950 shadow-md'
                      : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-10 grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-6 rounded-3xl border border-cyan-400/25 bg-white/5 p-7 backdrop-blur-md lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="rounded-full bg-orange-500/20 px-3 py-1 font-mono text-[11px] font-semibold text-orange-300">
                  {activeScenario.badge}
                </span>
                <span className="font-mono text-sm font-bold text-emerald-300">
                  MATCH SCORE: {activeScenario.winner.score} / 100
                </span>
              </div>

              <div>
                <p className="text-xs uppercase tracking-wider text-cyan-200">Recommended Center</p>
                <h3 className="mt-1 text-2xl font-bold text-white">
                  {activeScenario.winner.name} ({activeScenario.winner.dist})
                </h3>
                <p className="mt-1.5 text-sm text-slate-300">{activeScenario.winner.reason}</p>
              </div>

              <div className="space-y-2.5">
                <div className="flex h-4 w-full overflow-hidden rounded-full bg-white/10 p-0.5">
                  {activeScenario.winner.weights.map((w) => (
                    <div
                      key={w.name}
                      style={{ width: `${w.pct}%` }}
                      className={`${w.color} first:rounded-l-full last:rounded-r-full transition-all duration-300`}
                      title={`${w.name}: ${w.pct} pts`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-slate-300">
                  {activeScenario.winner.weights.map((w) => (
                    <span key={w.name} className="inline-flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${w.color}`} />
                      {w.name}: <strong className="font-mono text-white">{w.pct}</strong>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-5 lg:col-span-5 lg:pl-4">
              <div className="border-l-2 border-orange-500 pl-5 space-y-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-orange-400">
                  Skipped Despite Proximity ({activeScenario.rejected.dist})
                </span>
                <p className="text-lg font-semibold text-white">{activeScenario.rejected.name}</p>
                <p className="text-sm text-slate-300">{activeScenario.rejected.issue}</p>
              </div>

              <div className="border-l-2 border-cyan-400 pl-5 space-y-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                  Try It Live With Real Database Records
                </span>
                <p className="text-sm text-slate-300">
                  Sign in with the seeded Citizen or EOC Coordinator account to submit a request and watch this scoring engine evaluate MongoDB inventory live.
                </p>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 pt-1 text-sm font-semibold text-cyan-300 hover:underline"
                >
                  Open Live Demo Console <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="impact" className="bg-gradient-to-br from-cyan-50 via-[#F4F9FD] to-emerald-50/70 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-cyan-200 pb-6">
            <div>
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-700">
                Impact & Benchmarks (Sample Demo Content)
              </span>
              <h2 className="mt-1 text-3xl font-bold tracking-tight text-navy-900">
                Engineered for speed when every minute matters.
              </h2>
            </div>
            <span className="rounded-full border border-cyan-300 bg-white px-3.5 py-1 font-mono text-[11px] font-semibold text-cyan-900">
              SAMPLE DEMONSTRATION METRICS
            </span>
          </div>

          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-cyan-200">
            {[
              { val: '< 4.2s', label: 'Match Evaluation Speed', sub: 'Sample benchmark', grad: 'from-cyan-600 to-blue-700' },
              { val: '0.0%', label: 'Bed Double-Allocation', sub: 'Atomic MongoDB lock', grad: 'from-emerald-600 to-teal-600' },
              { val: '4 Roles', label: 'Role-Scoped Consoles', sub: 'Citizen • Vol • Hub • EOC', grad: 'from-blue-600 to-indigo-700' },
              { val: 'AWS-Ready', label: 'Modular Cloud Core', sub: 'S3 • SNS • EventBridge', grad: 'from-orange-500 to-rose-600' },
            ].map((m) => (
              <div key={m.label} className="lg:pl-8 first:lg:pl-0">
                <p className={`bg-gradient-to-r ${m.grad} bg-clip-text font-mono text-4xl font-bold text-transparent`}>
                  {m.val}
                </p>
                <p className="mt-2 text-sm font-bold text-navy-900">{m.label}</p>
                <p className="text-xs text-slate-600">{m.sub}</p>
              </div>
            ))}
          </div>

          <div className="mt-16 grid gap-10 lg:grid-cols-3">
            {[
              {
                stripe: 'border-orange-500',
                quote:
                  'Seeing why a shelter 1.8 km away was chosen over a full building two blocks away removed all guesswork during a -22°C heating failure.',
                who: 'Sample Resident Persona',
                tag: 'Citizen Demo',
              },
              {
                stripe: 'border-cyan-500',
                quote:
                  'Single-active-assignment locking and one-tap OpenStreetMap directions keep volunteers focused when winter roads are hazardous.',
                who: 'Sample Responder Persona',
                tag: 'Volunteer Demo',
              },
              {
                stripe: 'border-emerald-500',
                quote:
                  '12-hour stock freshness badges and atomic reservations ensure our operations desk never promises an outdated bed count.',
                who: 'Sample EOC Coordinator',
                tag: 'Operations Demo',
              },
            ].map((t) => (
              <blockquote key={t.tag} className={`border-l-4 ${t.stripe} pl-5 space-y-3`}>
                <p className="text-sm italic leading-relaxed text-slate-700">&ldquo;{t.quote}&rdquo;</p>
                <footer className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-navy-900">{t.who}</span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[10px] text-slate-600 border border-slate-200">
                    {t.tag}
                  </span>
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-gradient-to-r from-[#061326] via-[#0B2A4A] to-[#0B3B49] py-20 text-white">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="absolute -left-24 -bottom-24 h-72 w-72 rounded-full bg-orange-500/20 blur-3xl" />

        <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-widest text-cyan-300">
              <MapPin className="h-3.5 w-3.5" /> Ready for Live Walkthrough
            </span>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Step inside the full Frostline coordination experience.
            </h2>
            <p className="text-sm text-slate-300">
              Submit an emergency request as a citizen, verify stock as a shelter provider, dispatch as a coordinator, and resolve in real time.
            </p>
          </div>
          <div className="flex flex-wrap gap-3.5">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:brightness-110"
            >
              Launch Demo Console <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/explore"
              className="inline-flex items-center gap-2 rounded-full border border-cyan-300/35 bg-white/10 px-6 py-3.5 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-white/15"
            >
              Open Network Map
            </Link>
          </div>
        </div>
      </section>

      <footer className="bg-[#040B16] py-12 text-slate-300">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 text-white">
                <Snowflake className="h-3.5 w-3.5" />
              </div>
              <span className="text-sm font-bold text-white">Frostline</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              Every Request. Every Resource. Every Life Matters. Intelligent winter emergency coordination for communities, shelters, and operations centres.
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold uppercase tracking-wider text-white">Platform</p>
            <div className="flex flex-col gap-1.5 text-slate-400">
              <a href="/#how-it-works" className="hover:text-cyan-300">Workflow Pipeline</a>
              <a href="/#matching" className="hover:text-cyan-300">Matching Simulator</a>
              <a href="/#network" className="hover:text-cyan-300">Resource Network</a>
              <Link to="/explore" className="hover:text-cyan-300">Live Network Map</Link>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold uppercase tracking-wider text-white">Consoles</p>
            <div className="flex flex-col gap-1.5 text-slate-400">
              <Link to="/register?role=citizen" className="hover:text-cyan-300">Citizen Emergency Help</Link>
              <Link to="/register?role=volunteer" className="hover:text-cyan-300">Volunteer Responder</Link>
              <Link to="/register?role=provider" className="hover:text-cyan-300">Warming Centre Provider</Link>
              <Link to="/login" className="hover:text-cyan-300">EOC Coordinator Sign In</Link>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold uppercase tracking-wider text-white">Safety Notice</p>
            <p className="leading-relaxed text-slate-400">
              Demonstration dataset uses simulated Minneapolis–Saint Paul coordinates. In real life-threatening winter emergencies, call local 911 services immediately.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
