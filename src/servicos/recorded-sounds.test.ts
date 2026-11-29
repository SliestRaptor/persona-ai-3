import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RECORDED_GAIN, RECORDED_SOUNDS, recordedBuffer, setRecordedSwitch, soundFileUrl, SOUNDS } from './sounds';

const publicDir = resolve(__dirname, '../../public');

describe('sons gravados (7.2.0)', () => {
  it('cada som do app tem o arquivo gravado, e só esses', () => {
    expect([...RECORDED_SOUNDS].sort()).toEqual(Object.keys(SOUNDS).sort());
  });

  it('os arquivos existem, são MP3 e são pequenos (som de interface, não música)', () => {
    let total = 0;
    for (const id of RECORDED_SOUNDS) {
      const file = resolve(publicDir, 'sons', `${id}.mp3`);
      const bytes = readFileSync(file);
      const mp3 = bytes.subarray(0, 3).toString('latin1') === 'ID3' || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0);
      expect(mp3, id).toBe(true);
      const size = statSync(file).size;
      expect(size, id).toBeLessThan(id === 'thunder' ? 80_000 : 40_000);
      total += size;
    }
    expect(total).toBeLessThan(400_000);
  });

  it('o endereço do arquivo segue a base do app', () => {
    expect(soundFileUrl('send')).toMatch(/\/sons\/send\.mp3$/);
  });

  it('com "Sons gravados" desligado, nunca usa o gravado (o sintetizado toca)', () => {
    setRecordedSwitch(() => false);
    expect(recordedBuffer('send')).toBeNull();
    setRecordedSwitch(() => true);
    // Nothing loaded in the tests: falls back to the synthesized sound too.
    expect(recordedBuffer('send')).toBeNull();
    expect(RECORDED_GAIN).toBeLessThanOrEqual(1);
  });
});
