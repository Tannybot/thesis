import api from './api';
import type { Animal } from '@/types';

export async function loadAllAnimals(): Promise<Animal[]> {
  const animals: Animal[] = [];
  let page = 1;
  while (true) {
    const response = await api.get<{ animals: Animal[]; total: number }>('/animals/', {
      params: { page, per_page: 100 },
    });
    animals.push(...response.data.animals);
    if (response.data.animals.length === 0 || animals.length >= response.data.total) return animals;
    page += 1;
  }
}
