/** Visual layouts only. Recipe costs remain in RECIPES. Rows run from back to front. */
export type BenchPiece = { row: number; column: number; material: 'plank' | 'stick' | 'iron' | 'gold' | 'wool' };

export function benchCraftLayout(recipeId: string): BenchPiece[] {
  const plank = (row: number, column: number): BenchPiece => ({ row, column, material: 'plank' });
  const stick = (row: number, column: number): BenchPiece => ({ row, column, material: 'stick' });
  const gold = (row: number, column: number): BenchPiece => ({ row, column, material: 'gold' });
  const goldGrid = (...rows: string[]) => rows.flatMap((row, y) =>
    [...row].flatMap((piece, x) => piece === 'G' ? [gold(y, x)] : piece === 'S' ? [stick(y, x)] : [])
  );
  switch (recipeId) {
    case 'gold_sword': return goldGrid('.G.', 'SG.', '.S.');
    case 'gold_pickaxe': return goldGrid('GGG', '.S.', '.S.');
    case 'gold_axe': return goldGrid('GG.', 'GS.', '.S.');
    case 'gold_shovel': return goldGrid('.G.', '.S.', '.S.');
    case 'gold_helmet': return goldGrid('GGG', 'G.G');
    case 'gold_chestplate': return goldGrid('G.G', 'GGG', 'GGG');
    case 'gold_leggings': return goldGrid('GGG', 'G.G', 'G.G');
    case 'gold_boots': return goldGrid('G.G', 'G.G');

    case 'empty_bucket': return [
      { row: 0, column: 0, material: 'iron' },
      { row: 0, column: 2, material: 'iron' },
      { row: 1, column: 1, material: 'iron' },
    ];
    case 'iron_block':
    case 'gold_block':
    case 'gold_ingot': return Array.from({ length: 9 }, (_, i) => ({ row: Math.floor(i / 3), column: i % 3, material: recipeId === 'iron_block' ? 'iron' : 'gold' }));
    case 'banner': return Array.from({ length: 9 }, (_, i) => ({
      row: Math.floor(i / 3), column: i % 3, material: i < 6 ? 'wool' : 'stick'
    }));
    case 'fence':
    case 'fence_gate': return [0, 1].flatMap(row => [0, 1, 2].map(column =>
      (column === 1) === (recipeId === 'fence') ? stick(row, column) : plank(row, column)
    ));
    case 'sticks': return [plank(0, 1), plank(1, 1)];
    case 'wooden_sword': return [plank(0, 1), plank(1, 1), stick(2, 1)];
    case 'wooden_pickaxe': return [plank(0, 0), plank(0, 1), plank(0, 2), stick(1, 1), stick(2, 1)];
    case 'wooden_axe': return [plank(0, 0), plank(0, 1), plank(1, 0), stick(1, 1), stick(2, 1)];
    default: return [plank(1, 1)];
  }
}
