// ============================================
// SUBSCRIPTION MODULE — Omax Automation
// ============================================

const SubModule = {
  subs: [],
  filterStatus: 'all',

  init() {
    DB.listen('subscriptions', (data) => {
      this.subs = data;
      this.render();
      this.updateSummary();
    });

    const form = document.getElementById('subForm');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); this.addSub(); });

    const filterBtns = document.querySelectorAll('[data-filter]');
    filterBtns.forEach(btn => btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      this.filterStatus = btn.dataset.filter;
      this.render();
    }));

    const search = document.getElementById('subSearch');
    if (search) search.addEventListener('input', Utils.debounce(() => this.render(), 300));
  },

  getStatus(sub) {
    const days = Utils.daysRemaining(sub.expiryDate);
    if (days < 0) return { status: 'expired', days, label: 'Expired' };
    if (days <= 30) return { status: 'expiring', days, label: `${days}d left` };
    return { status: 'active', days, label: `${days}d left` };
  },

  async addSub() {
    const data = {
      customerName: document.getElementById('subCustomer').value.trim(),
      deviceId: document.getElementById('subDeviceId').value.trim(),
      plan: document.getElementById('subPlan').value,
      startDate: document.getElementById('subStart').value,
      expiryDate: document.getElementById('subExpiry').value,
      amount: parseFloat(document.getElementById('subAmount').value) || 0,
      notes: document.getElementById('subNotes').value.trim()
    };

    if (!data.customerName || !data.deviceId || !data.startDate || !data.expiryDate) {
      Utils.toast('Fill all required fields', 'error'); return;
    }

    try {
      await DB.add('subscriptions', data);
      Utils.toast('Subscription added');
      closeModal('subModal');
      document.getElementById('subForm').reset();
    } catch (e) {
      Utils.toast('Failed: ' + e.message, 'error');
    }
  },

  async renewSub(id) {
    const sub = this.subs.find(s => s.id === id);
    if (!sub) return;
    const months = parseInt(prompt('Renew for how many months?', '12'));
    if (!months || isNaN(months)) return;
    const base = sub.expiryDate > Utils.today() ? sub.expiryDate : Utils.today();
    const newExpiry = new Date(base);
    newExpiry.setMonth(newExpiry.getMonth() + months);
    const newExpiryStr = newExpiry.toISOString().split('T')[0];
    await DB.update('subscriptions', id, { expiryDate: newExpiryStr });
    Utils.toast('Subscription renewed until ' + Utils.formatDate(newExpiryStr));
  },

  async deleteSub(id) {
    if (!Utils.confirm('Delete this subscription?')) return;
    await DB.delete('subscriptions', id);
    Utils.toast('Subscription deleted');
  },

  updateSummary() {
    let active = 0, expiring = 0, expired = 0, revenue = 0;
    this.subs.forEach(s => {
      const { status } = this.getStatus(s);
      if (status === 'active') active++;
      else if (status === 'expiring') { active++; expiring++; }
      else expired++;
      revenue += s.amount || 0;
    });
    const el = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
    el('subActive', active);
    el('subExpiring', expiring);
    el('subExpired', expired);
    el('subRevenue', Utils.formatCurrency(revenue));
  },

  render() {
    const tbody = document.getElementById('subTableBody');
    if (!tbody) return;

    const searchVal = (document.getElementById('subSearch')?.value || '').toLowerCase();

    let filtered = this.subs.filter(s => {
      const { status } = this.getStatus(s);
      const matchFilter = this.filterStatus === 'all' || status === this.filterStatus ||
        (this.filterStatus === 'expiring' && status === 'expiring');
      const matchSearch = !searchVal ||
        s.customerName.toLowerCase().includes(searchVal) ||
        s.deviceId.toLowerCase().includes(searchVal);
      return matchFilter && matchSearch;
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No subscriptions found</td></tr>`;
      return;
    }

    filtered.sort((a, b) => Utils.daysRemaining(a.expiryDate) - Utils.daysRemaining(b.expiryDate));

    tbody.innerHTML = filtered.map(sub => {
      const { status, days, label } = this.getStatus(sub);
      return `
        <tr class="${status === 'expiring' ? 'row-warning' : ''} ${status === 'expired' ? 'row-danger' : ''}">
          <td><strong>${sub.customerName}</strong></td>
          <td><code>${sub.deviceId}</code></td>
          <td>${sub.plan || '—'}</td>
          <td>${Utils.formatDate(sub.startDate)}</td>
          <td>${Utils.formatDate(sub.expiryDate)}</td>
          <td>
            ${Utils.badge(status)}
            <small class="text-muted">${label}</small>
          </td>
          <td class="actions">
            <button class="btn btn-sm btn-primary" onclick="SubModule.renewSub('${sub.id}')">Renew</button>
            <button class="btn btn-sm btn-danger" onclick="SubModule.deleteSub('${sub.id}')">Delete</button>
          </td>
        </tr>`;
    }).join('');
  }
};

window.SubModule = SubModule;
