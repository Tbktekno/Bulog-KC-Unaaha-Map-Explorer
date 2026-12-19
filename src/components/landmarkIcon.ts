import type { LandmarkBuildingType } from '../data/konaweLandmarks';

const warehouse = `
  <path fill="#adc7dc" d="M39 33 59 25V46L39 54Z"/>
  <path fill="#fff9e6" d="M5 54V32L22 19 40 32V54Z"/>
  <path fill="#1974cf" d="M2 32 21 15 42 9 62 24 40 34 21 20 5 35Z"/>
  <path fill="#60caff" d="M21 15 42 9 62 24 40 33Z"/>
  <path stroke="#247bc0" stroke-width="2" d="M28 14 46 29M35 12 53 26"/>
  <path fill="#ffac22" d="M5 34H40L59 26V32L40 40H5Z"/>
  <path fill="#183655" d="M10 54V39H34V54Z"/>
  <path fill="#9cb6ce" stroke="none" d="M12 41H32V45H12Z"/>
  <path fill="#efac57" stroke-width="2" d="M23 55V47H32V55ZM32 55V47H41V55ZM28 47V39H37V47Z"/>
  <path fill="#243f5a" d="M17 28H26V30H17Z"/>
  <path d="M47 39V48M53 36V45"/>`;

function silo(x: number, y: number) {
  return `<g transform="translate(${x} ${y})">
    <path fill="#e6f3f8" d="M1 10H17V36Q9 40 1 36Z"/>
    <path fill="#94afc3" stroke="none" d="M10 12H15V35H10Z"/>
    <path stroke="#527089" stroke-width="2" d="M2 19Q9 22 16 19M2 27Q9 30 16 27"/>
    <path fill="#ffb323" d="M-1 11 9 1 19 11Q9 15-1 11Z"/>
  </g>`;
}

const mill = `
  <path fill="#758da3" d="M12 27V5H19V8L43 22 40 26 18 14V27Z"/>
  ${silo(15, 9)}${silo(2, 16)}
  <path fill="#fffbdf" d="M21 54V35L35 24 50 35V54Z"/>
  <path fill="#98cab4" d="M50 35 60 30V49L50 54Z"/>
  <path fill="#0b946c" d="M18 35 34 20 46 15 62 30 50 37 34 26 21 39Z"/>
  <path fill="#50db98" d="M34 20 46 15 62 30 50 36Z"/>
  <path fill="#24475a" d="M29 54V41H43V54Z"/>
  <path fill="#ffc441" d="M4 54Q6 46 14 43Q23 46 25 54Z"/>
  <path fill="#fff0bd" d="M42 55Q39 50 44 46L42 43H53L51 46Q56 51 53 55Z"/>`;

const office = `
  <path fill="#99b6d0" d="M42 21 59 15V48L42 54Z"/>
  <path fill="#fffaf0" d="M7 20H43V54H7Z"/>
  <path fill="#163e78" d="M4 16 20 9H61V17L44 24H4Z"/>
  <path fill="#4985c7" d="M4 16 20 9H61L44 16Z"/>
  <path fill="#63d6ef" d="M12 27H38V35H12ZM12 41H38V52H12ZM48 26 55 23V32L48 35Z"/>
  <path d="M21 28V34M30 28V34M25 42V52"/>
  <path fill="#ffad1a" d="M10 37H42L38 43H6Z"/>
  <path fill="#fff" d="M10 43H15V54H10ZM34 43H39V54H34Z"/>
  <path stroke="#fff" stroke-width="4" d="M49 55V4"/>
  <path stroke-width="2" d="M49 55V4"/>
  <path fill="white" stroke-width="2" d="M49 4H30V16H49Z"/>
  <path fill="#ee303c" stroke="none" d="M48 5H31V10H48Z"/>`;

export function landmarkIcon(type: LandmarkBuildingType, selected: boolean, size: number) {
  const drawing = type === 'office' ? office : type === 'mill' ? mill : warehouse;
  const title = type === 'office' ? 'Kantor cabang' : type === 'mill' ? 'Penggilingan padi' : 'Gudang';
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" style="overflow:visible;filter:drop-shadow(0 2px 2px #102b4666)" xmlns="http://www.w3.org/2000/svg">
    <title>${title}</title>
    ${selected ? '<circle cx="32" cy="32" r="35" fill="#a7f3d0" stroke="white" stroke-width="9"/><circle cx="32" cy="32" r="35" fill="none" stroke="#059669" stroke-width="5"/>' : ''}
    <ellipse cx="32" cy="53" rx="30" ry="5" fill="#152b45" opacity=".32"/>
    <g stroke="#142f49" stroke-width="${size < 32 ? 3.5 : 2.5}" stroke-linejoin="round">${drawing}</g>
  </svg>`;
}
