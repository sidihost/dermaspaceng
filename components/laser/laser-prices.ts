/**
 * What laser treatments cost and how long they take, for one session with VAT
 * included. The body figure, the package cards, the peel tiles and the full
 * price list all read from here.
 */
export type Audience = 'women' | 'men'

export const zoneGroups = [
  {
    title: 'Face and neck',
    tab: 'Face' as const,
    zones: [
      { name: 'Chin / Cheeks', women: '50,000', men: '55,000', time: '30 min' },
      { name: 'Neck', women: '35,000', men: '40,000', time: '30 min' },
      { name: 'Upper Lip', women: '20,000', men: '30,000', time: '20 min' },
      { name: 'Nostrils', women: '20,000', men: '20,000', time: '20 min' },
      { name: 'Uni Brow', women: '20,000', men: '20,000', time: '20 min' },
      { name: 'Half Face', women: '60,000', men: '70,000', time: '30 min' },
      { name: 'Full Face', women: '80,000', men: '90,000', time: '30 min' },
    ],
  },
  {
    title: 'Arms and upper body',
    tab: 'Body' as const,
    zones: [
      { name: 'Under Arm', women: '50,000', men: '55,000', time: '30 min' },
      { name: 'Half Arm', women: '50,000', men: '60,000', time: '45 min' },
      { name: 'Full Arm', women: '120,000', men: '125,000', time: '1 hr' },
      { name: 'Chest', women: '50,000', men: '55,000', time: '30 min' },
      { name: 'Nipples', women: '30,000', men: '40,000', time: '30 min' },
      { name: 'Half Belly', women: '30,000', men: '40,000', time: '30 min' },
      { name: 'Full Belly', women: '40,000', men: '50,000', time: '40 min' },
      { name: 'Half Back', women: '60,000', men: '70,000', time: '45 min' },
      { name: 'Full Back', women: '100,000', men: '120,000', time: '45 min' },
    ],
  },
  {
    title: 'Bikini area',
    tab: 'Bikini' as const,
    zones: [
      { name: 'Bikini Line', women: '50,000', men: '60,000', time: '30 min' },
      { name: 'Brazilian', women: '90,000', men: '105,000', time: '45 min' },
      {
        name: 'Hollywood + Bell Line + Butt Hole',
        women: '110,000',
        men: '130,000',
        time: '45 min',
        promo: true,
      },
      { name: 'Butt Cheeks', women: '60,000', men: '70,000', time: '45 min' },
      { name: 'Insep', women: '40,000', men: '50,000', time: '30 min' },
    ],
  },
  {
    title: 'Legs',
    tab: 'Legs' as const,
    zones: [
      { name: 'Half Leg', women: '70,000', men: '70,000', time: '45 min' },
      { name: 'Full Leg', women: '150,000', men: '160,000', time: '1 hr' },
    ],
  },
]

export const packageDeals = [
  { name: 'Full Body', women: '500,000', men: '600,000', time: '2 hr' },
  { name: 'Half Body', women: '300,000', men: '350,000', time: '1 hr 30 min' },
  { name: 'Chin + Neck', women: '70,000', men: '90,000', promo: true },
  { name: 'Full Leg + Bikini Line', women: '160,000', men: '170,000', promo: true },
  { name: 'Full Arm + Under Arm', women: '130,000', men: '145,000', promo: true },
  { name: 'Bikini Line + Belly Line', women: '50,000', men: '70,000', promo: true },
  { name: 'Underarm + Hollywood', women: '140,000', men: '150,000', promo: true },
]

/** Hollywood carbon peel, one price for women and men. */
export const peelPrices = [
  { name: 'Full Face', price: '200,000' },
  { name: 'Half Face', price: '120,000' },
  { name: 'Full Neck', price: '60,000' },
  { name: 'Half Neck', price: '30,000' },
  { name: 'Full Back', price: '200,000' },
  { name: 'Half Back', price: '100,000' },
  { name: 'Under Arm', price: '50,000' },
  { name: 'Elbow', price: '40,000' },
  { name: 'Knee', price: '40,000' },
]

const lowest = (prices: string[]) =>
  prices.reduce((low, price) => (Number(price.replace(/,/g, '')) < Number(low.replace(/,/g, '')) ? price : low))

/** The "From" price shown for each part of the page. */
export const fromPrice = {
  hair: lowest(zoneGroups.flatMap((g) => g.zones.flatMap((z) => [z.women, z.men]))),
  peel: lowest(peelPrices.map((p) => p.price)),
  packages: lowest(packageDeals.flatMap((d) => [d.women, d.men])),
}
