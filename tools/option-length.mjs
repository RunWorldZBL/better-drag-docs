// Estimate the unwrapped width in em. CJK fallback fonts use a full
// advance for most glyphs, whereas the site's Manrope is proportional.
export function optionLength(text) {
  let width = 0
  for (const char of text) {
    if (
      /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff01-\uff60]/u.test(char)
    )
      width += 1
    else if (/\p{Script=Hangul}/u.test(char)) width += 0.9
    else if (/[ilIj.,:;'’!\s]/u.test(char)) width += 0.25
    else if (/[frt()/-]/.test(char)) width += 0.38
    else if (/[mwMW]/.test(char)) width += 0.85
    else if (/\p{Lu}/u.test(char)) width += 0.66
    else width += 0.56
  }
  return Math.ceil(width)
}
