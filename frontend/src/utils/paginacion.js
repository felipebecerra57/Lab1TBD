import { ref, computed, watch } from 'vue';

// pagina en el navegador una lista cargada
export function usarPaginacion(lista, porPagina = 10) {
  const pagina = ref(1);
  const totalPages = computed(() => Math.max(1, Math.ceil(lista.value.length / porPagina)));
  const visibles = computed(() =>
    lista.value.slice((pagina.value - 1) * porPagina, pagina.value * porPagina));
  watch(totalPages, total => { if (pagina.value > total) pagina.value = total; });
  return { pagina, totalPages, visibles };
}
