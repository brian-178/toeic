// 題目的簡寫工具。每題 o[0] 一律是正確答案，ex[i] 對應 o[i]；建置時才會打散選項順序。
export const p1 = (id, img, voice, o, oz, ex, pt, tip) => ({ id, part: 1, img, voice, q: [{ tag: 'p1', o, oz, ex, pt, tip }] });
export const p2 = (id, voices, say, sayz, o, oz, ex, pt, tip) => ({ id, part: 2, voices, say, sayz, q: [{ tag: 'p2', o, oz, ex, pt, tip }] });
export const p5 = (id, tag, s, sz, o, ex, pt, tip) => ({ id, part: 5, q: [{ tag, s, sz, o, ex, pt, tip }] });
// Part 3、4、7 的小題
export const ask = (tag, q, qz, o, ex, pt, tip) => ({ tag, q, qz, o, ex, pt, tip });
// Part 6 的空格
export const gap = (tag, o, ex, pt, tip) => ({ tag, o, ex, pt, tip });
