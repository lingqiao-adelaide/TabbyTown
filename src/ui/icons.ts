import type { Need } from '../config/life';

/** Drawn on a 24 by 24 grid. */
export const NEED_ICONS: Record<Need, string> = {
  food: 'M3 12c3-5 9-6 13-1l4-3v8l-4-3c-4 5-10 4-13-1zm4.5-.8a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8z',
  water: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
  toilet: 'M3 11h18l-2 8H5zM7 9l2-3h6l2 3z',
  energy: 'M13 2 5 14h6l-1 8 8-12h-6z',
  fun: 'M12 3l2.7 5.8 6.3.8-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.8z',
};
export const NEED_NAMES: Record<Need, string> = {
  food: 'Food', water: 'Water', toilet: 'Toilet', energy: 'Energy', fun: 'Fun',
};

const HEART = 'M12 20.500C5 15.500 3 12 3 8.700A4.700 4.700 0 0 1 12 6.700 4.700 4.700 0 0 1 21 8.700c0 3.300-2 6.800-9 11.800z';

const SVG = 'http://www.w3.org/2000/svg';
export const heartIcon = (): SVGSVGElement => icon(HEART);
export const needIcon = (need: Need): SVGSVGElement => icon(NEED_ICONS[need]);
function icon(shape: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', shape);
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
}
