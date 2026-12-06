import React, { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Camera, Check, Loader2 } from 'lucide-react';
import { getDefaultRoutineForRole } from '../../data/seedData';
import { useAppStore } from '../../store/useAppStore';
import type { UserGender, UserProfile, UserRole, UserRoutine } from '../../types/domain';
import { CadenceLogo } from '../common/CadenceLogo';
import { ROLE_OPTIONS, RoutineEditorFields } from './RoutineEditorFields';

const AVATAR_COLORS = ['#4f46e5', '#dc2626', '#0284c7', '#059669', '#d97706', '#9333ea'];

export const OnboardingFlow: React.FC = () => {
  const { snapshot, authUser, saveUserProfile, setActiveNav, pushToast } = useAppStore();
  const initialProfile = snapshot.preferences.profile;

  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(
    initialProfile.name || (authUser?.email ? authUser.email.split('@')[0] : '')
  );
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialProfile.avatarUrl);
  const [avatarColor, setAvatarColor] = useState(initialProfile.avatarColor || '#4f46e5');
  const [gender, setGender] = useState<UserGender | null>(initialProfile.gender);
  const [role, setRole] = useState<UserRole>(initialProfile.role ?? 'college_student');
  const [routine, setRoutine] = useState<UserRoutine>(
    initialProfile.role
      ? initialProfile.routine
      : getDefaultRoutineForRole(initialProfile.role ?? 'college_student')
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initials = (name.trim() || authUser?.email || 'C')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSelectRole = (nextRole: UserRole) => {
    setRole(nextRole);
    setRoutine(getDefaultRoutineForRole(nextRole));
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 1_500_000) {
      setErrorMsg('Please choose an image smaller than 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleNextStep = () => {
    setErrorMsg(null);
    if (!name.trim()) {
      setErrorMsg('Please enter your name to personalize Cadence.');
      return;
    }
    if (!gender) {
      setErrorMsg('Please select your gender.');
      return;
    }
    setStep(2);
  };

  const handleComplete = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const nextProfile: UserProfile = {
        name: name.trim(),
        avatarUrl,
        avatarColor,
        gender,
        role,
        routine,
        onboardingCompleted: true,
      };
      await saveUserProfile(nextProfile);
      pushToast(`Welcome, ${nextProfile.name}!`);
      setActiveNav({ kind: 'inbox' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save onboarding profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-pattern-mesh flex min-h-screen w-full flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-8 text-[var(--text-primary)]">
      <div className="w-full max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <CadenceLogo size="md" iconVariant={snapshot.preferences.appIcon} />
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)]">
            Step {step} of 2
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
            style={{ width: step === 1 ? '50%' : '100%' }}
          />
        </div>

        <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-float)] space-y-5">
          {step === 1 ? (
            <>
              <div>
                <h1 className="text-[22px] font-bold tracking-tight text-[var(--text-primary)]">
                  Personalize your profile
                </h1>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Tell us a little about yourself so Cadence AI adapts to your day.
                </p>
              </div>

              {/* Avatar Picker */}
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center">
                <div className="relative">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="Profile avatar"
                      className="h-20 w-20 rounded-full object-cover border-2 border-[var(--accent)]"
                    />
                  ) : (
                    <div
                      style={{ backgroundColor: avatarColor }}
                      className="flex h-20 w-20 items-center justify-center rounded-full text-2xl font-bold text-white shadow-md"
                    >
                      {initials}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Upload profile photo"
                    className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm hover:bg-[var(--bg-elevated)]"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleAvatarUpload}
                  />
                </div>

                <div className="space-y-2 text-center sm:text-left">
                  <div className="text-[13px] font-medium text-[var(--text-secondary)]">
                    Avatar accent color
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                    {AVATAR_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setAvatarColor(c);
                          setAvatarUrl(null);
                        }}
                        aria-label={`Select avatar color ${c}`}
                        style={{ backgroundColor: c }}
                        className={`h-7 w-7 rounded-full transition ${
                          !avatarUrl && avatarColor === c
                            ? 'ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Name */}
              <label className="block space-y-1.5">
                <span className="text-[13px] font-semibold text-[var(--text-secondary)]">Full Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </label>

              {/* Gender */}
              <div className="space-y-1.5">
                <span className="block text-[13px] font-semibold text-[var(--text-secondary)]">Gender</span>
                <div className="grid grid-cols-2 gap-2.5">
                  {([
                    { id: 'male', label: 'Male' },
                    { id: 'female', label: 'Female' },
                  ] as const).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGender(g.id)}
                      className={`rounded-xl border py-2.5 text-[15px] font-semibold transition ${
                        gender === g.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Role Selection */}
              <div className="space-y-2">
                <span className="block text-[13px] font-semibold text-[var(--text-secondary)]">
                  Which best describes you?
                </span>
                <div className="space-y-2">
                  {ROLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectRole(opt.id)}
                      className={`w-full rounded-2xl border p-3.5 text-left transition ${
                        role === opt.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="text-[16px] font-semibold text-[var(--text-primary)]">
                        {opt.label}
                      </div>
                      <div className="mt-0.5 text-[13px] text-[var(--text-muted)]">
                        {opt.description}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {errorMsg && (
                <div role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                onClick={handleNextStep}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-3 text-[15px] font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                Continue to Daily Routine
                <ArrowRight className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <div>
                <h1 className="text-[22px] font-bold tracking-tight text-[var(--text-primary)]">
                  Set your daily routine
                </h1>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Cadence AI uses these hours to schedule focus sessions and send smart nudges during your free windows.
                </p>
              </div>

              <RoutineEditorFields role={role} routine={routine} onChange={setRoutine} />

              {errorMsg && (
                <div role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-between pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setStep(1)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-4 py-2.5 text-[14px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleComplete()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-3 text-[15px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-55"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  {saving ? 'Saving profile...' : 'Finish & Open Inbox'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
