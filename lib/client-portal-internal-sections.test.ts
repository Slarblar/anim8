import { describe, expect, it } from 'vitest';
import { isHiddenFromClientPortal, isInternalOrgSection } from './asana';
import {
  CLIENT_STATUS_NEW_SUBMISSION,
  FIELD_BILLABLE_HOURS,
  FIELD_CLIENT_STATUS,
  FIELD_COST_ESTIMATE,
} from './client-portal-asana-config';

describe('isInternalOrgSection', () => {
  it('matches Templates, New Submissions, and Weekly SOP columns', () => {
    expect(isInternalOrgSection('TEMPLATES')).toBe(true);
    expect(isInternalOrgSection('Template')).toBe(true);
    expect(isInternalOrgSection('New Submissions')).toBe(true);
    expect(isInternalOrgSection('WEEKLY SOP')).toBe(true);
    expect(isInternalOrgSection('Weekly SOPs')).toBe(true);
    expect(isInternalOrgSection('In Progress')).toBe(false);
    expect(isInternalOrgSection('Approved Projects')).toBe(false);
  });
});

describe('isHiddenFromClientPortal', () => {
  it('hides Templates and Weekly SOP tasks', () => {
    expect(
      isHiddenFromClientPortal({ memberships: [{ section: { name: 'TEMPLATES' } }] })
    ).toBe(true);
    expect(
      isHiddenFromClientPortal({ memberships: [{ section: { name: 'WEEKLY SOP' } }] })
    ).toBe(true);
  });

  it('hides New Submissions unless an estimate is ready for the client', () => {
    expect(
      isHiddenFromClientPortal({
        memberships: [{ section: { name: 'New Submissions' } }],
        custom_fields: [{ gid: FIELD_CLIENT_STATUS, enum_value: { gid: CLIENT_STATUS_NEW_SUBMISSION } }],
      })
    ).toBe(true);

    expect(
      isHiddenFromClientPortal({
        memberships: [{ section: { name: 'New Submissions' } }],
        custom_fields: [
          { gid: FIELD_CLIENT_STATUS, enum_value: { gid: CLIENT_STATUS_NEW_SUBMISSION } },
          { gid: FIELD_BILLABLE_HOURS, number_value: 8 },
          { gid: FIELD_COST_ESTIMATE, number_value: 1200 },
        ],
      })
    ).toBe(false);
  });

  it('keeps tasks that have moved onto a working column', () => {
    expect(
      isHiddenFromClientPortal({
        memberships: [
          { section: { name: 'New Submissions' } },
          { section: { name: 'In Progress' } },
        ],
      })
    ).toBe(false);
  });
});
