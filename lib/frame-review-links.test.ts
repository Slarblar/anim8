import { expect, it } from 'vitest';
import { normalizeFrameReviewLinks } from './frame-review-links';

it('round-trips labeled classic, v4 and short links, retaining share parameters and order', () => {
  const urls = ['https://app.frame.io/reviews/123?a=b#t=4', 'https://next.frame.io/share/456', 'https://f.io/abc'];
  expect(normalizeFrameReviewLinks(urls.map(url => ({ label: '  Launch film  ', url })))).toEqual(urls.map(url => ({ label: 'Launch film', url })));
  expect(normalizeFrameReviewLinks([])).toEqual([]);
});
it.each(['javascript:alert(1)', 'http://f.io/abc', 'https://frame.io.example.net/watch', 'https://f.io@other.test/foo', 'https://person@f.io/abc', 'https://f.io/'])('rejects invalid destination %s', url => {
  expect(() => normalizeFrameReviewLinks([{ label:'Film', url }])).toThrow();
});
it('rejects missing labels, invalid lists, and duplicate shares', () => {
  const one = {label:'One',url:'https://f.io/abc'};
  for (const value of [null, {}, [null], [{...one,label:' '}], [one,one]]) expect(() => normalizeFrameReviewLinks(value)).toThrow();
});
