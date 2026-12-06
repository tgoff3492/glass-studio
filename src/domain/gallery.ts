// Pure helpers for the gallery, so they can be tested without a phone.

/** Groups pieces by the year they were finished, newest year first, keeping their order. */
export function byYear<T extends { finished_on: string | null }>(pieces: T[]): { year: string; pieces: T[] }[] {
  const groups: { year: string; pieces: T[] }[] = [];
  for (const p of pieces) {
    const year = p.finished_on?.slice(0, 4) ?? 'Undated';
    const g = groups.find((x) => x.year === year);
    if (g) g.pieces.push(p);
    else groups.push({ year, pieces: [p] });
  }
  return groups.sort((a, b) => (a.year === 'Undated' ? 1 : b.year === 'Undated' ? -1 : b.year.localeCompare(a.year)));
}

/** "Sunflower panel, given to Sarah". The words that go with a shared photo. */
export function shareMessage(name: string, givenTo: string | null): string {
  return givenTo ? `${name}, made for ${givenTo}` : name;
}
