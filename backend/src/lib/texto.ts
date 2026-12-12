/** Minúsculas e sem acentos, usado para buscar por nome ("José" acha "jose"). */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** Soma dias úteis (seg–sex) a uma data. Usado no prazo de validação (RNF07). */
export function somarDiasUteis(data: Date, dias: number): Date {
  const r = new Date(data);
  let restantes = dias;
  while (restantes > 0) {
    r.setDate(r.getDate() + 1);
    const dia = r.getDay();
    if (dia !== 0 && dia !== 6) restantes--;
  }
  return r;
}
