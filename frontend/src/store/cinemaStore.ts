import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * The cinema the visitor prefers, picked in the navbar. `null` means all cinemas.
 * Persisted so the choice survives reloads; the showtime picker filters by it.
 */
interface CinemaPreferenceState {
  cinemaId: string | null;
  setCinemaId: (cinemaId: string | null) => void;
}

export const useCinemaStore = create<CinemaPreferenceState>()(
  persist(
    (set) => ({
      cinemaId: null,
      setCinemaId: (cinemaId) => set({ cinemaId }),
    }),
    { name: 'cinego-preferred-cinema' }
  )
);
