// Compact ECO opening book table mapped by space-joined SAN moves (lowercased? exact SAN).
// Used both for naming the opening and classifying early theory moves (<= ply 10) as "book".

const OPENINGS: Record<string, string> = {
  'e4': "King's Pawn Opening",
  'e4 e5': "King's Pawn Game",
  'e4 e5 Nf3': "King's Knight Opening",
  'e4 e5 Nf3 Nc6': "King's Knight Opening",
  'e4 e5 Nf3 Nc6 Bb5': 'Ruy Lopez',
  'e4 e5 Nf3 Nc6 Bb5 a6': 'Ruy Lopez: Morphy Defense',
  'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6': 'Ruy Lopez: Closed',
  'e4 e5 Nf3 Nc6 Bb5 Nf6': 'Ruy Lopez: Berlin Defense',
  'e4 e5 Nf3 Nc6 Bc4': 'Italian Game',
  'e4 e5 Nf3 Nc6 Bc4 Bc5': 'Italian Game: Giuoco Piano',
  'e4 e5 Nf3 Nc6 Bc4 Bc5 c3': 'Giuoco Piano: Classical',
  'e4 e5 Nf3 Nc6 Bc4 Bc5 b4': 'Italian Game: Evans Gambit',
  'e4 e5 Nf3 Nc6 Bc4 Nf6': 'Italian Game: Two Knights Defense',
  'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5': 'Two Knights: Knight Attack',
  'e4 e5 Nf3 Nc6 d4': 'Scotch Game',
  'e4 e5 Nf3 Nc6 d4 exd4 Nxd4': 'Scotch Game: Classical',
  'e4 e5 Nf3 Nc6 Nc3 Nf6': 'Four Knights Game',
  'e4 e5 Nf3 Nf6': "Petrov's Defense",
  'e4 e5 Nf3 d6': 'Philidor Defense',
  'e4 e5 Nc3': 'Vienna Game',
  'e4 e5 Nc3 Nf6': 'Vienna Game: Falkbeer',
  'e4 e5 Bc4': "Bishop's Opening",
  'e4 e5 f4': "King's Gambit",
  'e4 e5 f4 exf4': "King's Gambit Accepted",
  'e4 c5': 'Sicilian Defense',
  'e4 c5 Nf3': 'Sicilian Defense: Open',
  'e4 c5 Nf3 d6': 'Sicilian Defense: Classical',
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6': 'Sicilian Defense: Najdorf',
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6': 'Sicilian Defense: Dragon',
  'e4 c5 Nf3 Nc6': 'Sicilian Defense: Old Sicilian',
  'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4': 'Sicilian Defense: Open',
  'e4 c5 Nf3 e6': 'Sicilian Defense: French Variation',
  'e4 c5 c3': 'Sicilian Defense: Alapin',
  'e4 c5 Nc3': 'Sicilian Defense: Closed',
  'e4 e6': 'French Defense',
  'e4 e6 d4 d5': 'French Defense: Main Line',
  'e4 e6 d4 d5 Nc3': 'French Defense: Classical',
  'e4 e6 d4 d5 Nd2': 'French Defense: Tarrasch',
  'e4 e6 d4 d5 e5': 'French Defense: Advance',
  'e4 e6 d4 d5 exd5 exd5': 'French Defense: Exchange',
  'e4 c6': 'Caro-Kann Defense',
  'e4 c6 d4 d5': 'Caro-Kann Defense: Main Line',
  'e4 c6 d4 d5 Nc3': 'Caro-Kann: Classical',
  'e4 c6 d4 d5 e5': 'Caro-Kann: Advance',
  'e4 c6 d4 d5 exd5 cxd5': 'Caro-Kann: Exchange',
  'e4 d5': 'Scandinavian Defense',
  'e4 d5 exd5 Qxd5': 'Scandinavian Defense: Mieses-Kotroc',
  'e4 d5 exd5 Nf6': 'Scandinavian Defense: Modern',
  'e4 d6': 'Pirc Defense',
  'e4 d6 d4 Nf6 Nc3 g6': 'Pirc Defense: Classical',
  'e4 g6': 'Modern Defense',
  'e4 Nf6': "Alekhine's Defense",
  'd4': "Queen's Pawn Opening",
  'd4 d5': "Closed Game",
  'd4 d5 c4': "Queen's Gambit",
  'd4 d5 c4 e6': "Queen's Gambit Declined",
  'd4 d5 c4 e6 Nc3 Nf6': "Queen's Gambit Declined: Orthodox",
  'd4 d5 c4 c6': 'Slav Defense',
  'd4 d5 c4 c6 Nf3 Nf6 Nc3': 'Slav Defense: Main Line',
  'd4 d5 c4 dxc4': "Queen's Gambit Accepted",
  'd4 d5 Bf4': 'London System',
  'd4 d5 Nf3 Nf6 Bf4': 'London System',
  'd4 Nf6': 'Indian Defense',
  'd4 Nf6 c4': 'Indian Game',
  'd4 Nf6 c4 e6': 'Indian Game: East Indian',
  'd4 Nf6 c4 e6 Nc3 Bb4': 'Nimzo-Indian Defense',
  'd4 Nf6 c4 e6 Nf3 b6': "Queen's Indian Defense",
  'd4 Nf6 c4 g6': "King's Indian Defense",
  'd4 Nf6 c4 g6 Nc3 Bg7': "King's Indian Defense: Main Line",
  'd4 Nf6 c4 g6 Nc3 d5': 'Grünfeld Defense',
  'd4 Nf6 c4 c5': 'Benoni Defense',
  'd4 Nf6 Bf4': 'London System: Indian',
  'd4 f5': 'Dutch Defense',
  'c4': 'English Opening',
  'c4 e5': 'English Opening: Reversed Sicilian',
  'c4 c5': 'English Opening: Symmetrical',
  'c4 Nf6': 'English Opening: Anglo-Indian',
  'Nf3': 'Réti Opening',
  'Nf3 d5': 'Réti Opening',
  'Nf3 d5 c4': 'Réti Opening: Main Line',
  'g3': 'Benko / Fianchetto Opening',
  'b3': "Nimzowitsch-Larsen Attack",
  'f4': "Bird's Opening",
};

export function detectOpeningName(sans: string[]): string {
  let best = 'Uncommon Opening';
  const maxCheck = Math.min(sans.length, 10);
  for (let len = 1; len <= maxCheck; len++) {
    const key = sans.slice(0, len).join(' ');
    if (OPENINGS[key]) {
      best = OPENINGS[key];
    }
  }
  return best;
}

export function isKnownBookPrefix(sans: string[]): boolean {
  if (sans.length === 0 || sans.length > 10) return false;
  const key = sans.join(' ');
  if (OPENINGS[key]) return true;
  // Also allow prefixes of known lines up to ply 6
  if (sans.length <= 6) {
    const prefix = `${key} `;
    for (const k of Object.keys(OPENINGS)) {
      if (k.startsWith(prefix)) return true;
    }
  }
  return false;
}
