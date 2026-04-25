// ============================================
// FIREBASE CONFIGURATION — Omax Automation
// Replace firebaseConfig values with your project's config
// ============================================

const firebaseConfig = {
  apiKey: "AIzaSyCVZTM9vk4oYjTYRxj-sV4A6C-kCHmUNVA",
  authDomain: "omex-bill.firebaseapp.com",
  databaseURL: "https://omex-bill-default-rtdb.firebaseio.com/",
  projectId: "omex-bill",
  storageBucket: "omex-bill.firebasestorage.app",
  messagingSenderId: "1001337180565",
  appId: "1:1001337180565:web:62c8d3934c98d03745a69c"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();
const auth = firebase.auth();

// ============================================
// DATABASE HELPER — All ops require auth
// ============================================
const DB = {
  async add(path, data) {
    if (!auth.currentUser) throw new Error('Not authenticated');
    const ref = db.ref(path).push();
    await ref.set({ ...data, id: ref.key, createdAt: Date.now() });
    return ref.key;
  },
  async update(path, id, data) {
    if (!auth.currentUser) throw new Error('Not authenticated');
    await db.ref(`${path}/${id}`).update({ ...data, updatedAt: Date.now() });
  },
  async delete(path, id) {
    if (!auth.currentUser) throw new Error('Not authenticated');
    await db.ref(`${path}/${id}`).remove();
  },
  async getAll(path) {
    if (!auth.currentUser) throw new Error('Not authenticated');
    const snap = await db.ref(path).once('value');
    const val = snap.val();
    if (!val) return [];
    return Object.entries(val).map(([id, data]) => ({ ...data, id }));
  },
  listen(path, callback) {
    db.ref(path).on('value', snap => {
      const val = snap.val();
      if (!val) return callback([]);
      callback(Object.entries(val).map(([id, data]) => ({ ...data, id })));
    });
  },
  unlisten(path) { db.ref(path).off(); }
};

const Auth = {
  async login(email, password) {
    return await auth.signInWithEmailAndPassword(email, password);
  },
  async logout() {
    return await auth.signOut();
  },
  onStateChange(cb) {
    auth.onAuthStateChanged(cb);
  }
};

window.DB = DB;
window.Auth = Auth;
window.db = db;
window.auth = auth;
