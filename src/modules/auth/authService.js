import axios from "../../services/api";

export const registerApi = async (payload) => {
  const { data } = await axios.post("/register", payload);
  return data;
};

export const loginApi = async (email, password) => {
  const { data } = await axios.post(
    "/login",
    { email, password },
    { withCredentials: true }
  );
  return data;
};

/**
 * Google sign-in. Sends ONLY the raw Google ID token (credential) —
 * email/name/picture are extracted and verified server-side.
 */
export const googleLoginApi = async (credential) => {
  const { data } = await axios.post(
    "/loginGoogle",
    { credential },
    { withCredentials: true }
  );
  return data;
};
