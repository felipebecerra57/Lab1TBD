// Compatibilidad Vacuna <-> Especie sin cambios en la base de datos.
// Se deduce a partir del nombre de la vacuna. Si no hay regla, se considera
// compatible con cualquier especie para no bloquear vacunas personalizadas.

function normalizar(texto) {
    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

const REGLAS = [
    // Antirrábica: perros y gatos
    { patrones: ['antirrabica', 'rabia'], especies: ['perro', 'gato'] },
    // Vacunas caninas
    { patrones: ['octuple', 'canina', 'perreras', 'parvovirus', 'moquillo', 'leptospira', 'tos de las perreras'], especies: ['perro'] },
    // Vacunas felinas
    { patrones: ['triple felina', 'felina', 'leucemia', 'rinotraqueitis', 'calicivirus', 'panleucopenia'], especies: ['gato'] },
    // Otras especies
    { patrones: ['conejo', 'mixomatosis', 'vhc'], especies: ['conejo'] },
    { patrones: ['hamster'], especies: ['hamster'] }
];

// Devuelve el arreglo de especies compatibles (normalizadas) o null si aplica a todas.
function especiesCompatibles(nombreVacuna) {
    const nombre = normalizar(nombreVacuna);
    for (const regla of REGLAS) {
        if (regla.patrones.some(p => nombre.includes(p))) {
            return regla.especies;
        }
    }
    return null;
}

function esCompatible(nombreVacuna, especieMascota) {
    const especies = especiesCompatibles(nombreVacuna);
    if (!especies) return true;
    const especie = normalizar(especieMascota);
    // Coincidencia exacta o por prefijo (ej: "hamster" vs "hámster")
    return especies.some(e => especie === e || especie.includes(e) || e.includes(especie));
}

module.exports = { especiesCompatibles, esCompatible, normalizar };
