import { afterEach, describe, expect, it } from 'vitest';
import { clientBlobToken } from './blob-credentials';

const previous = {
  blob: process.env.BLOB_READ_WRITE_TOKEN,
  scoop: process.env.SCOOP_READ_WRITE_TOKEN,
};

afterEach(() => {
  if (previous.blob === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
  else process.env.BLOB_READ_WRITE_TOKEN = previous.blob;
  if (previous.scoop === undefined) delete process.env.SCOOP_READ_WRITE_TOKEN;
  else process.env.SCOOP_READ_WRITE_TOKEN = previous.scoop;
});

describe('client blob token', () => {
  it('uses the shared store token when it is set', () => {
    process.env.BLOB_READ_WRITE_TOKEN = ' shared ';
    process.env.SCOOP_READ_WRITE_TOKEN = 'scoop';
    expect(clientBlobToken()).toBe('shared');
  });

  it('falls back to the scoop store token', () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    process.env.SCOOP_READ_WRITE_TOKEN = ' scoop ';
    expect(clientBlobToken()).toBe('scoop');
  });

  it('is unset when neither token exists', () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.SCOOP_READ_WRITE_TOKEN;
    expect(clientBlobToken()).toBeUndefined();
  });
});
