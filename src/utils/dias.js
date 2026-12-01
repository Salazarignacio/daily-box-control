// Lista [1, 2, ..., cantidad]: los días de un mes para armar la grilla
export const componentsQuantity = (cantidad) => {
  const dias = [];
  for (let i = 1; i < cantidad + 1; i++) {
    dias.push(i);
  }
  return dias;
};
