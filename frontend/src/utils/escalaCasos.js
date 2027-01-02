export const ESCALA = [
  { desde: 0, texto: 'Sin casos', color: '#e2e8f0' },
  { desde: 1, texto: '1 caso', color: '#fde047' },
  { desde: 2, texto: '2 a 3', color: '#f97316' },
  { desde: 4, texto: '4 o más', color: '#b91c1c' }
];

export const colorCasos = total => [...ESCALA].reverse().find(e => total >= e.desde).color;
