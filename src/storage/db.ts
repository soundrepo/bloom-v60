import Dexie, { type Table } from 'dexie';
import type {
  BrewSessionLog,
  CoffeeBeanProfile,
  Recipe,
} from '../types';

export class BloomDatabase extends Dexie {
  public recipes!: Table<Recipe, string>;
  public beans!: Table<CoffeeBeanProfile, string>;
  public journal!: Table<BrewSessionLog, string>;

  constructor() {
    super('bloom_v60_db');
    this.version(1).stores({
      recipes: 'id, name, creator, provenance, difficulty, updatedAt',
      beans: 'id, brand, name, origin, roast, createdAt',
      journal: 'id, brewedAt, recipeId, origin, rating',
    });
  }
}

export const bloomDB = new BloomDatabase();
