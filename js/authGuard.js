// ============================================
// AUTH GUARD v2 — Omax Automation
// Handles: file:// protocol, timeout, bad config
// ============================================

const ALLOWED_EMAILS = [
  'anandtech222@gmail.com',
  'kumaramansrivastava@gmail.com'
];

const AuthGuard = {
  currentUser: null,

  protect(onReady) {
    const loadingEl = document.getElementById('authLoading');

    // ── Detect placeholder / unconfigured Firebase ──
    // If the app ID still has "YOUR_" it's not configured yet
    const isConfigured = !firebase.app().options.apiKey.includes('YOUR_');

    if (!isConfigured) {
      // Show a clear "not configured" message instead of spinning forever
      if (loadingEl) {
        loadingEl.innerHTML = `
          <div style="text-align:center;padding:24px;max-width:420px">
            <div style="font-size:2.5rem;margin-bottom:12px">⚡</div>
            <div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:1.4rem;font-weight:800;color:#fff;margin-bottom:8px">Omax Dashboard</div>
            <div style="background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.4);border-radius:12px;padding:16px 20px;margin:16px 0;color:#fca5a5;font-size:0.9rem;line-height:1.6">
              <strong style="display:block;margin-bottom:6px">⚠ Firebase Not Configured</strong>
              Open <code style="background:rgba(0,0,0,0.3);padding:2px 6px;border-radius:4px">js/firebase.js</code>
              and replace all <code style="background:rgba(0,0,0,0.3);padding:2px 6px;border-radius:4px">YOUR_*</code>
              values with your actual Firebase project config.
            </div>
            <div style="background:rgba(255,255,255,0.05);border-radius:10px;padding:14px;text-align:left;font-size:0.8rem;color:rgba(255,255,255,0.6);line-height:1.8">
              <strong style="color:rgba(255,255,255,0.85)">Quick steps:</strong><br>
              1. Go to <strong style="color:#93c5fd">console.firebase.google.com</strong><br>
              2. Create or open your project<br>
              3. Project Settings → Your Apps → Web App<br>
              4. Copy the <strong style="color:#93c5fd">firebaseConfig</strong> object<br>
              5. Paste it into <strong style="color:#93c5fd">js/firebase.js</strong><br>
              6. Enable Auth (Email/Password) + Realtime Database
            </div>
            <div style="margin-top:16px;font-size:0.75rem;color:rgba(255,255,255,0.3)">
              Also: use a local server (not file://) for best results.<br>
              Try: <code style="color:rgba(255,255,255,0.5)">npx serve .</code> or VS Code Live Server
            </div>
          </div>`;
      }
      return; // Stop here — don't redirect to login, just show the message
    }

    // ── Timeout safety net (for slow networks or file:// quirks) ──
    const timeout = setTimeout(() => {
      // If Firebase didn't respond in 8s, redirect to login with a message
      sessionStorage.setItem('omax_login_msg', 'Connection timeout. Please try again.');
      this._goLogin();
    }, 8000);

    // ── Normal auth flow ──
    auth.onAuthStateChanged((user) => {
      clearTimeout(timeout); // Firebase responded — cancel timeout

      if (!user) {
        this._goLogin('Please sign in to access the dashboard.');
        return;
      }

      const email = user.email.toLowerCase().trim();
      const allowed = ALLOWED_EMAILS.map(e => e.toLowerCase());

      if (!allowed.includes(email)) {
        auth.signOut().then(() => this._goLogin('🚫 Access denied. This account is not authorized.'));
        return;
      }

      // ── Auth OK ──
      this.currentUser = user;

      // Hide loading screen, show content
      if (loadingEl) {
        loadingEl.style.opacity = '0';
        loadingEl.style.transition = 'opacity 0.3s ease';
        setTimeout(() => { loadingEl.style.display = 'none'; }, 320);
      }

      // Fire the page's ready callback
      if (typeof onReady === 'function') onReady(user);
    });
  },

  async logout() {
    await auth.signOut();
    this._goLogin();
  },

  _goLogin(msg) {
    if (msg) sessionStorage.setItem('omax_login_msg', msg);
    const inPages = window.location.pathname.includes('/pages/') ||
                    window.location.href.includes('/pages/');
    window.location.href = inPages ? '../login.html' : 'login.html';
  }
};

window.AuthGuard = AuthGuard;
