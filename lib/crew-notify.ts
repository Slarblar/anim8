import 'server-only';
import type { WeeklyDigest } from './weekly-digest';
import { ptoDaysForRequest, requestIsMakeupLate, type PtoRequest } from './pto-requests';
import { getCrewMember } from './crew-directory';
import { emailButton, escapeHtml, noteBlock, renderEmailHtml, statLine, warningBanner } from './email-template';
import { adminEmails } from './auth-roles';
import { formatBothTimeZones } from './timezone-format';

const RESEND_API = 'https://api.resend.com/emails';

function adminRecipients(): string[] {
  return adminEmails();
}

/** Canonical host for crew email CTAs — more globally recognizable than .xyz. */
const EMAIL_APP_BASE_URL = 'https://anim-8studios.com';

/** Base URL for links inside emails — see APP_BASE_URL in .env.local.example. */
function baseUrl(): string {
  const configured = process.env.APP_BASE_URL?.replace(/\/+$/, '');
  if (!configured) {
    return process.env.VERCEL || process.env.NODE_ENV === 'production'
      ? EMAIL_APP_BASE_URL
      : 'http://localhost:3000';
  }
  // Legacy deployments may still have APP_BASE_URL pointed at anim-8.xyz —
  // rewrite those email links to .com without breaking custom/local values.
  try {
    const host = new URL(configured).hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'anim-8.xyz') return EMAIL_APP_BASE_URL;
  } catch {
    /* keep configured */
  }
  return configured;
}

/**
 * Thin wrapper around the Resend API that actually surfaces failures.
 * Resend returns 403 (not a network error) if `from` is still the
 * onboarding@resend.dev sandbox address and `to` isn't the Resend
 * account's own email — a very easy way for "emails are configured" to
 * silently mean "emails always fail" without this logging. Check Vercel
 * function logs for "[crew-notify]" if reports of missing emails come up
 * again — see CLIENT_PORTAL_FROM_EMAIL in .env.local.example.
 */
async function sendResendEmail(payload: {
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;

  const res = await fetch(RESEND_API, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errorBody = await res.text().catch(() => '<no body>');
    console.error(
      `[crew-notify] Resend send failed (${res.status}) from="${payload.from}" to=${JSON.stringify(payload.to)}: ${errorBody}`
    );
  }

  return res.ok;
}

function formatRange(startDate: string, endDate: string): string {
  return startDate === endDate ? startDate : `${startDate} – ${endDate}`;
}

const UNPAID_LEAVE_NOTE =
  'Unpaid time off — deducted from salary. This does not use paid leave.';

function leaveLabel(type: 'PTO' | 'WFH' | 'MAKEUP', unpaid?: boolean): string {
  if (type === 'PTO' && unpaid) return 'Unpaid leave';
  if (type === 'PTO') return 'PTO';
  if (type === 'WFH') return 'WFH';
  return 'Make-up';
}

/**
 * Optional — set RESEND_API_KEY + ADMIN_EMAILS. Fires the moment an
 * employee submits a new PTO/WFH request, with:
 *  - Approve/Reject links that open a confirmation page (the decision is
 *    a POST, so mail scanners prefetching the link cannot approve it).
 *    The page asks which admin is confirming so the decision is attributed.
 *  - a review link for anyone who wants to read the request before choosing.
 *  - the employee's current PTO balance and an overdraft warning if this
 *    request (PTO only — WFH doesn't draw from the balance) would take
 *    them negative.
 */
export async function notifyAdminsNewPtoRequest(
  request: PtoRequest,
  options?: { isEdit?: boolean }
): Promise<boolean> {
  const recipients = adminRecipients();
  if (recipients.length === 0) return false;

  const from = process.env.CLIENT_PORTAL_FROM_EMAIL ?? 'Anim-8 Crew <onboarding@resend.dev>';
  const typeLabel = leaveLabel(request.type, request.unpaid === true);
  const unpaid = request.unpaid === true;
  const range = formatRange(request.startDate, request.endDate);
  const halfSuffix = request.dayPortion === 'half' ? ' (half day)' : '';
  const makeupSuffix =
    request.type === 'MAKEUP' && request.lostDate ? ` (PTO day ${request.lostDate})` : '';
  const isEdit = options?.isEdit === true;
  const isLate = requestIsMakeupLate(request);

  let balanceDays: number | null = null;
  let requestedDays: number | null = null;
  if (request.type === 'PTO') {
    requestedDays = ptoDaysForRequest(request);
    if (!unpaid) {
      try {
        const member = await getCrewMember(request.employeeEmail);
        balanceDays = member?.ptoBalanceDays ?? null;
      } catch {
        // Balance is a nice-to-have here — never block the notification on it.
      }
    }
  }
  const overdraft = balanceDays !== null && requestedDays !== null && requestedDays > balanceDays;

  // Land on the confirmation page — do not decide on GET. Mail scanners
  // prefetch links, and a GET mutation was approving the request before a
  // person ever confirmed it (the follow-up page then always said "already decided").
  const quickApproveUrl = `${baseUrl()}/pto-decide/${request.id}?token=${request.decisionToken}&intent=approved`;
  const quickRejectUrl = `${baseUrl()}/pto-decide/${request.id}?token=${request.decisionToken}&intent=rejected`;
  const reviewPageUrl = `${baseUrl()}/pto-decide/${request.id}?token=${request.decisionToken}`;
  const dashboardUrl = `${baseUrl()}/admin/pto-requests`;

  const subject = isEdit
    ? `Updated ${typeLabel} request — ${request.employeeName}`
    : `New ${typeLabel} request — ${request.employeeName}`;

  const stamp = request.updatedAt ?? request.createdAt;
  const submittedBoth = formatBothTimeZones(stamp);
  const stampLabel = isEdit ? 'Updated' : 'Submitted';

  const textLines = [
    isEdit
      ? `${request.employeeName} updated their ${typeLabel} request for ${range}${halfSuffix}${makeupSuffix}. It needs approval again.`
      : `${request.employeeName} requested ${typeLabel} for ${range}${halfSuffix}${makeupSuffix}.`,
    `${stampLabel}: ${submittedBoth}`,
    isLate ? '\n⚠ Late: submitted with less than 14 days notice before the make-up day.' : null,
    request.note ? `\nNote: ${request.note}` : null,
    unpaid
      ? `\n${UNPAID_LEAVE_NOTE}${requestedDays !== null ? ` Requesting ${requestedDays} day(s).` : ''}`
      : null,
    balanceDays !== null ? `\nCurrent balance: ${balanceDays} days · Requesting: ${requestedDays} days` : null,
    overdraft ? `\n⚠ This would take their balance negative.` : null,
    '',
    `Approve: ${quickApproveUrl}`,
    `Reject: ${quickRejectUrl}`,
    `Review (add a note first): ${reviewPageUrl}`,
    `All requests: ${dashboardUrl}`,
  ].filter((line) => line !== null);

  const bodyHtml = [
    isEdit
      ? `<p style="margin:0 0 4px 0;"><strong style="color:#ffffff;">${escapeHtml(request.employeeName)}</strong> updated their <strong style="color:#ffffff;">${escapeHtml(typeLabel)}</strong> request for <strong style="color:#ffffff;">${escapeHtml(range)}${escapeHtml(halfSuffix)}${escapeHtml(makeupSuffix)}</strong>. It needs approval again.</p>`
      : `<p style="margin:0 0 4px 0;"><strong style="color:#ffffff;">${escapeHtml(request.employeeName)}</strong> requested <strong style="color:#ffffff;">${escapeHtml(typeLabel)}</strong> for <strong style="color:#ffffff;">${escapeHtml(range)}${escapeHtml(halfSuffix)}${escapeHtml(makeupSuffix)}</strong>.</p>`,
    `<p style="margin:0 0 12px 0;font-size:12px;color:#8b95a8;">${stampLabel} ${escapeHtml(submittedBoth)}</p>`,
    isLate
      ? warningBanner(
          'Late request — submitted with less than 14 days notice before the make-up day. Still eligible for approval.'
        )
      : '',
    balanceDays !== null
      ? `<div style="margin:16px 0;">${statLine('Current balance', `${balanceDays} day${balanceDays === 1 ? '' : 's'}`)}${statLine('Requesting', `${requestedDays} day${requestedDays === 1 ? '' : 's'}`)}</div>`
      : '<div style="margin:16px 0 0 0;"></div>',
    overdraft
      ? warningBanner(
          `This would take ${request.employeeName.split(' ')[0]}'s balance negative (${((balanceDays ?? 0) - (requestedDays ?? 0)).toFixed(1)} days). Approve only if that's expected.`
        )
      : '',
    unpaid
      ? `<p style="margin:0 0 12px 0;font-size:13px;color:#f2c14e;">${escapeHtml(UNPAID_LEAVE_NOTE)}</p>`
      : '',
    request.note ? noteBlock(request.note) : '',
    `<div style="margin:8px 0 18px 0;">${emailButton(quickApproveUrl, 'Approve', 'approve')}${emailButton(quickRejectUrl, 'Reject', 'reject')}</div>`,
    `<p style="margin:0;font-size:12px;color:#8b95a8;"><a href="${reviewPageUrl}" style="color:#38c2d6;text-decoration:none;">Review and add a note first</a> · <a href="${dashboardUrl}" style="color:#38c2d6;text-decoration:none;">See all requests</a></p>`,
  ].join('\n');

  return sendResendEmail({
    from,
    to: recipients,
    subject,
    text: textLines.join('\n'),
    html: renderEmailHtml({ heading: subject, preheader: textLines[0], bodyHtml }),
  });
}

/** Optional — set RESEND_API_KEY in Vercel for PTO/WFH decision emails. */
export async function notifyEmployeePtoDecision(input: {
  to: string;
  employeeName: string;
  type: 'PTO' | 'WFH' | 'MAKEUP';
  startDate: string;
  endDate: string;
  decision: 'approved' | 'rejected';
  decisionNote?: string;
  decidedAt?: string;
  decidedBy?: string;
  unpaid?: boolean;
}): Promise<boolean> {
  const from = process.env.CLIENT_PORTAL_FROM_EMAIL ?? 'Anim-8 Crew <onboarding@resend.dev>';
  const label = leaveLabel(input.type, input.unpaid);
  const subject = `Your ${label} request was ${input.decision}`;
  const range = formatRange(input.startDate, input.endDate);
  const decidedBoth = input.decidedAt ? formatBothTimeZones(input.decidedAt) : null;

  const text = [
    `Hi ${input.employeeName},`,
    '',
    `Your ${label} request for ${range} was ${input.decision}.`,
    input.unpaid ? UNPAID_LEAVE_NOTE : null,
    input.decidedBy ? `${input.decision === 'approved' ? 'Approved' : 'Rejected'} by ${input.decidedBy}.` : null,
    decidedBoth ? `Decided: ${decidedBoth}` : null,
    input.decisionNote ? `\nNote: ${input.decisionNote}` : null,
  ]
    .filter((line) => line !== null)
    .join('\n');

  const badgeColor = input.decision === 'approved' ? '#7cc142' : '#dd0b83';
  const bodyHtml = [
    `<p style="margin:0 0 12px 0;">Hi ${escapeHtml(input.employeeName.split(' ')[0])},</p>`,
    `<p style="margin:0 0 4px 0;">Your <strong style="color:#ffffff;">${escapeHtml(label)}</strong> request for <strong style="color:#ffffff;">${escapeHtml(range)}</strong> was <strong style="color:${badgeColor};text-transform:uppercase;">${escapeHtml(input.decision)}</strong>${input.decidedBy ? ` by <strong style="color:#ffffff;">${escapeHtml(input.decidedBy)}</strong>` : ''}.</p>`,
    input.unpaid
      ? `<p style="margin:0 0 12px 0;font-size:13px;color:#f2c14e;">${escapeHtml(UNPAID_LEAVE_NOTE)}</p>`
      : '',
    decidedBoth
      ? `<p style="margin:0 0 16px 0;font-size:12px;color:#8b95a8;">Decided ${escapeHtml(decidedBoth)}</p>`
      : '<div style="margin:0 0 16px 0;"></div>',
    input.decisionNote ? noteBlock(input.decisionNote) : '',
  ].join('\n');

  return sendResendEmail({
    from,
    to: [input.to],
    subject,
    text,
    html: renderEmailHtml({ heading: subject, preheader: text.split('\n')[2] ?? subject, bodyHtml }),
  });
}

/** Tells the admin list who decided a request, so the team isn't left guessing. */
export async function notifyAdminsPtoDecision(input: {
  employeeName: string;
  employeeEmail: string;
  type: 'PTO' | 'WFH' | 'MAKEUP';
  startDate: string;
  endDate: string;
  decision: 'approved' | 'rejected';
  decisionNote?: string;
  decidedAt?: string;
  decidedBy: string;
  unpaid?: boolean;
}): Promise<boolean> {
  const recipients = adminRecipients();
  if (recipients.length === 0) return false;

  const from = process.env.CLIENT_PORTAL_FROM_EMAIL ?? 'Anim-8 Crew <onboarding@resend.dev>';
  const range = formatRange(input.startDate, input.endDate);
  const verb = input.decision === 'approved' ? 'approved' : 'rejected';
  const label = leaveLabel(input.type, input.unpaid);
  const subject = `${input.employeeName}'s ${label} request was ${verb} by ${input.decidedBy}`;
  const decidedBoth = input.decidedAt ? formatBothTimeZones(input.decidedAt) : null;
  const dashboardUrl = `${baseUrl()}/admin/pto-requests`;

  const text = [
    `${input.decidedBy} ${verb} ${input.employeeName}'s ${label} request for ${range}.`,
    input.unpaid ? UNPAID_LEAVE_NOTE : null,
    decidedBoth ? `Decided: ${decidedBoth}` : null,
    input.decisionNote ? `\nNote: ${input.decisionNote}` : null,
    '',
    `All requests: ${dashboardUrl}`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  const badgeColor = input.decision === 'approved' ? '#7cc142' : '#dd0b83';
  const bodyHtml = [
    `<p style="margin:0 0 4px 0;"><strong style="color:#ffffff;">${escapeHtml(input.decidedBy)}</strong> <strong style="color:${badgeColor};text-transform:uppercase;">${verb}</strong> ${escapeHtml(input.employeeName)}'s <strong style="color:#ffffff;">${escapeHtml(label)}</strong> request for <strong style="color:#ffffff;">${escapeHtml(range)}</strong>.</p>`,
    input.unpaid
      ? `<p style="margin:0 0 12px 0;font-size:13px;color:#f2c14e;">${escapeHtml(UNPAID_LEAVE_NOTE)}</p>`
      : '',
    decidedBoth
      ? `<p style="margin:0 0 16px 0;font-size:12px;color:#8b95a8;">Decided ${escapeHtml(decidedBoth)}</p>`
      : '<div style="margin:0 0 16px 0;"></div>',
    input.decisionNote ? noteBlock(input.decisionNote) : '',
    `<div style="margin:8px 0 0 0;">${emailButton(dashboardUrl, 'See all requests', 'neutral')}</div>`,
  ].join('\n');

  return sendResendEmail({
    from,
    to: recipients,
    subject,
    text,
    html: renderEmailHtml({ heading: subject, preheader: text.split('\n')[0] ?? subject, bodyHtml }),
  });
}

function formatDigestDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** Optional — set RESEND_API_KEY + ADMIN_EMAILS for the Monday-morning digest. */
export async function sendWeeklyAdminDigest(digest: WeeklyDigest): Promise<boolean> {
  const recipients = adminRecipients();
  if (recipients.length === 0) return false;

  const from = process.env.CLIENT_PORTAL_FROM_EMAIL ?? 'Anim-8 Crew <onboarding@resend.dev>';
  const dashboardUrl = `${baseUrl()}/admin/pto-requests`;

  const lines: string[] = ['This week\u2019s schedule:', ''];
  const hasAnyEntries = digest.scheduleByDate.some((day) => day.entries.length > 0);
  if (!hasAnyEntries) {
    lines.push('Nobody scheduled out or WFH this week.');
  } else {
    for (const { date, entries } of digest.scheduleByDate) {
      if (entries.length === 0) continue;
      lines.push(`${formatDigestDate(date)}:`);
      for (const entry of entries) {
        lines.push(`  - ${entry.name} (${entry.type === 'PTO' ? 'Out' : 'WFH'})`);
      }
    }
  }

  lines.push('', 'Pending requests awaiting your approval:');
  if (digest.pending.length === 0) {
    lines.push('None \u{1F389}');
  } else {
    for (const request of digest.pending) {
      const range = formatRange(request.startDate, request.endDate);
      lines.push(`  - ${request.employeeName}: ${request.type} ${range}`);
    }
  }

  const attendanceMonth = digest.meetingAttendance[0]?.monthKey;
  lines.push(
    '',
    attendanceMonth
      ? `Meeting attendance this month (${attendanceMonth}):`
      : 'Meeting attendance this month:'
  );
  if (digest.meetingAttendance.length === 0) {
    lines.push('No late or absent marks yet.');
  } else {
    for (const row of digest.meetingAttendance) {
      lines.push(`  - ${row.name}: ${row.late} late, ${row.absent} absent`);
    }
  }

  lines.push('', `Review at ${dashboardUrl}`);

  // --- HTML mirror of the same content ---
  const scheduleRowsHtml = hasAnyEntries
    ? digest.scheduleByDate
        .filter((d) => d.entries.length > 0)
        .map(
          (day) =>
            `<p style="margin:0 0 6px 0;"><strong style="color:#ffffff;">${escapeHtml(formatDigestDate(day.date))}</strong>: ${day.entries
              .map((e) => `${escapeHtml(e.name)} (${e.type === 'PTO' ? 'Out' : 'WFH'})`)
              .join(', ')}</p>`
        )
        .join('\n')
    : '<p style="margin:0;color:#8b95a8;">Nobody scheduled out or WFH this week.</p>';

  const pendingRowsHtml =
    digest.pending.length === 0
      ? '<p style="margin:0;color:#7cc142;">None 🎉</p>'
      : digest.pending
          .map(
            (r) =>
              `<p style="margin:0 0 4px 0;">${escapeHtml(r.employeeName)}: ${escapeHtml(r.type)} ${escapeHtml(formatRange(r.startDate, r.endDate))}</p>`
          )
          .join('\n');

  const attendanceRowsHtml =
    digest.meetingAttendance.length === 0
      ? '<p style="margin:0;color:#8b95a8;">No late or absent marks yet.</p>'
      : digest.meetingAttendance
          .map(
            (row) =>
              `<p style="margin:0 0 4px 0;">${escapeHtml(row.name)}: <strong style="color:#ffffff;">${row.late}</strong> late · <strong style="color:#ffffff;">${row.absent}</strong> absent</p>`
          )
          .join('\n');

  const attendanceHeading = attendanceMonth
    ? `Meeting attendance (${escapeHtml(attendanceMonth)})`
    : 'Meeting attendance';

  const bodyHtml = `
    <p style="margin:0 0 6px 0;font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:#38c2d6;">This week's schedule</p>
    <div style="margin:0 0 20px 0;">${scheduleRowsHtml}</div>
    <p style="margin:0 0 6px 0;font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:#38c2d6;">Pending requests</p>
    <div style="margin:0 0 18px 0;">${pendingRowsHtml}</div>
    <p style="margin:0 0 6px 0;font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:#38c2d6;">${attendanceHeading}</p>
    <div style="margin:0 0 18px 0;">${attendanceRowsHtml}</div>
    <div>${emailButton(dashboardUrl, 'Review requests', 'neutral')}</div>
  `;

  return sendResendEmail({
    from,
    to: recipients,
    subject: `Anim-8 crew digest \u2014 week of ${formatDigestDate(digest.weekStart)}`,
    text: lines.join('\n'),
    html: renderEmailHtml({
      heading: `Week of ${formatDigestDate(digest.weekStart)}`,
      preheader: `${digest.pending.length} pending request${digest.pending.length === 1 ? '' : 's'}`,
      bodyHtml,
    }),
  });
}

export type MonthlyAttendanceRow = {
  email: string;
  name: string;
  monthKey: string;
  late: number;
  absent: number;
};

/** 1st-of-month email — previous month's late/absent totals after counters roll. */
export async function sendMonthlyAttendanceDigest(
  rows: MonthlyAttendanceRow[],
  monthKey: string
): Promise<boolean> {
  const recipients = adminRecipients();
  if (recipients.length === 0) return false;

  const from = process.env.CLIENT_PORTAL_FROM_EMAIL ?? 'Anim-8 Crew <onboarding@resend.dev>';
  const dashboardUrl = `${baseUrl()}/admin/crew`;

  const lines: string[] = [
    `Meeting attendance summary for ${monthKey}:`,
    '',
  ];
  if (rows.length === 0) {
    lines.push('No late or absent marks last month.');
  } else {
    for (const row of rows) {
      lines.push(`  - ${row.name}: ${row.late} late, ${row.absent} absent`);
    }
  }
  lines.push('', `Crew directory: ${dashboardUrl}`);

  const rowsHtml =
    rows.length === 0
      ? '<p style="margin:0;color:#8b95a8;">No late or absent marks last month.</p>'
      : rows
          .map(
            (row) =>
              `<p style="margin:0 0 4px 0;">${escapeHtml(row.name)}: <strong style="color:#ffffff;">${row.late}</strong> late · <strong style="color:#ffffff;">${row.absent}</strong> absent</p>`
          )
          .join('\n');

  const bodyHtml = `
    <p style="margin:0 0 6px 0;font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:#38c2d6;">Closed month ${escapeHtml(monthKey)}</p>
    <div style="margin:0 0 18px 0;">${rowsHtml}</div>
    <p style="margin:0 0 18px 0;color:#8b95a8;font-size:13px;">Counters have reset for the new month.</p>
    <div>${emailButton(dashboardUrl, 'Open crew directory', 'neutral')}</div>
  `;

  return sendResendEmail({
    from,
    to: recipients,
    subject: `Anim-8 meeting attendance \u2014 ${monthKey}`,
    text: lines.join('\n'),
    html: renderEmailHtml({
      heading: `Attendance — ${monthKey}`,
      preheader: `${rows.length} crew member${rows.length === 1 ? '' : 's'} with marks`,
      bodyHtml,
    }),
  });
}
