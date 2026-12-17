import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Snowflake,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Truck,
  Building2,
  ShieldCheck,
} from 'lucide-react';

const SLIDES = [
  {
    id: 'matching',
    tag: 'WEIGHTED MATCHING ENGINE',
    title: 'Capacity-first routing in severe cold.',
    description:
      'Frostline evaluates open beds, verified stock freshness, travel distance, and responder reachability—never routing families to a full shelter just because it is closest.',
    metric: '0.0% Double-Booked Beds',
    image: '/images/winter-corridor.jpg',
    accent: 'from-cyan-400 to-blue-500',
    icon: Cpu,
  },
  {
    id: 'shelters',
    tag: 'VERIFIED WARMING NETWORK',
    title: 'Live inventory with 12-hour freshness truth.',
    description:
      'Warming hubs publish live bed, blanket, coat, and heater counts. Stale records are automatically flagged outdated so coordinators always dispatch with verified facts.',
    metric: '4 Verified Hubs (Demo)',
    image: '/images/hero-shelter.jpg',
    accent: 'from-emerald-400 to-teal-500',
    icon: Building2,
  },
  {
    id: 'volunteers',
    tag: 'VOLUNTEER FLEET COORDINATION',
    title: 'Single-dispatch locks & instant failover.',
    description:
      'Volunteers receive prioritized dispatches with direct OpenStreetMap directions. If a volunteer declines, Frostline automatically routes to the next nearest responder.',
    metric: 'Available → Assisted → Resolved',
    image: '/images/volunteer-coordination.jpg',
    accent: 'from-orange-400 to-rose-500',
    icon: Truck,
  },
  {
    id: 'eoc',
    tag: 'EMERGENCY OPERATIONS CENTRE',
    title: 'Sub-second Socket.IO situational awareness.',
    description:
      'Monitor active requests, SLA critical escalations, volunteer coverage, and stock alerts on one live map—while keeping private resident contacts protected.',
    metric: '4 Role-Scoped Consoles',
    image: '/images/winter-corridor.jpg',
    accent: 'from-sky-400 to-indigo-500',
    icon: ShieldCheck,
  },
];

export function AuthSlideShowcase() {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return undefined;
    const timer = setInterval(() => {
      setIdx((prev) => (prev + 1) % SLIDES.length);
    }, 5200);
    return () => clearInterval(timer);
  }, [paused]);

  const slide = SLIDES[idx];
  const Icon = slide.icon;

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative flex min-h-[340px] flex-col justify-between overflow-hidden bg-[#040B16] p-8 text-white sm:p-12 lg:min-h-screen"
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={slide.id}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6 }}
          className="absolute inset-0"
        >
          <img
            src={slide.image}
            alt={slide.title}
            className="h-full w-full object-cover opacity-55 brightness-75"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <div className="absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-cyan-500/25 blur-[100px]" />
          <div className="absolute bottom-10 right-0 h-72 w-72 rounded-full bg-emerald-500/20 blur-[110px]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#040B16] via-[#061326]/75 to-[#040B16]/75" />
        </motion.div>
      </AnimatePresence>

      <div className="relative z-10 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-md">
            <Snowflake className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-white">Frostline</span>
        </Link>
        <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 font-mono text-[10px] font-medium text-cyan-200 backdrop-blur-sm">
          {String(idx + 1).padStart(2, '0')} / {String(SLIDES.length).padStart(2, '0')}
        </span>
      </div>

      <div className="relative z-10 my-10 max-w-lg">
        <AnimatePresence mode="wait">
          <motion.div
            key={slide.id}
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -18 }}
            transition={{ duration: 0.35 }}
            className="space-y-5"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-200 backdrop-blur-md">
              <Icon className="h-3.5 w-3.5 text-cyan-300" />
              <span>{slide.tag}</span>
            </div>

            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl sm:leading-[1.12]">
              {slide.title}
            </h2>

            <p className="text-sm leading-relaxed text-slate-200 sm:text-base">
              {slide.description}
            </p>

            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#040B16]/70 px-4 py-2 text-xs font-mono font-semibold text-white backdrop-blur-md">
              <span className={`h-2 w-2 rounded-full bg-gradient-to-r ${slide.accent}`} />
              <span>{slide.metric}</span>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="relative z-10 flex items-center justify-between gap-4 border-t border-white/15 pt-5">
        <div className="flex flex-1 items-center gap-2">
          {SLIDES.map((s, sIdx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setIdx(sIdx)}
              aria-label={`View slide ${sIdx + 1}: ${s.tag}`}
              className="group flex-1 py-1.5 text-left"
            >
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    sIdx === idx
                      ? `w-full bg-gradient-to-r ${s.accent}`
                      : sIdx < idx
                      ? 'w-full bg-white/60'
                      : 'w-0'
                  }`}
                />
              </div>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIdx((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
            aria-label="Previous slide"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setIdx((prev) => (prev + 1) % SLIDES.length)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
            aria-label="Next slide"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
