const EPSILON = 1e-10;

function obtenerCoordenadasPunto(punto) {
  if (!punto) return null;
  if (punto.type === 'Point' && Array.isArray(punto.coordinates) && punto.coordinates.length >= 2) {
    return [Number(punto.coordinates[0]), Number(punto.coordinates[1])];
  }
  if (Array.isArray(punto) && punto.length >= 2) {
    return [Number(punto[0]), Number(punto[1])];
  }
  if (typeof punto.lng === 'number' && typeof punto.lat === 'number') {
    return [punto.lng, punto.lat];
  }
  return null;
}

function puntoEnSegmento(punto, inicio, fin) {
  const [px, py] = punto;
  const [ax, ay] = inicio;
  const [bx, by] = fin;

  const productoCruzado = (px - ax) * (by - ay) - (py - ay) * (bx - ax);
  if (Math.abs(productoCruzado) > EPSILON) return false;

  return (
    px >= Math.min(ax, bx) - EPSILON &&
    px <= Math.max(ax, bx) + EPSILON &&
    py >= Math.min(ay, by) - EPSILON &&
    py <= Math.max(ay, by) + EPSILON
  );
}

function puntoEstaEnAnillo(punto, anillo) {
  if (!Array.isArray(anillo) || anillo.length < 3) return false;

  for (let i = 0; i < anillo.length; i += 1) {
    const inicio = anillo[i];
    const fin = anillo[(i + 1) % anillo.length];
    if (puntoEnSegmento(punto, inicio, fin)) {
      return true;
    }
  }
  return false;
}

function puntoDentroDeAnillo(punto, anillo) {
  const [px, py] = punto;
  let dentro = false;

  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i, i += 1) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];

    const cruza = (yi > py) !== (yj > py);
    if (!cruza) continue;

    const interseccionX = ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (px < interseccionX) {
      dentro = !dentro;
    }
  }

  return dentro;
}

/**
 * Determina si un punto está dentro, en el borde o fuera de un GeoJSON Polygon.
 * El borde se informa como BORDE y no como DENTRO, igual que ST_Contains en PostGIS.
 */
export function estadoPuntoEnPoligono(punto, polygon) {
  const coordenadas = obtenerCoordenadasPunto(punto);
  if (!coordenadas || !polygon || polygon.type !== 'Polygon' || !Array.isArray(polygon.coordinates)) {
    return 'FUERA';
  }

  const [anilloExterior, ...agujeros] = polygon.coordinates;
  if (!Array.isArray(anilloExterior) || anilloExterior.length < 3) return 'FUERA';

  const anillos = [anilloExterior, ...agujeros].filter(
    anillo => Array.isArray(anillo) && anillo.length >= 3
  );

  if (anillos.some(anillo => puntoEstaEnAnillo(coordenadas, anillo))) {
    return 'BORDE';
  }

  if (!puntoDentroDeAnillo(coordenadas, anilloExterior)) {
    return 'FUERA';
  }

  for (const agujero of agujeros) {
    if (Array.isArray(agujero) && agujero.length >= 3 && puntoDentroDeAnillo(coordenadas, agujero)) {
      return 'FUERA';
    }
  }

  return 'DENTRO';
}
