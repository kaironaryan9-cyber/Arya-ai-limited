import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

const client = axios.create({
  baseURL: API,
  withCredentials: true,
});

// Attach Bearer token from localStorage as a fallback (for non-cookie scenarios)
client.interceptors.request.use((config) => {
  const token = localStorage.getItem("arya_session_token");
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default client;

export const auth = {
  me: () => client.get("/auth/me").then((r) => r.data),
  guest: () => client.post("/auth/guest").then((r) => r.data),
  exchange: (session_id) => client.post("/auth/session", { session_id }).then((r) => r.data),
  logout: () => client.post("/auth/logout").then((r) => r.data),
};

export const chatApi = {
  models: () => client.get("/models").then((r) => r.data),
  listConvs: () => client.get("/conversations").then((r) => r.data),
  newConv: () => client.post("/conversations").then((r) => r.data),
  getMessages: (cid) => client.get(`/conversations/${cid}/messages`).then((r) => r.data),
  deleteConv: (cid) => client.delete(`/conversations/${cid}`).then((r) => r.data),
};

export const toolsApi = {
  time: (tz) => client.get("/tools/time", { params: { tz } }).then((r) => r.data),
  weather: (city) => client.get("/tools/weather", { params: { city } }).then((r) => r.data),
  calculate: (expression) => client.post("/tools/calculate", { expression }).then((r) => r.data),
  search: (query) => client.post("/tools/search", { query }).then((r) => r.data),
  generateImage: (prompt) => client.post("/tools/image/generate", { prompt }).then((r) => r.data),
};

export const memoryApi = {
  list: () => client.get("/memory").then((r) => r.data),
  add: (content) => client.post("/memory", { content }).then((r) => r.data),
  del: (mid) => client.delete(`/memory/${mid}`).then((r) => r.data),
};

export const filesApi = {
  upload: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return client.post("/files/upload", fd, { headers: { "Content-Type": "multipart/form-data" } }).then((r) => r.data);
  },
};

export const adminApi = {
  stats: () => client.get("/admin/stats").then((r) => r.data),
};

export async function streamChat({ conversation_id, message, model, personality, attachments, onDelta, onDone, onError }) {
  const token = localStorage.getItem("arya_session_token");
  try {
    const res = await fetch(`${API}/chat/stream`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ conversation_id, message, model, personality, attachments }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(t || `HTTP ${res.status}`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (line.startsWith("data: ")) {
          try {
            const obj = JSON.parse(line.slice(6));
            if (obj.delta) onDelta?.(obj.delta);
            if (obj.done) onDone?.(obj.conversation_id);
          } catch (e) {}
        }
      }
    }
  } catch (e) {
    onError?.(e);
  }
}
