import { describe, expect, it } from 'vitest';
import { isHiddenFromClientPortal, isInternalOrgSection, isPlanningColumnTask, taskMatchesAnyFilter } from './asana';
import { FIELD_DESIGN_CLIENTS, FIELD_PRODUCTION_CLIENT } from './client-portal-asana-config';

describe('isInternalOrgSection', () => {
  it('matches Templates and Weekly SOP columns', () => {
    expect(isInternalOrgSection('TEMPLATES')).toBe(true);
    expect(isInternalOrgSection('Template')).toBe(true);
    expect(isInternalOrgSection('WEEKLY SOP')).toBe(true);
    expect(isInternalOrgSection('Weekly SOPs')).toBe(true);
    expect(isInternalOrgSection('New Submissions')).toBe(false);
    expect(isInternalOrgSection('Processing')).toBe(false);
    expect(isInternalOrgSection('In Progress')).toBe(false);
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

  it('keeps New Submissions and Processing visible', () => {
    expect(
      isHiddenFromClientPortal({ memberships: [{ section: { name: 'New Submissions' } }] })
    ).toBe(false);
    expect(
      isHiddenFromClientPortal({ memberships: [{ section: { name: 'Processing' } }] })
    ).toBe(false);
  });
});

describe('taskMatchesAnyFilter', () => {
  it('matches either Services Clients or the Production Client field', () => {
    const task = {
      custom_fields: [{ gid: FIELD_PRODUCTION_CLIENT, enum_value: { gid: 'sao' } }],
    };
    expect(taskMatchesAnyFilter(task, [{ fieldGid: FIELD_DESIGN_CLIENTS, optionGid: 'sao' }])).toBe(false);
    expect(
      taskMatchesAnyFilter(task, [
        { fieldGid: FIELD_DESIGN_CLIENTS, optionGid: 'sao' },
        { fieldGid: FIELD_PRODUCTION_CLIENT, optionGid: 'sao' },
      ])
    ).toBe(true);
  });
});

describe('isPlanningColumnTask', () => {
  it('treats New Submissions and Processing as planning', () => {
    expect(isPlanningColumnTask({ memberships: [{ section: { name: 'New Submissions' } }] })).toBe(true);
    expect(isPlanningColumnTask({ memberships: [{ section: { name: 'Processing' } }] })).toBe(true);
  });

  it('keeps a task in the later column once work has moved on', () => {
    expect(
      isPlanningColumnTask({
        memberships: [
          { section: { name: 'Processing' } },
          { section: { name: 'In Progress' } },
        ],
      })
    ).toBe(false);
    expect(isPlanningColumnTask({ memberships: [{ section: { name: 'Review' } }] })).toBe(false);
  });
});
