import React from 'react';
import {
  ShieldCheck,
  Scale,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  Lock,
  UserCheck,
  Gavel,
} from 'lucide-react';
import type {
  FcraDisputeRecord,
  HaloAppState,
  LegalAgreementRecord,
  LegalComplianceProfile,
  XpBreakdown,
} from '../types/halo';
import { formatUsd } from '../engine/haloEngine';
import {
  US_STATE_USURY_RULES,
  computeFcraDeadlineIso,
  computeTilaDisclosure,
  createSignedLegalAgreement,
  validateKycSubmission,
} from '../engine/complianceEngine';

interface LegalComplianceViewProps {
  state: HaloAppState;
  breakdown: XpBreakdown;
  onUpdateCompliance: (patch: Partial<LegalComplianceProfile>) => void;
  onAddLegalAgreement: (agreement: LegalAgreementRecord) => void;
  onAddFcraDispute: (dispute: FcraDisputeRecord) => void;
  onResolveFcraDispute: (caseId: string) => void;
}

type LegalSubTab = 'kyc' | 'tila' | 'rights' | 'vault';

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const LegalComplianceView: React.FC<LegalComplianceViewProps> = ({
  state,
  breakdown,
  onUpdateCompliance,
  onAddLegalAgreement,
  onAddFcraDispute,
  onResolveFcraDispute,
}) => {
  const [subTab, setSubTab] = React.useState<LegalSubTab>('kyc');
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // KYC & E-SIGN Form State
  const [legalName, setLegalName] = React.useState(state.compliance.legalFullName);
  const [dob, setDob] = React.useState(state.compliance.dateOfBirthIso);
  const [resState, setResState] = React.useState(state.compliance.residenceState);
  const [ssnLast4, setSsnLast4] = React.useState(
    state.compliance.maskedSsn.slice(-4) || '4821',
  );
  const [isMilitary, setIsMilitary] = React.useState(state.compliance.isActiveDutyMilitary);
  const [esignChecked, setEsignChecked] = React.useState(Boolean(state.compliance.esignConsentedAtIso));
  const [termsChecked, setTermsChecked] = React.useState(Boolean(state.compliance.termsAcceptedAtIso));
  const [privacyChecked, setPrivacyChecked] = React.useState(
    Boolean(state.compliance.privacyAcknowledgedAtIso),
  );
  const [sanctionsChecked, setSanctionsChecked] = React.useState(
    state.compliance.kycStatus === 'VERIFIED',
  );

  // TILA Simulator State
  const [simPrincipalUsd, setSimPrincipalUsd] = React.useState('1500');
  const [simAprPct, setSimAprPct] = React.useState('9.5');
  const [simTermDays, setSimTermDays] = React.useState('90');
  const [simState, setSimState] = React.useState(state.compliance.residenceState || 'VA');
  const [simFriendMode, setSimFriendMode] = React.useState(false);
  const [serverQuoteVerified, setServerQuoteVerified] = React.useState<string | null>(null);

  // FCRA Dispute Form
  const [fcraCategory, setFcraCategory] =
    React.useState<FcraDisputeRecord['category']>('SOCIAL_SCORE');
  const [fcraDescription, setFcraDescription] = React.useState('');

  // Vault expanded doc
  const [expandedDocId, setExpandedDocId] = React.useState<string | null>(
    state.legalAgreements[0]?.agreementId ?? null,
  );

  const liveTila = computeTilaDisclosure({
    principalCents: Math.round((Number.parseFloat(simPrincipalUsd) || 0) * 100),
    aprBps: Math.round((Number.parseFloat(simAprPct) || 0) * 100),
    termDays: Math.round(Number.parseInt(simTermDays, 10) || 90),
    stateCode: simState,
    isFriendLoan: simFriendMode,
    isActiveDutyMilitary: state.compliance.isActiveDutyMilitary,
  });

  const handleSaveKyc = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);

    const validation = validateKycSubmission({
      legalFullName: legalName,
      dateOfBirthIso: dob,
      stateCode: resState,
      ssnLast4,
      esignAccepted: esignChecked,
      termsAccepted: termsChecked,
      privacyAccepted: privacyChecked,
      nonSanctionedAttested: sanctionsChecked,
    });

    if (!validation.valid) {
      setErrorMsg(validation.errors[0]);
      return;
    }

    const nowIso = new Date().toISOString();
    const stateRule = US_STATE_USURY_RULES[resState] ?? US_STATE_USURY_RULES.VA;

    onUpdateCompliance({
      kycStatus: 'VERIFIED',
      legalFullName: legalName.trim(),
      dateOfBirthIso: dob,
      residenceState: resState,
      maskedSsn: `***-**-${ssnLast4.trim()}`,
      isActiveDutyMilitary: isMilitary,
      esignConsentedAtIso: nowIso,
      termsAcceptedAtIso: nowIso,
      privacyAcknowledgedAtIso: nowIso,
    });

    const agreement = createSignedLegalAgreement({
      category: 'ESIGN_CONSENT',
      title: `CIP/KYC Attestation, E-SIGN Consent & ${stateRule.name} Residency Election`,
      signerName: legalName.trim(),
      signerHandle: state.handle,
      jurisdictionState: resState,
      summary: `Verified 18+ identity (${validation.ageYears}y), ${stateRule.name} usury ceiling (${stateRule.consumerP2pMaxAprPct.toFixed(2)}% APR), and electronic records consent.`,
      clauses: [
        `CIP/KYC Verification (31 CFR § 1020.220): Legal name "${legalName.trim()}", masked TIN ***-**-${ssnLast4.trim()}, residency ${stateRule.name} (${stateRule.code}).`,
        `Governing P2P Interest Ceiling: ${stateRule.consumerP2pMaxAprPct.toFixed(2)}% APR (${stateRule.statuteRef})${isMilitary ? ' + Military Lending Act 36% MAPR cap active' : ''}.`,
        'E-SIGN Act (15 U.S.C. § 7001): User consents to electronic delivery and post-quantum digital execution of disclosures, promissory notes, and receipts.',
        'BSA/AML & OFAC Sanctions Attestation: Signer affirms they are not a sanctioned person and will not transact with prohibited jurisdictions.',
      ],
    });

    onAddLegalAgreement(agreement);
    setExpandedDocId(agreement.agreementId);
    setSimState(resState);
    setNotice(
      `Compliance profile verified for ${stateRule.name} (max ${stateRule.consumerP2pMaxAprPct.toFixed(2)}% P2P APR). Signed E-SIGN record ${agreement.agreementId} stored in your Legal Vault.`,
    );
  };

  const handleVerifyTilaServer = async () => {
    setErrorMsg(null);
    setServerQuoteVerified(null);
    try {
      const resp = await fetch('/api/compliance/tila-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          principalCents: liveTila.amountFinancedCents,
          aprBps: Math.round(liveTila.requestedAprPct * 100),
          termDays: liveTila.termDays,
          stateCode: liveTila.stateCode,
          isFriendLoan: simFriendMode,
          isActiveDutyMilitary: state.compliance.isActiveDutyMilitary,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'Server compliance verification failed.');
        return;
      }
      if (!data.compliant) {
        setErrorMsg(data.violations?.[0] || 'Loan terms exceed state usury rules.');
        return;
      }
      setServerQuoteVerified(
        `Server-verified TILA compliant in ${data.stateName} (${data.statuteRef}): Finance Charge ${formatUsd(data.financeChargeCents)}, Total of Payments ${formatUsd(data.totalOfPaymentsCents)}.`,
      );
    } catch {
      setErrorMsg('Unable to reach server compliance verifier.');
    }
  };

  const handleGenerateSamplePromissoryNote = () => {
    if (!liveTila.compliant) {
      setErrorMsg(liveTila.violations[0] || 'Fix TILA compliance violations before signing.');
      return;
    }
    const doc = createSignedLegalAgreement({
      category: 'TILA_PROMISSORY_NOTE',
      title: `Electronic P2P Promissory Note (${formatUsd(liveTila.amountFinancedCents)} · ${liveTila.stateCode})`,
      signerName: state.compliance.legalFullName,
      signerHandle: state.handle,
      jurisdictionState: liveTila.stateCode,
      summary: `${formatUsd(liveTila.amountFinancedCents)} at ${liveTila.requestedAprPct.toFixed(2)}% APR for ${liveTila.termDays} days · Total of Payments ${formatUsd(liveTila.totalOfPaymentsCents)}.`,
      clauses: [
        `FEDERAL TRUTH-IN-LENDING BOX: Annual Percentage Rate (APR): ${liveTila.requestedAprPct.toFixed(2)}% | Finance Charge: ${formatUsd(liveTila.financeChargeCents)} | Amount Financed: ${formatUsd(liveTila.amountFinancedCents)} | Total of Payments: ${formatUsd(liveTila.totalOfPaymentsCents)}.`,
        `Governing Usury Law: Verified at or below ${liveTila.stateName} ceiling of ${liveTila.maxAllowedAprPct.toFixed(2)}% (${liveTila.statuteRef}).`,
        `Prepayment Right: Borrower may prepay in full or in part at any time with $0.00 prepayment penalty.`,
        `Maturity Date: ${new Date(liveTila.dueDateIso).toLocaleDateString('en-US', { dateStyle: 'medium' })}.`,
      ],
    });
    onAddLegalAgreement(doc);
    setSubTab('vault');
    setExpandedDocId(doc.agreementId);
    setNotice(`Generated & ML-DSA-87 signed Promissory Note ${doc.agreementId}.`);
  };

  const handleSubmitFcraDispute = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (fcraDescription.trim().length < 12) {
      setErrorMsg('Provide at least 12 characters describing the item you want reinvestigated.');
      return;
    }
    const now = new Date();
    const caseId = `FCRA-${Math.floor(100000 + Math.random() * 899999)}`;
    const dispute: FcraDisputeRecord = {
      caseId,
      category: fcraCategory,
      description: fcraDescription.trim(),
      status: 'INVESTIGATING',
      filedAtIso: now.toISOString(),
      statutoryDeadlineIso: computeFcraDeadlineIso(now),
    };
    onAddFcraDispute(dispute);

    const receipt = createSignedLegalAgreement({
      category: 'FCRA_DISPUTE',
      title: `FCRA 30-Day Reinvestigation Filing (${caseId})`,
      signerName: state.compliance.legalFullName,
      signerHandle: state.handle,
      jurisdictionState: state.compliance.residenceState,
      summary: `${fcraCategory} dispute filed under 15 U.S.C. § 1681i · Response due within 30 days.`,
      clauses: [
        `Case ID: ${caseId} | Category: ${fcraCategory}`,
        `Consumer Statement: "${fcraDescription.trim()}"`,
        `Statutory Reinvestigation Deadline (15 U.S.C. § 1681i): ${new Date(dispute.statutoryDeadlineIso).toLocaleDateString('en-US', { dateStyle: 'long' })}.`,
      ],
    });
    onAddLegalAgreement(receipt);
    setFcraDescription('');
    setNotice(`FCRA reinvestigation case ${caseId} opened with statutory 30-day deadline.`);
  };

  const handleExportCompliancePackage = () => {
    const exportPayload = {
      exportedAtIso: new Date().toISOString(),
      regulatoryFramework: 'CCPA / GLBA / FCRA Data Portability Export',
      handle: state.handle,
      xpScore: breakdown.finalXp,
      tierName: breakdown.tierName,
      complianceProfile: state.compliance,
      signedAgreementsCount: state.legalAgreements.length,
      signedAgreements: state.legalAgreements.map(({ bodyText: _omit, ...meta }) => meta),
      fcraDisputes: state.fcraDisputes,
      fxTransfersCount: state.fxHistory.length,
      p2pLoansCount: state.p2pLoans.length,
      advancesCount: state.advances.length,
    };
    downloadTextFile(
      `halo-reserve-compliance-export-${state.handle.replace('@', '')}.json`,
      JSON.stringify(exportPayload, null, 2),
      'application/json;charset=utf-8',
    );
    setNotice('Downloaded your complete GLBA/CCPA data portability and compliance audit JSON.');
  };

  const activeStateRule =
    US_STATE_USURY_RULES[state.compliance.residenceState] ?? US_STATE_USURY_RULES.VA;

  return (
    <div className="space-y-6">
      {/* Mandatory FDIC Part 328 & Non-Bank Fintech Transparency Banner */}
      <section className="rounded-[24px] bg-[#0E1117] border border-[#E5C07B]/35 p-5 sm:p-6 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Scale className="w-5 h-5 text-[#E5C07B] shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              Regulatory Status & Legal Safeguards (FDIC Part 328 Compliant)
            </h2>
          </div>
          <span
            data-testid="compliance-kyc-badge"
            className={`px-3 py-1 rounded-full text-xs font-mono font-bold self-start md:self-auto ${
              state.compliance.kycStatus === 'VERIFIED'
                ? 'bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/30'
                : 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30'
            }`}
          >
            {state.compliance.kycStatus === 'VERIFIED'
              ? `KYC & E-SIGN VERIFIED · ${activeStateRule.code} (${activeStateRule.consumerP2pMaxAprPct}% Cap)`
              : 'KYC VERIFICATION PENDING'}
          </span>
        </div>
        <p className="text-xs text-[#C7D0DF] leading-relaxed">
          <strong className="text-white">Important Legal Disclosure:</strong> Halo Reserve is a
          financial technology software platform, <strong>not a chartered FDIC-insured bank</strong>.
          Deposit custody (FBO accounts), RTP/FedNow/ACH money movement, and licensed lending
          origination in production are provided by chartered, FDIC-insured sponsor bank and
          licensed money-transmitter partners. P2P credit and yield allocations carry risk of
          principal loss and are <strong>not FDIC insured</strong>. This web application currently
          runs in interactive compliance sandbox mode—no real funds are moved.
        </p>
      </section>

      {/* Segmented Sub-Navigation */}
      <div
        role="tablist"
        aria-label="Legal and Compliance Sections"
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl sm:rounded-full bg-[#0E1117] border border-[#222938]"
      >
        {[
          { id: 'kyc' as const, label: 'KYC & E-SIGN Consent', icon: UserCheck },
          { id: 'tila' as const, label: 'TILA & Usury Checker', icon: Scale },
          { id: 'rights' as const, label: 'FCRA / ECOA / Privacy', icon: Gavel },
          {
            id: 'vault' as const,
            label: `Signed Legal Vault (${state.legalAgreements.length})`,
            icon: FileText,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
                subTab === tab.id
                  ? 'bg-[#0052FF] text-white'
                  : 'text-[#8B95A7] hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-[#22C55E]/10 border border-[#22C55E]/30 text-xs text-[#22C55E] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#F43F5E] flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB 1: KYC / CIP & E-SIGN */}
      {subTab === 'kyc' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveKyc}
            className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5"
          >
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Customer Identification Program (CIP / KYC) & Residency
              </h3>
              <p className="text-xs text-[#8B95A7] mt-1">
                Required under 31 CFR § 1020.220 (USA PATRIOT Act) & E-SIGN Act (15 U.S.C. § 7001).
                Your residence state automatically enforces legal P2P usury caps across the app.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="kyc-legal-name" className="block text-xs text-[#8B95A7]">
                  Full Legal Name
                </label>
                <input
                  id="kyc-legal-name"
                  type="text"
                  required
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-sm text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="kyc-dob" className="block text-xs text-[#8B95A7]">
                  Date of Birth (18+ Required)
                </label>
                <input
                  id="kyc-dob"
                  type="date"
                  required
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-sm text-white font-mono focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="kyc-state" className="block text-xs text-[#8B95A7]">
                  State of Residence (Controls Usury Cap)
                </label>
                <select
                  id="kyc-state"
                  value={resState}
                  onChange={(e) => setResState(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#05070B] border border-[#222938] text-sm text-white focus:outline-none focus:border-[#0052FF]"
                >
                  {Object.values(US_STATE_USURY_RULES).map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.name} ({st.code}) — Max {st.consumerP2pMaxAprPct.toFixed(1)}% P2P APR
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="kyc-ssn4" className="block text-xs text-[#8B95A7]">
                  Last 4 Digits of TIN/SSN (Stored Masked)
                </label>
                <input
                  id="kyc-ssn4"
                  type="text"
                  maxLength={4}
                  inputMode="numeric"
                  value={ssnLast4}
                  onChange={(e) => setSsnLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#1B202C]">
              <label className="flex items-start gap-2.5 text-xs text-[#C7D0DF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isMilitary}
                  onChange={(e) => setIsMilitary(e.target.checked)}
                  className="mt-0.5 rounded accent-[#0052FF]"
                />
                <span>
                  Active-Duty Service Member / Dependent (Enforces federal Military Lending Act 36%
                  MAPR ceiling & SCRA protections)
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-[#C7D0DF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={esignChecked}
                  onChange={(e) => setEsignChecked(e.target.checked)}
                  className="mt-0.5 rounded accent-[#0052FF]"
                />
                <span>
                  <strong className="text-white">E-SIGN Act Consent (15 U.S.C. § 7001):</strong> I
                  agree to receive and electronically sign disclosures, promissory notes, and
                  receipts with ML-DSA-87 + Ed25519 signatures.
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-[#C7D0DF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={termsChecked}
                  onChange={(e) => setTermsChecked(e.target.checked)}
                  className="mt-0.5 rounded accent-[#0052FF]"
                />
                <span>
                  <strong className="text-white">Platform Terms & Non-Bank Disclosure:</strong> I
                  acknowledge Halo Reserve is a software platform, not an FDIC-insured bank, and P2P
                  credit carries principal risk.
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-[#C7D0DF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacyChecked}
                  onChange={(e) => setPrivacyChecked(e.target.checked)}
                  className="mt-0.5 rounded accent-[#0052FF]"
                />
                <span>
                  <strong className="text-white">GLBA / CCPA Privacy & FCRA Rights:</strong> I
                  acknowledge my zero-knowledge balance privacy rights and 30-day FCRA dispute
                  rights.
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-[#C7D0DF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sanctionsChecked}
                  onChange={(e) => setSanctionsChecked(e.target.checked)}
                  className="mt-0.5 rounded accent-[#0052FF]"
                />
                <span>
                  <strong className="text-white">BSA / AML & OFAC Attestation:</strong> I certify I
                  am not on the OFAC SDN list and will not conduct prohibited cross-border
                  transfers.
                </span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] px-5 py-3 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              Sign & Activate Compliance Profile
            </button>
          </form>

          <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-white">
              Active Regulatory Guardrails
            </h3>
            <div className="space-y-3 text-xs">
              {[
                {
                  title: 'TILA / Regulation Z (12 CFR Part 1026)',
                  desc: `Auto-computes APR, Finance Charge & Total of Payments; enforces ${activeStateRule.name} cap of ${activeStateRule.consumerP2pMaxAprPct.toFixed(2)}% (${activeStateRule.statuteRef}).`,
                },
                {
                  title: 'CFPB Regulation E Remittance Rule',
                  desc: 'Issues pre-payment FX disclosures and enforces a 30-minute statutory cancellation window on global sends.',
                },
                {
                  title: 'CFPB Non-Recourse EWA Safe Harbor',
                  desc: '$0 mandatory fee, 0% APR, voluntary revocable direct deposit, no debt collection or negative credit reporting.',
                },
                {
                  title: 'BSA / AML / OFAC & FinCEN Travel Rule',
                  desc: 'Screens counterparties against OFAC SDN markers; attaches Travel Rule data at ≥ $3,000 and CTR logs at ≥ $10,000.',
                },
                {
                  title: 'FCRA (15 U.S.C. § 1681) & ECOA (Reg B)',
                  desc: 'Excludes all protected attributes from the 1–10,000 XP algorithm and guarantees 30-day reinvestigation rights.',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="p-3.5 rounded-2xl bg-[#05070B] border border-[#222938] space-y-1"
                >
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                    {item.title}
                  </div>
                  <p className="text-[#8B95A7] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: TILA & USURY CHECKER */}
      {subTab === 'tila' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Federal TILA & State Usury Calculator
              </h3>
              <p className="text-xs text-[#8B95A7] mt-1">
                Test any P2P loan against state statutory interest ceilings before signing a
                Promissory Note.
              </p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="tila-state" className="block text-xs text-[#8B95A7]">
                  Jurisdiction State
                </label>
                <select
                  id="tila-state"
                  value={simState}
                  onChange={(e) => setSimState(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#05070B] border border-[#222938] text-sm text-white"
                >
                  {Object.values(US_STATE_USURY_RULES).map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.name} ({st.code}) — {st.consumerP2pMaxAprPct.toFixed(1)}% Cap
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label htmlFor="tila-principal" className="block text-xs text-[#8B95A7]">
                    Principal ($)
                  </label>
                  <input
                    id="tila-principal"
                    type="number"
                    min="100"
                    max="25000"
                    value={simPrincipalUsd}
                    onChange={(e) => setSimPrincipalUsd(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="tila-apr" className="block text-xs text-[#8B95A7]">
                    APR (%)
                  </label>
                  <input
                    id="tila-apr"
                    type="number"
                    min="0"
                    max="36"
                    step="0.25"
                    value={simAprPct}
                    onChange={(e) => setSimAprPct(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="tila-term" className="block text-xs text-[#8B95A7]">
                    Term (Days)
                  </label>
                  <input
                    id="tila-term"
                    type="number"
                    min="15"
                    max="365"
                    value={simTermDays}
                    onChange={(e) => setSimTermDays(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#8B95A7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={simFriendMode}
                  onChange={(e) => setSimFriendMode(e.target.checked)}
                  className="rounded accent-[#0052FF]"
                />
                Friend-to-Friend Mode (5.00% Cap + IRC § 7872 Check)
              </label>
            </div>

            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleVerifyTilaServer}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-[#161B26] hover:bg-[#222938] text-white text-xs font-semibold transition-colors"
              >
                Verify Terms via Server Compliance API
              </button>
              <button
                type="button"
                disabled={!liveTila.compliant}
                onClick={handleGenerateSamplePromissoryNote}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] disabled:opacity-40 text-white text-xs font-bold transition-colors"
              >
                Sign & Save Compliant Promissory Note
              </button>
            </div>
          </section>

          {/* Federal Truth-in-Lending Schumer Box */}
          <section className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-white uppercase tracking-wide">
                  Federal Truth-in-Lending Disclosure (Reg Z)
                </h3>
                <p className="text-xs text-[#8B95A7]">
                  {liveTila.stateName} Statutory Cap: {liveTila.maxAllowedAprPct.toFixed(2)}% APR (
                  {liveTila.statuteRef})
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-mono font-bold ${
                  liveTila.compliant
                    ? 'bg-[#22C55E]/15 text-[#22C55E]'
                    : 'bg-[#F43F5E]/15 text-[#F43F5E]'
                }`}
              >
                {liveTila.compliant ? 'COMPLIANT' : 'BLOCKED'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 border border-[#2A3245] rounded-2xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-[#2A3245] bg-[#05070B]">
              <div className="p-4 space-y-1">
                <div className="text-[10px] font-bold uppercase text-[#8B95A7]">
                  Annual Percentage Rate
                </div>
                <div className="font-display text-xl font-bold text-white tabular-nums-strict">
                  {liveTila.requestedAprPct.toFixed(2)}%
                </div>
                <div className="text-[10px] text-[#8B95A7]">Cost of credit yearly</div>
              </div>
              <div className="p-4 space-y-1">
                <div className="text-[10px] font-bold uppercase text-[#8B95A7]">Finance Charge</div>
                <div className="font-display text-xl font-bold text-[#E5C07B] tabular-nums-strict">
                  {formatUsd(liveTila.financeChargeCents)}
                </div>
                <div className="text-[10px] text-[#8B95A7]">Dollar cost of credit</div>
              </div>
              <div className="p-4 space-y-1">
                <div className="text-[10px] font-bold uppercase text-[#8B95A7]">
                  Amount Financed
                </div>
                <div className="font-display text-xl font-bold text-white tabular-nums-strict">
                  {formatUsd(liveTila.amountFinancedCents)}
                </div>
                <div className="text-[10px] text-[#8B95A7]">Credit provided to you</div>
              </div>
              <div className="p-4 space-y-1">
                <div className="text-[10px] font-bold uppercase text-[#8B95A7]">
                  Total of Payments
                </div>
                <div className="font-display text-xl font-bold text-[#22C55E] tabular-nums-strict">
                  {formatUsd(liveTila.totalOfPaymentsCents)}
                </div>
                <div className="text-[10px] text-[#8B95A7]">After {liveTila.termDays}d maturity</div>
              </div>
            </div>

            {!liveTila.compliant && (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-[#F43F5E]/10 border border-[#F43F5E]/30 space-y-1 text-xs text-[#F43F5E]"
              >
                {liveTila.violations.map((v) => (
                  <div key={v} className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{v}</span>
                  </div>
                ))}
              </div>
            )}

            {liveTila.irsAfrNotice && (
              <div className="p-3.5 rounded-2xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs text-[#F59E0B]">
                {liveTila.irsAfrNotice}
              </div>
            )}

            {serverQuoteVerified && (
              <div
                role="status"
                className="p-3.5 rounded-2xl bg-[#22C55E]/10 border border-[#22C55E]/30 text-xs text-[#22C55E]"
              >
                {serverQuoteVerified}
              </div>
            )}

            <div className="text-xs text-[#8B95A7] leading-relaxed">
              Prepayment: If you pay off early, you will not have to pay a penalty. Daily periodic
              rate: {liveTila.dailyPeriodicRatePct.toFixed(4)}%.
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: FCRA / ECOA / PRIVACY RIGHTS */}
      {subTab === 'rights' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-6 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                ECOA Fair Lending & GLBA / CCPA Privacy Controls
              </h3>
              <p className="text-xs text-[#8B95A7] mt-1">
                The 1–10,000 XP engine strictly prohibits protected-class inputs under the Equal
                Credit Opportunity Act (15 U.S.C. § 1691).
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#05070B] border border-[#222938] space-y-2 text-xs">
              <div className="font-semibold text-white">Strictly Excluded ECOA Attributes (0% Weight)</div>
              <p className="text-[#8B95A7]">
                Race · Color · Religion · National Origin · Sex / Gender · Marital Status · Age ·
                Receipt of Public Assistance · Zip-Code Proxy Redlining
              </p>
            </div>

            <div className="space-y-2.5">
              <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#05070B] border border-[#222938] text-xs cursor-pointer">
                <span className="text-white font-medium">
                  GLBA / CCPA Opt-Out: Do Not Share Nonpublic Financial Data with Affiliates
                </span>
                <input
                  type="checkbox"
                  checked={state.compliance.dataSharingOptOut}
                  onChange={(e) => onUpdateCompliance({ dataSharingOptOut: e.target.checked })}
                  className="accent-[#0052FF]"
                />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#05070B] border border-[#222938] text-xs cursor-pointer">
                <span className="text-white font-medium">
                  Opt Out of Third-Party Marketing Offers
                </span>
                <input
                  type="checkbox"
                  checked={state.compliance.marketingOptOut}
                  onChange={(e) => onUpdateCompliance({ marketingOptOut: e.target.checked })}
                  className="accent-[#0052FF]"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={handleExportCompliancePackage}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-white hover:bg-white/90 text-[#05070B] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              Export Complete GLBA / CCPA Data Package (.JSON)
            </button>
          </section>

          <section className="lg:col-span-6 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                FCRA 30-Day Reinvestigation Dispute Center
              </h3>
              <p className="text-xs text-[#8B95A7] mt-1">
                Under 15 U.S.C. § 1681i, you have the right to dispute any inaccurate credential,
                payment record, or Social Score entry and receive written reinvestigation within 30
                days.
              </p>
            </div>

            <form onSubmit={handleSubmitFcraDispute} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="fcra-cat" className="block text-xs text-[#8B95A7]">
                  Disputed Record Category
                </label>
                <select
                  id="fcra-cat"
                  value={fcraCategory}
                  onChange={(e) =>
                    setFcraCategory(e.target.value as FcraDisputeRecord['category'])
                  }
                  className="w-full h-11 px-3 rounded-xl bg-[#05070B] border border-[#222938] text-sm text-white"
                >
                  <option value="SOCIAL_SCORE">Social Score / Authenticity Audit</option>
                  <option value="PAYMENT_HISTORY">On-Time Payment Telemetry</option>
                  <option value="CREDENTIAL">Verified Degree or Certification</option>
                  <option value="PEER_EVENT">Peer Vouch / -1 XP Strike</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="fcra-desc" className="block text-xs text-[#8B95A7]">
                  Describe the Inaccuracy to Reinvestigate
                </label>
                <textarea
                  id="fcra-desc"
                  rows={3}
                  value={fcraDescription}
                  onChange={(e) => setFcraDescription(e.target.value)}
                  placeholder="Explain which entry is inaccurate and the correction requested..."
                  className="w-full p-3 rounded-xl bg-[#05070B] border border-[#222938] text-sm text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-white text-xs font-bold transition-colors"
              >
                File Formal FCRA 30-Day Dispute
              </button>
            </form>

            {state.fcraDisputes.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-[#1B202C]">
                <div className="text-xs font-semibold text-white">Active & Resolved FCRA Cases</div>
                {state.fcraDisputes.map((d) => (
                  <div
                    key={d.caseId}
                    className="p-3.5 rounded-2xl bg-[#05070B] border border-[#222938] space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-white">{d.caseId}</span>
                      <span
                        className={`font-mono font-semibold ${
                          d.status === 'RESOLVED' ? 'text-[#22C55E]' : 'text-[#38BDF8]'
                        }`}
                      >
                        {d.status}
                      </span>
                    </div>
                    <p className="text-[#8B95A7]">{d.description}</p>
                    <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[#8B95A7]">
                      <span>
                        30-Day Deadline:{' '}
                        {new Date(d.statutoryDeadlineIso).toLocaleDateString('en-US')}
                      </span>
                      {d.status === 'INVESTIGATING' && (
                        <button
                          type="button"
                          onClick={() => {
                            onResolveFcraDispute(d.caseId);
                            setNotice(`FCRA case ${d.caseId} marked resolved.`);
                          }}
                          className="text-[#22C55E] hover:underline font-semibold"
                        >
                          Mark Resolved
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: IMMUTABLE SIGNED LEGAL AGREEMENTS VAULT */}
      {subTab === 'vault' && (
        <section className="rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Immutable E-SIGN Legal Agreements Vault
              </h3>
              <p className="text-xs text-[#8B95A7] mt-1">
                Every consent, promissory note, EWA agreement, and Reg E remittance receipt is
                hashed and signed with ML-DSA-87 + Ed25519 for evidentiary retention.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#E5C07B]">
              <Lock className="w-3.5 h-3.5" />
              Append-Only Audit Trail
            </span>
          </div>

          <div className="space-y-3">
            {state.legalAgreements.map((doc) => {
              const isOpen = expandedDocId === doc.agreementId;
              return (
                <div
                  key={doc.agreementId}
                  className="rounded-2xl bg-[#05070B] border border-[#222938] p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#38BDF8]">
                          {doc.agreementId}
                        </span>
                        <span className="text-sm font-semibold text-white">{doc.title}</span>
                      </div>
                      <div className="text-xs text-[#8B95A7]">{doc.summary}</div>
                      <div className="text-[11px] font-mono text-[#8B95A7] truncate">
                        Hash: {doc.documentHash} · Sig: {doc.pqcSignaturePreview}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedDocId(isOpen ? null : doc.agreementId)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#161B26] hover:bg-[#222938] text-xs font-semibold text-white"
                      >
                        {isOpen ? 'Hide Text' : 'Inspect'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(`${doc.agreementId}.txt`, doc.bodyText)
                        }
                        className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-xs font-bold text-white inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    </div>
                  </div>
                  {isOpen && (
                    <pre className="p-4 rounded-xl bg-[#0B0E14] border border-[#1B202C] text-[11px] font-mono text-[#C7D0DF] whitespace-pre-wrap overflow-x-auto leading-relaxed">
                      {doc.bodyText}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
