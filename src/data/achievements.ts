// Confirmed results only, newest first. To add an event, copy a block and edit it.
export interface AchievementGroup {
  event: string;
  year: number;
  results: string[];
}

export const achievements: AchievementGroup[] = [
  {
    event: 'AIMS',
    year: 2026,
    results: [
      'AIR 1 – Assembly and Disassembly',
      'AIR 1 – Best Build Quality',
      'AIR 1 – Design Evaluation',
      'AIR 1 – Business and Cost Plan',
      'AIR 1 – Go Green',
      'Special Awards – Best Faculty',
      'Special Awards – Best Female Award',
    ],
  },
  { event: 'GKDC', year: 2026, results: ['AIR 1 – Design and CAE'] },
  {
    event: 'GKDC',
    year: 2025,
    results: [
      'AIR 1 – Endurance',
      'AIR 1 – Design and CAE',
      'Special Awards – Overall Runner Up',
      'Special Awards – Best Driver',
    ],
  },
];
