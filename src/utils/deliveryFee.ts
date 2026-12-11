import { CartItem, Product } from '../types';
import { SRI_LANKA_DISTRICTS } from '../data/mockProducts';

/**
 * Roughly estimates a product's shipping weight (in kg) from explicit weight
 * mentions in its name (e.g. "2.5KG") or its tool type / category.
 */
export function estimateProductWeightKg(product: Product): number {
  const upper = `${product.name} ${product.sku}`.toUpperCase();

  // Check for explicit kg in name (e.g. "5KG", "2.5 KG")
  const kgMatch = upper.match(/(\d+(?:\.\d+)?)\s*KG\b/);
  if (kgMatch) {
    const parsed = parseFloat(kgMatch[1]);
    if (parsed > 0 && parsed <= 200) return parsed;
  }

  // Heavy machinery
  if (/(CONCRETE MIXER|GENERATOR|PLATE COMPACTOR|CUTTING MACHINE|BENCH DRILL|DRILL PRESS)/.test(upper)) return 28;
  if (/(AIR COMPRESSOR|COMPRESSOR|WATER PUMP|PRESSURE WASHER|CAR WASHER|MITRE SAW|MITER SAW|CHOP SAW|CUT OFF)/.test(upper)) return 14;
  if (/(WELDING|INVERTER|CHAIN ?SAW|DEMOLITION|BREAKER|JACK HAMMER|BENCH GRINDER)/.test(upper)) return 7;

  // Standard power tools
  if (/(ROTARY HAMMER|CIRCULAR SAW|PLANER|ROUTER|TILE CUTTER|MARBLE CUTTER|BLOWER|JIG ?SAW|SANDER|POLISHER|HEAT GUN)/.test(upper)) return 3.2;
  if (/(DRILL|IMPACT WRENCH|ANGLE GRINDER|GRINDER|SPRAY GUN|NAILER)/.test(upper)) return 2.4;

  // Hand tools & workshop
  if (/(TOOL BOX|TOOL SET|SOCKET SET|JACK|HOIST|VICE|VISE|LADDER|CHAIN BLOCK)/.test(upper)) return 4.5;
  if (/(HAMMER|MALLET|AXE|BOLT CUTTER|PIPE WRENCH|CROWBAR|SHOVEL|SPADE)/.test(upper)) return 1.5;
  if (/(SPANNER|WRENCH|PLIER|SCREWDRIVER|TROWEL|CALIPER|LEVEL|TAPE|CHISEL|SHEAR|PRUN)/.test(upper)) return 0.6;

  // Consumables & small accessories
  if (/(BIT|BLADE|DISC|WHEEL|SOCKET|NOZZLE|GLOVE|GOGGLE|MASK|SWITCH|CARBON)/.test(upper)) return 0.35;

  if (product.category === 'machinery') return 12;
  if (product.category === 'power-tools') return 2.5;
  if (product.category === 'hand-tools') return 0.9;
  return 0.5;
}

export function estimateCartWeightKg(cart: CartItem[]): number {
  const raw = cart.reduce((sum, item) => sum + estimateProductWeightKg(item.product) * item.quantity, 0);
  return Math.round(raw * 10) / 10;
}

const EXTRA_KG_RATE_LKR = 150;

/**
 * Calculates rough courier delivery fee in LKR:
 * Base district rate covers up to 1 kg, plus Rs. 150 per additional kg (rounded up).
 */
export function calculateDeliveryFeeLKR(cart: CartItem[], districtName: string): number {
  if (cart.length === 0) return 0;
  const district = SRI_LANKA_DISTRICTS.find(d => d.name === districtName);
  const baseRate = district ? district.shippingLKR : 650;
  const totalKg = estimateCartWeightKg(cart);
  const extraKg = Math.max(0, Math.ceil(totalKg) - 1);
  return baseRate + extraKg * EXTRA_KG_RATE_LKR;
}
