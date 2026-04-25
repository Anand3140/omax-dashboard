// ============================================
// UTILS — Omax Automation
// ============================================

const Utils = {
  formatCurrency(amount) {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency', currency: 'INR', maximumFractionDigits: 0
    }).format(amount || 0);
  },
  formatDate(dateStr) {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric'
    });
  },
  daysBetween(d1, d2) {
    return Math.ceil((new Date(d2) - new Date(d1)) / (1000 * 60 * 60 * 24));
  },
  daysRemaining(expiryDate) {
    return this.daysBetween(new Date().toISOString().split('T')[0], expiryDate);
  },
  today() {
    return new Date().toISOString().split('T')[0];
  },

  // Simple Interest: P × R × T / 100, T in years
  calcInterest(principal, ratePercent, startDate) {
    if (!principal || !ratePercent || !startDate) return 0;
    const days = this.daysBetween(startDate, this.today());
    if (days <= 0) return 0;
    const years = days / 365;
    return (principal * ratePercent * years) / 100;
  },

  toast(message, type = 'success') {
    const ex = document.querySelector('.omax-toast');
    if (ex) ex.remove();
    const t = document.createElement('div');
    t.className = `omax-toast omax-toast--${type}`;
    const icons = { success: '✓', error: '✕', info: 'ℹ' };
    t.innerHTML = `<span class="toast-icon">${icons[type] || '·'}</span><span>${message}</span>`;
    document.body.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => {
      t.classList.remove('show');
      setTimeout(() => t.remove(), 300);
    }, 3500);
  },

  confirm(message) { return window.confirm(message); },
  truncate(str, n = 28) { return str && str.length > n ? str.substr(0, n - 1) + '…' : (str || ''); },

  badge(status, label) {
    const map = {
      paid: 'badge--green', active: 'badge--green',
      partial: 'badge--yellow', expiring: 'badge--yellow',
      pending: 'badge--red', expired: 'badge--red'
    };
    return `<span class="badge ${map[status] || 'badge--blue'}">${label || status}</span>`;
  },

  sumBy(arr, keyOrFn) {
    return (arr || []).reduce((acc, item) => {
      const v = typeof keyOrFn === 'function' ? keyOrFn(item) : item[keyOrFn];
      return acc + (parseFloat(v) || 0);
    }, 0);
  },

  debounce(fn, delay = 300) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
  }
};

// Global modal helpers
function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

// Close modal on overlay click
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('open');
  }
});

window.Utils = Utils;
window.openModal = openModal;
window.closeModal = closeModal;

// Standalone interest helper for dashboard
window.calcInterest = (principal, rate, date) => Utils.calcInterest(principal, rate, date);
