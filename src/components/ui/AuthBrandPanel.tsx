import Link from 'next/link';

import { EcgMonitor } from './EcgMonitor';
import { BRAND_CORAL, PulsoHeart } from './PulsoLogo';

export function AuthBrandPanel() {
  return (
    <aside
      className="relative isolate flex flex-col items-center overflow-hidden px-6 pb-8 pt-14 text-center text-white lg:w-[46%] lg:justify-center lg:px-12 lg:py-12"
      style={{
        background: `linear-gradient(160deg, ${BRAND_CORAL} 0%, #e83a50 100%)`,
      }}
    >
      <Link
        href="/bem-vindo"
        className="absolute left-4 top-4 rounded-full bg-white/20 px-3.5 py-1.5 text-[0.8125rem] font-bold text-white transition-colors duration-[var(--duration-fast)] hover:bg-white/30 focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
      >
        ← Página inicial
      </Link>

      <PulsoHeart size={84} heartColor="#ffffff" traceColor={BRAND_CORAL} pulsing />
      <p className="mt-3 font-display text-4xl font-extrabold tracking-[-0.02em]">Pulso</p>
      <p className="mt-1.5 text-[0.95rem] text-white/90">Questões certas, na hora certa.</p>
      <EcgMonitor color="#ffffff" className="mt-6 h-10 w-full max-w-md opacity-90" />
    </aside>
  );
}
