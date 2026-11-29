export interface MacroValues {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}


export function recalculateForServing(
  baseValues: MacroValues,
  servingGrams: number,
  baseAmount: number = 100
): MacroValues {
  const ratio = servingGrams / baseAmount;

  return {
    calories: roundToNearest(baseValues.calories * ratio),
    protein: roundToOneDecimal(baseValues.protein * ratio),
    carbs: roundToOneDecimal(baseValues.carbs * ratio),
    fat: roundToOneDecimal(baseValues.fat * ratio),
  };
}

function roundToNearest(value: number): number {
  return Math.round(value);
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}
