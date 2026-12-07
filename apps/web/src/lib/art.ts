/** Illustration for a market card, picked from the market's name. Art generated with Nano Banana 2.1 via fal. */
export function marketArt(name: string): string {
  if (/btc|bitcoin/i.test(name)) return "/art/mkt-btc.jpg";
  if (/fed|rate/i.test(name)) return "/art/mkt-fed.jpg";
  return "/art/mkt-sol.jpg";
}