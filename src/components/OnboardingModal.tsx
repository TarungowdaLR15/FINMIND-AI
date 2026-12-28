import { useState } from 'react';
import type { AppMode, ExperienceLevel, UserProfile } from '../shared/types.ts';

const SECTORS = [
  'Banking',
  'IT & AI',
  'Automobile',
  'Pharmaceuticals',
  'Energy',
  'FMCG',
  'Infrastructure',
  'Metals',
  'Telecom',
  'Real Estate',
];

export function OnboardingModal({
  user,
  onComplete,
}: {
  user: UserProfile;
  onComplete: (patch: Partial<UserProfile>) => Promise<void>;
}) {
  const [appMode, setAppMode] = useState<AppMode>(user.appMode || 'learn');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    user.experienceLevel || 'beginner'
  );
  const [preferredCurrency, setPreferredCurrency] = useState(user.preferredCurrency || 'INR');
  const [primaryMarket, setPrimaryMarket] = useState(user.primaryMarket || 'IN');
  const [followedSectors, setFollowedSectors] = useState<string[]>(
    user.followedSectors?.length ? user.followedSectors : ['Banking', 'IT & AI']
  );
  const [saving, setSaving] = useState(false);

  const toggleSector = (sector: string) => {
    setFollowedSectors((prev) =>
      prev.includes(sector) ? prev.filter((s) => s !== sector) : [...prev, sector]
    );
  };

  const handleSubmit = async () => {
    setSaving(true);
    try {
      await onComplete({
        appMode,
        experienceLevel,
        preferredCurrency,
        primaryMarket,
        followedSectors,
        onboardingCompleted: true,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070E]/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Personalize FINMIND AI"
    >
      <div className="w-full max-w-xl rounded-2xl border border-[#26364C] bg-[#101A2A] p-6 sm:p-8">
        <p className="text-xs font-medium text-[#35BFFF]">Workspace setup</p>
        <h2 className="mt-2 font-display text-2xl font-semibold text-[#EDF4FF]">
          Configure your FINMIND AI experience
        </h2>
        <p className="mt-1.5 text-sm text-[#91A2B9]">
          Saved securely to your profile. You can change any preference later in Settings.
        </p>

        <div className="mt-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-[#CBD7E6]">Default workspace mode</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAppMode('learn')}
                className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  appMode === 'learn'
                    ? 'border-[#35BFFF] bg-[#35BFFF]/10'
                    : 'border-[#26364C] bg-[#0B1220] hover:bg-[#162338]'
                }`}
              >
                <p className="text-sm font-semibold text-[#EDF4FF]">Learn Mode</p>
                <p className="mt-1 text-xs text-[#91A2B9]">
                  Plain-language guidance, next lessons, and clear explanations.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setAppMode('pro')}
                className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  appMode === 'pro'
                    ? 'border-[#35BFFF] bg-[#35BFFF]/10'
                    : 'border-[#26364C] bg-[#0B1220] hover:bg-[#162338]'
                }`}
              >
                <p className="text-sm font-semibold text-[#EDF4FF]">Pro Mode</p>
                <p className="mt-1 text-xs text-[#91A2B9]">
                  Dense analytics, concentration math, research memos, and news wire.
                </p>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-[#CBD7E6]">Experience</span>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#CBD7E6]">Primary Market</span>
              <select
                value={primaryMarket}
                onChange={(e) => setPrimaryMarket(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                <option value="IN">India (NSE/BSE)</option>
                <option value="US">United States</option>
                <option value="GLOBAL">Global</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#CBD7E6]">Currency</span>
              <select
                value={preferredCurrency}
                onChange={(e) => setPreferredCurrency(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </label>
          </div>

          <div>
            <p className="text-xs font-medium text-[#CBD7E6]">Sectors to follow</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {SECTORS.map((sector) => {
                const active = followedSectors.includes(sector);
                return (
                  <button
                    key={sector}
                    type="button"
                    onClick={() => toggleSector(sector)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[#35BFFF] bg-[#35BFFF]/15 text-[#EDF4FF]'
                        : 'border-[#26364C] bg-[#0B1220] text-[#91A2B9] hover:text-[#EDF4FF]'
                    }`}
                  >
                    {sector}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-7 flex justify-end">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="rounded-lg bg-[#35BFFF] px-5 py-2.5 text-sm font-semibold text-[#080D18] transition-colors hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving preferences...' : 'Enter Command Center'}
          </button>
        </div>
      </div>
    </div>
  );
}
