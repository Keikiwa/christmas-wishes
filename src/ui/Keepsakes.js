// Each cell in the transparent atlas has equal padding around the artwork.
const cells = [
  'ruby','toile','forest','music',
  'bow','cane','bell','cookie',
  'star','snow','wings','badge',
  'fortune','train','lantern','camera'
];

export function keepsake(name) {
  const cell=cells.indexOf(name);
  return `<span aria-hidden="true" class="keepsake" style="background-position:${cell%4*100/3}% ${Math.floor(cell/4)*100/3}%"></span>`;
}
