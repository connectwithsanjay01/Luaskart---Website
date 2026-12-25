// Descriptions cover only what is visible in the 3D designs.
// Add specifications here once they have been confirmed.
export type KartId = 'double-seater' | 'junior' | 'performance';

export interface Kart {
  id: KartId;
  name: string;
  description: string;
  details: { label: string; value: string }[];
}

export const karts: Kart[] = [
  {
    id: 'double-seater',
    name: 'Standard Double Seater',
    description:
      'Two bucket seats sit side by side behind one central steering wheel, each with its own tall headrest. The design shares its yellow and black number 33 livery with the single seater.',
    details: [
      { label: 'Seats', value: 'Two, side by side' },
      { label: 'Livery', value: 'Yellow, black and white' },
      { label: 'Wheels', value: 'Bronze' },
    ],
  },
  {
    id: 'junior',
    name: 'Junior GoKart',
    description:
      'A smaller, lower design with an open bucket seat and no tall headrest. Purple graphics run from the nose along the side panels.',
    details: [
      { label: 'Seats', value: 'One, low bucket seat' },
      { label: 'Livery', value: 'Purple, charcoal and white' },
      { label: 'Wheels', value: 'Black with violet rings' },
    ],
  },
  {
    id: 'performance',
    name: 'Performance GoKart',
    description:
      'A red and charcoal design with a padded headrest raised on a tubular hoop. A checkered panel marks the nose, just below the number 33.',
    details: [
      { label: 'Seats', value: 'One, with a raised headrest' },
      { label: 'Livery', value: 'Red, charcoal and white' },
      { label: 'Wheels', value: 'Bronze' },
    ],
  },
];
