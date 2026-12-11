import { describe, expect, it } from 'vitest';
import { drawsPaidPtoBalance, isUnpaidTimeOff } from './pto-days';

describe('probation time off', () => {
  it('keeps probation time off unpaid and off the paid balance', () => {
    const request = { type: 'PTO', unpaid: true };
    expect(isUnpaidTimeOff(request)).toBe(true);
    expect(drawsPaidPtoBalance(request)).toBe(false);
  });

  it('still draws paid leave for a normal time-off request', () => {
    expect(isUnpaidTimeOff({ type: 'PTO' })).toBe(false);
    expect(drawsPaidPtoBalance({ type: 'PTO' })).toBe(true);
    expect(drawsPaidPtoBalance({ type: 'PTO', unpaid: false })).toBe(true);
  });

  it('does not treat work from home or make-up days as unpaid leave', () => {
    expect(isUnpaidTimeOff({ type: 'WFH', unpaid: true })).toBe(false);
    expect(drawsPaidPtoBalance({ type: 'WFH' })).toBe(false);
    expect(drawsPaidPtoBalance({ type: 'MAKEUP' })).toBe(false);
  });
});
