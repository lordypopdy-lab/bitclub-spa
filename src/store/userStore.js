import { create } from "zustand";
import axios from "../services/api";

export const useUserStore = create((set) => ({
  user: null,
  loading: true,

  setUser: (user) => set({ user }),

  logout: () => {
    // Clear only the BITCLUB keys we write — not everything in localStorage
    localStorage.removeItem("email");
    localStorage.removeItem("pin");
    set({ user: null });
  },

  /**
   * Rehydrates the session on app load.
   * The httpOnly cookie is sent automatically by the browser; we only
   * need the email to satisfy requireSelf on the /profile endpoint.
   */
  fetchUser: async () => {
    try {
      const email = localStorage.getItem("email");

      if (!email) {
        set({ loading: false });
        return;
      }

      const { data } = await axios.post(
        "/profile",
        { email },
        { withCredentials: true }
      );

      if (data.error) {
        localStorage.removeItem("email");
        localStorage.removeItem("pin");
        set({ user: null, loading: false });
      } else {
        set({ user: data, loading: false });
      }
    } catch {
      localStorage.removeItem("email");
      localStorage.removeItem("pin");
      set({ user: null, loading: false });
    }
  },
}));
