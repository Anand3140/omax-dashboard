# ⚡ Omax Automation Dashboard v2

A **secure, professional SaaS business dashboard** with Firebase Auth, interest calculations, and full mobile support.

---

## 🔐 Security Features

- **Whitelist-based login** — only approved emails can access
- **Firebase Auth** — Email/Password authentication
- **Auth Guard** — every page verifies session before loading data
- **Database rules** — only authenticated users can read/write
- **Auto-logout** — session expiry redirects to login automatically

### Allowed Emails (edit in `js/authGuard.js`)
```javascript
const ALLOWED_EMAILS = [
  'anandtech222@gmail.com',
  'kumaramansrivastava@gmail.com'
];
```

---

## 💰 Loan Interest Calculation

Formula used: **Simple Interest**
```
Interest = (Principal × Rate × Days) / (100 × 365)
```
- Updates automatically based on current date
- Shows: Interest till today, Total Payable, Remaining

---

## 🚀 Setup

### 1. Create Firebase Project
- [console.firebase.google.com](https://console.firebase.google.com)
- Enable **Realtime Database**
- Enable **Email/Password Authentication**
- Create user accounts for the allowed emails

### 2. Configure Firebase
Edit `js/firebase.js` — replace all `YOUR_*` values with your project's config.

### 3. Apply Database Security Rules
In Firebase Console → Realtime Database → Rules, paste:
```json
{
  "rules": {
    ".read": "auth != null",
    ".write": "auth != null"
  }
}
```
(Also saved in `firebase-rules.json`)

### 4. Create User Accounts
Firebase Console → Authentication → Users → Add user:
- `anandtech222@gmail.com` + password
- `kumaramansrivastava@gmail.com` + password

### 5. Deploy to GitHub Pages
```bash
git init && git add . && git commit -m "Omax Dashboard v2"
git remote add origin https://github.com/YOUR_USERNAME/omax-dashboard.git
git push -u origin main
```
Enable GitHub Pages: Settings → Pages → main branch / root

---

## 📁 File Structure
```
omax-dashboard/
├── index.html              Dashboard (protected)
├── login.html              Login page
├── css/styles.css          Full design system
├── js/
│   ├── firebase.js         Firebase config + DB helpers
│   ├── authGuard.js        🔐 Route protection system
│   ├── utils.js            Utilities + interest calc
│   ├── dashboard.js        KPIs + charts
│   ├── loan.js             Loan + interest module
│   ├── inventory.js        Inventory + sales
│   └── subscription.js     Subscription management
├── pages/
│   ├── loans.html          Loan management (protected)
│   ├── inventory.html      Inventory (protected)
│   ├── subscriptions.html  Subscriptions (protected)
│   └── expenses.html       Expenses (protected)
└── firebase-rules.json     DB security rules
```

---

## 📱 Mobile Support
- Bottom navigation bar on mobile
- Sheet-style modals on small screens
- Touch-friendly buttons (44px+ tap targets)
- No horizontal scroll
- Cards stack vertically

---
Built with Firebase + Chart.js + Vanilla JS · Omax Automation © 2025
