import { describe, expect, it } from 'vitest';
import { matchProductionClientOption, usesBothPipelines } from './client-portal-pipelines';

const options = [
  { gid: 'sao', name: 'SaoHouse', enabled: true },
  { gid: 'happi', name: 'happi-acres', enabled: true },
  { gid: 'turn', name: 'TurnEmSideways', enabled: true },
  { gid: 'scoop', name: 'SLCSCOOP', enabled: true },
  { gid: 'off', name: 'Toy Company', enabled: false },
];

describe('pipeline client matching', () => {
  it('opens both pipelines for IP builds and studio retainers', () => {
    expect(usesBothPipelines('ip')).toBe(true);
    expect(usesBothPipelines('studio')).toBe(true);
    expect(usesBothPipelines('design')).toBe(false);
    expect(usesBothPipelines('video')).toBe(false);
    expect(usesBothPipelines(undefined)).toBe(false);
  });

  it('matches production client labels to portal names', () => {
    expect(matchProductionClientOption(options, ['Sao House', 'saohouse'])?.gid).toBe('sao');
    expect(matchProductionClientOption(options, ['happiacres'])?.gid).toBe('happi');
    expect(matchProductionClientOption(options, ['turnemsideways2026', 'TurnEmSideways'])?.gid).toBe('turn');
    expect(matchProductionClientOption(options, ['slcscoop'])?.gid).toBe('scoop');
    expect(matchProductionClientOption(options, ['GSIadvisory', 'tofumode'])).toBeNull();
    expect(matchProductionClientOption(options, ['Toy Company'])).toBeNull();
  });
});
