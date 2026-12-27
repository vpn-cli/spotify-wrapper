// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const googleFont = vi.hoisted(() => vi.fn());
const googleFontFile = vi.hoisted(() => vi.fn());
vi.mock('../cardFonts', () => ({ googleFont, googleFontFile }));

import { artistLine, hasTallLetters, layOutText, splitTitle, withoutEmoji, type TextBox } from '../cardText';

const box: TextBox = {
  id: 'title',
  width: 548,
  sizes: [112, 98, 84, 72, 62, 54, 46],
  maxHeight: 256,
  lineHeight: 1.04,
  weight: 700,
  color: '#4e0a24',
};

describe('the words on a card', () => {
  beforeEach(() => {
    googleFont.mockReset().mockResolvedValue(Buffer.from('font'));
    googleFontFile.mockReset().mockResolvedValue(null);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('writes a short name large and a long name small, with a last line that ends in dots', async () => {
    expect(await layOutText('Yellow', box)).toMatchObject({ kind: 'text', size: 112, maxLines: 2, fonts: [] });
    const long = await layOutText('word '.repeat(60).trim(), box);
    expect(long).toMatchObject({ kind: 'text', size: 46, maxLines: 5 });
    expect(googleFont).not.toHaveBeenCalled();
  });

  it('makes a very long word small enough for one line', async () => {
    // In Fredoka Bold this word is 462 px wide at 54 px, and the line is 548 px.
    expect(await layOutText('Supercalifragilistic', box)).toMatchObject({ size: 54 });
  });

  it('asks only for the letters that Fredoka does not have', async () => {
    const text = await layOutText('봄날 Spring', box);
    expect(googleFont.mock.calls).toEqual([['Jua', '봄날']]);
    expect(text).toMatchObject({ kind: 'text', keepWords: true, fonts: [{ name: 'Jua title' }] });
  });

  it('keeps a short Japanese title on one line', async () => {
    expect(await layOutText('夜に駆ける', box)).toMatchObject({ size: 98, keepWords: false });
  });

  it('knows which scripts need taller lines', () => {
    expect(['तुम ही हो', 'نسم علينا', 'ฤดู'].map(hasTallLetters)).toEqual([true, true, true]);
    expect(['Karma Police', '봄날', '夜に駆ける', ''].map(hasTallLetters)).toEqual([false, false, false, false]);
  });

  it('does not need a font for emoji', async () => {
    expect(await layOutText('Good Days ☀️🌼', box)).toMatchObject({ kind: 'text', fonts: [] });
    expect(googleFont).not.toHaveBeenCalled();
    expect(withoutEmoji('Good Days ☀️🌼')).toBe('Good Days');
    expect(withoutEmoji('🇮🇳👩‍👩‍👧')).toBe('');
    expect(withoutEmoji('Punk™ 7')).toBe('Punk™ 7');
  });

  it.each([
    ['Hindi, when the text engine has no font', 'तुम ही हो', () => {}],
    ['Korean, when the font does not come', '봄날', () => googleFont.mockResolvedValue(null)],
    ['a script without a font in the list', 'ሰላም', () => {}],
    ['Hindi and Korean in one name', 'तुम 봄날', () => googleFontFile.mockResolvedValue('never read')],
  ])('writes nothing in place of wrong letters: %s', async (_name, title, before) => {
    before();
    expect(await layOutText(title, box)).toBeNull();
  });

  it.each([
    ['Karma Police - Remastered 2017', 'Karma Police', 'Remastered 2017'],
    ['Fortnight (feat. Post Malone)', 'Fortnight', 'feat. Post Malone'],
    ['Under Pressure [Live]', 'Under Pressure', 'Live'],
    ["(I Can't Get No) Satisfaction", "(I Can't Get No) Satisfaction", null],
    ['Weird Fishes / Arpeggi', 'Weird Fishes / Arpeggi', null],
    ['Anti-Hero', 'Anti-Hero', null],
    ['(Untitled)', '(Untitled)', null],
  ])('splits %j', (title, name, detail) => expect(splitTitle(title)).toEqual({ name, detail }));

  it('counts the artists that do not fit', () => {
    expect(artistLine([])).toBe('');
    expect(artistLine(['A', 'B', 'C', 'D'])).toBe('A, B, C, D');
    expect(artistLine(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C and 2 more');
  });
});
