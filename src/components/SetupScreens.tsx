import { useState } from 'react';
import { Building2, Copy, Check, RefreshCw, LogOut, ShieldAlert, Settings2 } from 'lucide-react';
import { missingFirebaseEnvKeys } from '../lib/firebase';

export function FirebaseSetupScreen() {
  return (
    <div className="min-h-dvh bg-[#F7F8F6] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-xl rounded-2xl border border-[#E3E7E3] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3 mb-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1B4332] text-white">
            <Settings2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#17211C]">Firebase Configuration Required</h1>
            <p className="text-xs text-[#6C7871]">Chennakeshava Nilaya – Rent Receipt Manager</p>
          </div>
        </div>

        <p className="text-sm text-[#4D5952] leading-relaxed">
          To protect financial records, this application requires a live Firebase project and does not
          load placeholder or mock payment data. Connect your Firebase Spark-plan project to get started.
        </p>

        <div className="mt-5 rounded-xl border border-[#F3D8B1] bg-[#FEF6E8] p-4">
          <p className="text-xs font-semibold text-[#94560A] mb-2">Missing environment variables:</p>
          <ul className="space-y-1 font-mono text-xs text-[#7A4608]">
            {missingFirebaseEnvKeys.map((key) => (
              <li key={key}>• {key}</li>
            ))}
          </ul>
        </div>

        <ol className="mt-5 space-y-2.5 text-xs text-[#4D5952] leading-relaxed list-decimal list-inside">
          <li>
            Copy <code className="rounded bg-[#F0F2EF] px-1.5 py-0.5 font-mono text-[#17211C]">.env.example</code> to{' '}
            <code className="rounded bg-[#F0F2EF] px-1.5 py-0.5 font-mono text-[#17211C]">.env.local</code>.
          </li>
          <li>Paste your Firebase Web App SDK values from Firebase Console → Project Settings.</li>
          <li>
            Deploy <code className="rounded bg-[#F0F2EF] px-1.5 py-0.5 font-mono text-[#17211C]">firestore.rules</code> and{' '}
            <code className="rounded bg-[#F0F2EF] px-1.5 py-0.5 font-mono text-[#17211C]">firestore.indexes.json</code>.
          </li>
          <li>
            Create an owner account in Firebase Auth (Email/Password) and add{' '}
            <code className="rounded bg-[#F0F2EF] px-1.5 py-0.5 font-mono text-[#17211C]">owners/{'{uid}'}</code> with{' '}
            <code className="rounded bg-[#F0F2EF] px-1.5 py-0.5 font-mono text-[#17211C]">active: true</code>.
          </li>
          <li>Restart the dev server or redeploy on Vercel with those environment variables configured.</li>
        </ol>
      </div>
    </div>
  );
}

export function UnauthorizedOwnerScreen({
  uid,
  email,
  onRecheck,
  onSignOut,
}: {
  uid: string;
  email: string;
  onRecheck: () => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="min-h-dvh bg-[#F7F8F6] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-[#E3E7E3] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDF1EA] text-[#9C3E11] border border-[#F1C4AE]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#17211C]">Account Not Authorised</h1>
            <p className="text-xs text-[#6C7871]">Signed in as {email}</p>
          </div>
        </div>

        <p className="text-sm text-[#4D5952] leading-relaxed">
          Your Firebase account is authenticated, but it is not yet listed as an active owner for{' '}
          <strong className="text-[#17211C]">Chennakeshava Nilaya</strong>.
        </p>

        <div className="mt-4 rounded-xl border border-[#E3E7E3] bg-[#F7F8F6] p-3.5">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6C7871]">Your Firebase UID</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-md border border-[#CBD2CC] bg-white px-2 py-1 text-[11px] font-medium text-[#17211C] hover:bg-[#F0F2EF]"
            >
              {copied ? <Check className="h-3 w-3 text-[#2D6A4F]" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy UID'}
            </button>
          </div>
          <code className="block break-all font-mono text-xs text-[#1B4332]">{uid}</code>
        </div>

        <div className="mt-4 rounded-xl border border-[#E3E7E3] bg-white p-3.5 text-xs text-[#4D5952] leading-relaxed">
          <p className="font-semibold text-[#17211C] mb-1">To authorise this owner account:</p>
          <p>
            In Firebase Console → Firestore Database, create document{' '}
            <code className="rounded bg-[#F0F2EF] px-1 py-0.5 font-mono">owners/{uid}</code> with fields:
          </p>
          <pre className="mt-2 rounded-lg bg-[#F7F8F6] p-2.5 font-mono text-[11px] text-[#17211C] overflow-x-auto">
{`{
  "email": "${email}",
  "name": "Owner",
  "role": "owner",
  "active": true
}`}
          </pre>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => void onRecheck()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#235741]"
          >
            <RefreshCw className="h-4 w-4" />
            Check Again
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#CBD2CC] bg-white px-4 py-2.5 text-sm font-semibold text-[#4D5952] hover:bg-[#F0F2EF]"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-1.5 text-xs text-[#6C7871]">
        <Building2 className="h-3.5 w-3.5" />
        Chennakeshava Nilaya – Strict Access Control
      </div>
    </div>
  );
}
