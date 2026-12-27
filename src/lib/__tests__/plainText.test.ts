// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { plainText } from '../plainText';

describe('plainText', () => {
  it.each([
    ['Rock &amp; roll, it&#x27;s &quot;loud&quot;', 'Rock & roll, it\'s "loud"'],
    ['More at <a href="spotify:playlist:1">my mix</a>!', 'More at my mix!'],
    ['<img src=x onerror=alert(1)>hi<script>', 'hi'],
    ['&lt;b&gt; stays words', '<b> stays words'],
    ['i <3 this & 5 > 4', 'i <3 this & 5 > 4'],
    ['&#128150; &nope; &#0; &#99999999;', '💖 &nope; &#0; &#99999999;'],
    ['', ''],
    [undefined, ''],
    [null, ''],
  ])('%j is shown as %j', (html, text) => {
    expect(plainText(html)).toBe(text);
  });
});
