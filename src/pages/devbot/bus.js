// Small link between DevBot and the pages: reactions, settings and the lesson chat.
const listeners = new Set();
let state = {
  enabled: false, // false until the user's settings are loaded
  name: "",
  event: null, // { type, id }
  lessonChat: null, // { open() } while a lesson with AI chat is on screen
  chatOpen: false, // the lesson chat is showing
};
let nextId = 1;

function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach((f) => f());
}

export const subscribe = (f) => {
  listeners.add(f);
  return () => listeners.delete(f);
};
export const getState = () => state;
export const setPrefs = ({ enabled, name }) => set({ enabled, name: name || "" });
// type: lesson | unit | wrong | perfect | cert | hello | missed
export const react = (type) => set({ event: { type, id: nextId++ } });
export const setLessonChat = (chat) => set({ lessonChat: chat });
export const setChatOpen = (chatOpen) => set({ chatOpen });
