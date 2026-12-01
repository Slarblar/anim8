'use client';

import { useState } from 'react';
import type { DriveFilingSettings, DriveTier } from '@/lib/client-registry';
import {
  adminAlertError,
  adminBody,
  adminBtnPrimary,
  adminBtnSecondary,
  adminInput,
  adminLabel,
  adminSelect,
  adminSelectChevronStyle,
} from './admin-ui';

type LinkKey = Exclude<keyof DriveFilingSettings, 'driveTier'>;

const LINK_FIELDS: Record<DriveTier, Array<{ key: LinkKey; label: string; hint?: string }>> = {
  small: [
    { key: 'designFilesLink', label: 'Design Files folder', hint: 'ANIM-8_DESIGN/CLIENTS/<Client>/Design Files' },
    { key: 'clientAssetsLink', label: 'Client_Assets folder', hint: 'Reference uploads are filed here.' },
    { key: 'driveLink', label: 'ANIM-8_DESIGN drive (optional)', hint: 'Leave blank to use DESIGN_DRIVE_ID.' },
  ],
  retainer: [
    {
      key: 'driveLink',
      label: 'Client Shared Drive',
      hint: 'Upload files on the portal land in this drive. A drive link is enough on its own.',
    },
    {
      key: 'assetLibraryLink',
      label: '00_ASSET_LIBRARY folder (optional)',
      hint: 'Single assets: characters, props, environments… Leave blank if this client has none.',
    },
    {
      key: 'projectsActiveLink',
      label: '01_PROJECTS_ACTIVE folder (optional)',
      hint: 'Full animation projects. Needed only when filing approved briefs.',
    },
  ],
};

type Props = {
  slug: string;
  value: DriveFilingSettings | undefined;
  onSaved: () => void;
  onCancel: () => void;
};

/** Where this client's approved briefs are filed on the studio drives. Studio-only. */
export function DriveFilingEditor({ slug, value, onSaved, onCancel }: Props) {
  const [tier, setTier] = useState<DriveTier | ''>(value?.driveTier ?? '');
  const [links, setLinks] = useState<Partial<Record<LinkKey, string>>>(() => ({ ...value }));
  const [saving, setSaving] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  async function save() {
    setSaving(true);
    setProblems([]);
    try {
      const driveFiling = tier
        ? { driveTier: tier, ...Object.fromEntries(LINK_FIELDS[tier].map(({ key }) => [key, links[key] ?? ''])) }
        : null;
      const res = await fetch(`/api/admin/clients/${slug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'setDriveFiling', driveFiling }),
      });
      const data = (await res.json()) as { error?: string; problems?: string[] };
      if (!res.ok) {
        setProblems(data.problems?.length ? data.problems : [data.error ?? 'Could not save.']);
        return;
      }
      onSaved();
    } catch {
      setProblems(['Could not save. Please try again.']);
    } finally {
      setSaving(false);
    }
  }

  return (
    <fieldset disabled={saving} className="min-w-0 space-y-3">
      <legend className={adminLabel}>Drive folders for approved briefs</legend>
      <p className={`${adminBody} text-xs`}>
        Upload files on the portal go into a retainer shared drive. Approved briefs still need a library
        or projects folder before a dated project folder can be created. Paste a drive or folder URL or ID.
      </p>
      <div className="max-w-xs">
        <label className={adminLabel} htmlFor={`drive-tier-${slug}`}>
          Tier
        </label>
        <select
          id={`drive-tier-${slug}`}
          className={adminSelect}
          style={adminSelectChevronStyle}
          value={tier}
          onChange={(e) => {
            setTier(e.target.value as DriveTier | '');
            setProblems([]);
          }}
        >
          <option value="">Not set up (no folders)</option>
          <option value="small">Small (ANIM-8_DESIGN/CLIENTS)</option>
          <option value="retainer">Retainer (own Shared Drive)</option>
        </select>
      </div>
      {tier
        ? LINK_FIELDS[tier].map(({ key, label, hint }) => (
            <div key={key}>
              <label className={adminLabel} htmlFor={`drive-${key}-${slug}`}>
                {label}
              </label>
              <input
                id={`drive-${key}-${slug}`}
                className={`${adminInput} max-w-xl`}
                value={links[key] ?? ''}
                onChange={(e) => setLinks((current) => ({ ...current, [key]: e.target.value }))}
                placeholder="https://drive.google.com/drive/folders/…"
              />
              {hint ? <p className={`${adminBody} mt-1 text-xs`}>{hint}</p> : null}
            </div>
          ))
        : null}
      {problems.length ? (
        <ul className={`${adminAlertError} list-inside list-disc space-y-1`}>
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={adminBtnPrimary} onClick={save}>
          {saving ? 'Saving…' : 'Save Drive setup'}
        </button>
        <button type="button" className={adminBtnSecondary} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </fieldset>
  );
}
