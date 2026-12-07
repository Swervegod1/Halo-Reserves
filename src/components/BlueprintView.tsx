import React from 'react';
import { Shield, Layers, TrendingUp, CheckCircle2 } from 'lucide-react';
import { projectFiveYearValuation } from '../engine/haloEngine';

export const BlueprintView: React.FC = () => {
  const [scaleMultiplier, setScaleMultiplier] = React.useState(1.0);
  const [valuationMultiple, setValuationMultiple] = React.useState(14);

  const projections = projectFiveYearValuation(scaleMultiplier, valuationMultiple);
  const y5 = projections[projections.length - 1];
  const maxRev = Math.max(...projections.map((p) => p.grossRevenueMillions), 1);

  return (
    <div className="space-y-8">
      {/* Interactive 5-Year Valuation & Unit Economics Simulator */}
      <section className="rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 sm:p-7 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#1B202C] pb-5">
          <div>
            <div className="text-xs text-[#E5C07B] font-semibold">
              Series Seed Financial Model · $3.5M Raise at $18M Pre-Money
            </div>
            <h2 className="font-display text-2xl font-bold text-white mt-1">
              5-Year Revenue, EBITDA & Implied Valuation Model
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div className="space-y-1 min-w-[160px]">
              <div className="flex justify-between text-xs">
                <label htmlFor="scale-slider" className="text-[#8B95A7]">
                  Adoption Scale
                </label>
                <span className="font-mono font-semibold text-[#3B82F6] tabular-nums-strict">
                  {Math.round(scaleMultiplier * 100)}%
                </span>
              </div>
              <input
                id="scale-slider"
                type="range"
                min={0.5}
                max={1.5}
                step={0.1}
                value={scaleMultiplier}
                onChange={(e) => setScaleMultiplier(Number(e.target.value))}
                className="w-full accent-[#0052FF]"
              />
            </div>

            <div className="space-y-1 min-w-[160px]">
              <div className="flex justify-between text-xs">
                <label htmlFor="multiple-slider" className="text-[#8B95A7]">
                  Revenue Multiple
                </label>
                <span className="font-mono font-semibold text-[#E5C07B] tabular-nums-strict">
                  {valuationMultiple}x
                </span>
              </div>
              <input
                id="multiple-slider"
                type="range"
                min={10}
                max={16}
                step={1}
                value={valuationMultiple}
                onChange={(e) => setValuationMultiple(Number(e.target.value))}
                className="w-full accent-[#E5C07B]"
              />
            </div>
          </div>
        </div>

        {/* Summary KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#1B202C] rounded-2xl bg-[#05070B] border border-[#222938]">
          <div className="p-4 space-y-1">
            <div className="text-xs text-[#8B95A7]">Year 5 Active Users</div>
            <div className="font-display text-2xl font-bold tabular-nums-strict text-white">
              {(y5.activeUsers / 1_000_000).toFixed(1)}M
            </div>
            <div className="text-xs text-[#8B95A7]">Blended CAC $14 → $26</div>
          </div>
          <div className="p-4 space-y-1">
            <div className="text-xs text-[#8B95A7]">Year 5 Gross Revenue</div>
            <div className="font-display text-2xl font-bold tabular-nums-strict text-[#3B82F6]">
              ${(y5.grossRevenueMillions / 1000).toFixed(2)}B
            </div>
            <div className="text-xs text-[#22C55E]">91% Gross Margin</div>
          </div>
          <div className="p-4 space-y-1">
            <div className="text-xs text-[#8B95A7]">Year 5 EBITDA</div>
            <div className="font-display text-2xl font-bold tabular-nums-strict text-[#22C55E]">
              ${(y5.ebitdaMillions / 1000).toFixed(2)}B
            </div>
            <div className="text-xs text-[#8B95A7]">Profitable in Year 2</div>
          </div>
          <div className="p-4 space-y-1">
            <div className="text-xs text-[#8B95A7]">Implied Valuation ({valuationMultiple}x)</div>
            <div className="font-display text-2xl font-bold tabular-nums-strict text-[#E5C07B]">
              ${y5.impliedValuationBillions.toFixed(1)}B
            </div>
            <div className="text-xs text-[#8B95A7]">LTV:CAC 13.2x → 24.6x</div>
          </div>
        </div>

        {/* Clean SVG Revenue vs EBITDA Chart */}
        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 720 210"
            role="img"
            aria-label="5-Year Gross Revenue and EBITDA chart"
            className="w-full min-w-[520px] h-auto"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = 175 - frac * 145;
              return (
                <line
                  key={frac}
                  x1="48"
                  x2="700"
                  y1={y}
                  y2={y}
                  stroke="#1B202C"
                  strokeDasharray="2 4"
                />
              );
            })}

            {projections.map((p, idx) => {
              const slotW = 128;
              const xBase = 72 + idx * slotW;
              const revH = Math.max(4, (p.grossRevenueMillions / maxRev) * 140);
              const ebitdaH =
                p.ebitdaMillions > 0 ? Math.max(4, (p.ebitdaMillions / maxRev) * 140) : 0;
              return (
                <g key={p.year}>
                  <rect
                    x={xBase}
                    y={175 - revH}
                    width="34"
                    height={revH}
                    rx="6"
                    fill="#0052FF"
                  />
                  {ebitdaH > 0 && (
                    <rect
                      x={xBase + 40}
                      y={175 - ebitdaH}
                      width="34"
                      height={ebitdaH}
                      rx="6"
                      fill="#22C55E"
                    />
                  )}
                  <text
                    x={xBase + 37}
                    y="196"
                    textAnchor="middle"
                    fill="#8B95A7"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    Y{p.year} · {p.phase}
                  </text>
                  <text
                    x={xBase + 17}
                    y={169 - revH}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    ${p.grossRevenueMillions >= 1000
                      ? `${(p.grossRevenueMillions / 1000).toFixed(1)}B`
                      : `${p.grossRevenueMillions.toFixed(0)}M`}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Full 5-Year Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#1B202C] text-xs text-[#8B95A7]">
                <th className="py-2.5 pr-4 font-medium">Year & Wedge</th>
                <th className="py-2.5 px-3 font-medium text-right">Users</th>
                <th className="py-2.5 px-3 font-medium text-right">TPV</th>
                <th className="py-2.5 px-3 font-medium text-right">P2P + Escrow</th>
                <th className="py-2.5 px-3 font-medium text-right">B2B XP Queries</th>
                <th className="py-2.5 px-3 font-medium text-right">Gross Rev</th>
                <th className="py-2.5 px-3 font-medium text-right">EBITDA</th>
                <th className="py-2.5 pl-3 font-medium text-right">Valuation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1B202C] font-mono tabular-nums-strict">
              {projections.map((p) => (
                <tr key={p.year} className="hover:bg-[#161B26]/60">
                  <td className="py-3 pr-4 font-sans font-semibold text-white whitespace-nowrap">
                    Year {p.year} · {p.phase}
                  </td>
                  <td className="py-3 px-3 text-right text-white">
                    {(p.activeUsers / 1_000_000).toFixed(2)}M
                  </td>
                  <td className="py-3 px-3 text-right text-[#8B95A7]">${p.tpvBillions}B</td>
                  <td className="py-3 px-3 text-right text-[#8B95A7]">${p.p2pVolumeBillions}B</td>
                  <td className="py-3 px-3 text-right text-[#8B95A7]">{p.b2bQueriesMillions}M</td>
                  <td className="py-3 px-3 text-right text-[#3B82F6]">
                    {p.grossRevenueMillions >= 1000
                      ? `$${(p.grossRevenueMillions / 1000).toFixed(2)}B`
                      : `$${p.grossRevenueMillions.toFixed(1)}M`}
                  </td>
                  <td
                    className={`py-3 px-3 text-right ${
                      p.ebitdaMillions >= 0 ? 'text-[#22C55E]' : 'text-[#F43F5E]'
                    }`}
                  >
                    {p.ebitdaMillions >= 1000
                      ? `$${(p.ebitdaMillions / 1000).toFixed(2)}B`
                      : p.ebitdaMillions >= 0
                        ? `$${p.ebitdaMillions.toFixed(1)}M`
                        : `-$${Math.abs(p.ebitdaMillions).toFixed(1)}M`}
                  </td>
                  <td className="py-3 pl-3 text-right text-[#E5C07B]">
                    ${p.impliedValuationBillions.toFixed(2)}B
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Architecture & Sequenced Regulatory Compliance Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#3B82F6]" />
            <h3 className="font-display text-lg font-bold text-white">
              Crypto-Agile Post-Quantum Settlement Stack
            </h3>
          </div>
          <div className="divide-y divide-[#1B202C] text-sm">
            {[
              {
                layer: '01. Client Biometric & Hybrid PQC Edge',
                detail:
                  'WebAuthn Passkey + ML-KEM-1024 (FIPS 203) & X25519 vault encryption + ML-DSA-87 (FIPS 204) & Ed25519 dual signatures + Threshold MPC social recovery.',
              },
              {
                layer: '02. LaBRADOR Lattice ZK-Ledger',
                detail:
                  'Sub-100KB succinct lattice proofs verify balance solvency, RWA coverage ratios, and OFAC/MiCA Travel Rule compliance without leaking net worth.',
              },
              {
                layer: '03. Deterministic 1–10,000 XP Oracle',
                detail:
                  '5 core pillars (Credentials, Seniority/Cashflow, Payment History, ZK-RWA, Social Authenticity) plus Jaccard-dampened +1 / receipt-gated -1 modifiers.',
              },
              {
                layer: '04. Work-to-Wallet & ERC-3643 RWA Bridge',
                detail:
                  'Argyle gig telemetry + Plaid RTP/FedNow $0-fee instant payouts paired with identity-bound, legally recoverable RWA collateral liens.',
              },
            ].map((item) => (
              <div key={item.layer} className="py-3.5 space-y-1">
                <div className="font-semibold text-white">{item.layer}</div>
                <p className="text-xs text-[#8B95A7] leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#E5C07B]" />
            <h3 className="font-display text-lg font-bold text-white">
              3-Phase GTM Wedge & Compliance Sequencing
            </h3>
          </div>
          <div className="divide-y divide-[#1B202C] text-sm">
            {[
              {
                phase: 'Phase 1 (Months 1–12) · Zero-Fee Gig Wedge',
                detail:
                  'Sponsor Bank FBO + non-recourse earned-income factoring eliminates 50-state MTL launch delays. Acquire 400K gig drivers via $0 instant RTP cashouts and viral +1 XP links.',
              },
              {
                phase: 'Phase 2 (Months 12–24) · P2P Credit, Escrow & RWA',
                detail:
                  'NMLS 50-state MTLs + bank-partner loan origination + SEC Reg D ERC-3643 collateral vaults. Launch 0–5% friend loans, XP-tiered yield pools, and scam-proof Universal Escrow.',
              },
              {
                phase: 'Phase 3 (Months 24–48) · Global Quantum Merchant Rails',
                detail:
                  'EU MiCA CASP / UK FCA EMI + ZK-Selective Disclosure Travel Rule. Roll out 0.9% Tap-to-Pay/QR merchant settlement and FCRA-compliant B2B XP-as-a-Service API ($0.50–$2.50/query).',
              },
            ].map((item) => (
              <div key={item.phase} className="py-3.5 space-y-1">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                  <span>{item.phase}</span>
                </div>
                <p className="text-xs text-[#8B95A7] leading-relaxed pl-6">{item.detail}</p>
              </div>
            ))}
          </div>
          <div className="pt-2 flex items-center justify-between text-xs text-[#8B95A7] border-t border-[#1B202C]">
            <span className="inline-flex items-center gap-1.5 text-[#E5C07B]">
              <TrendingUp className="w-3.5 h-3.5" />
              Chase W. Stemple · Founder & CEO
            </span>
            <span>Virginia Beach, VA</span>
          </div>
        </section>
      </div>
    </div>
  );
};
