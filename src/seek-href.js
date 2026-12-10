/** Arma #/busco/nuevo con los filtros del listado (tipo, distrito, precio máximo). */
export function seekNewHref(filters = {}) {
  const params = new URLSearchParams();
  if (filters.type) params.set("tipo", filters.type);
  if (filters.district) params.set("distrito", filters.district);
  const budget = filters.maxPrice || filters.budget;
  if (budget) params.set("max", String(budget).replace(/\D/g, ""));
  const query = params.toString();
  return query ? `#/busco/nuevo?${query}` : "#/busco/nuevo";
}
