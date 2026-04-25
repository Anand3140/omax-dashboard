// ============================================
// DASHBOARD MODULE — Omax Automation v3
// ============================================

const Dashboard = {
  charts: {},
  data: { loans: [], inventory: [], sales: [], subscriptions: [], expenses: [] },

  init() {
    const paths = ['loans', 'inventory', 'sales', 'subscriptions', 'expenses'];
    paths.forEach(p => {
      DB.listen(p, (data) => {
        this.data[p] = data;
        this.update();
      });
    });
  },

  update() {
    this.updateKPIs();
    this.renderProfitChart();
    this.renderExpenseChart();
    this.renderStockChart();
    this.renderRecentActivity();
  },

  // Compute sold count for an item purely from sales records
  getSoldForItem(itemId) {
    return this.data.sales
      .filter(s => s.itemId === itemId)
      .reduce((sum, s) => sum + (parseInt(s.quantity) || 0), 0);
  },

  // Monthly interest: (P × R) / 100 per month × months elapsed
  calcLoanInterest(loan) {
    if (!loan.interestRate || !loan.dateTaken || !loan.amount) return 0;
    const days = Utils.daysBetween(loan.dateTaken, Utils.today());
    const months = Math.max(0, days / 30.4375);
    const monthly = (loan.amount * loan.interestRate) / 100;
    return monthly * months;
  },

  updateKPIs() {
    const { loans, inventory, sales, subscriptions, expenses } = this.data;

    const totalSales   = Utils.sumBy(sales, 'revenue');
    const totalProfit  = Utils.sumBy(sales, 'profit');
    const totalExpenses = Utils.sumBy(expenses, 'totalCost');

    const loanRemaining = loans.reduce((acc, l) => {
      const interest = this.calcLoanInterest(l);
      return acc + Math.max(0, (l.amount || 0) + interest - (l.paid || 0));
    }, 0);

    const activeSubs = subscriptions.filter(s => Utils.daysRemaining(s.expiryDate) >= 0).length;

    // Stock = manufactured - actually sold (from sales records, not item.sold field)
    const inStock = inventory.reduce((acc, i) => {
      const sold = this.getSoldForItem(i.id);
      return acc + Math.max(0, (i.quantity || 0) - sold);
    }, 0);

    const el = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    el('kpiProfit', Utils.formatCurrency(totalProfit));
    el('kpiSales', Utils.formatCurrency(totalSales));
    el('kpiLoanRemaining', Utils.formatCurrency(loanRemaining));
    el('kpiExpenses', Utils.formatCurrency(totalExpenses));
    el('kpiSubs', activeSubs);
    el('kpiStock', inStock);
  },

  renderProfitChart() {
    const ctx = document.getElementById('profitChart');
    if (!ctx) return;

    const sales = [...this.data.sales].sort((a, b) => new Date(a.date) - new Date(b.date));
    const grouped = {};
    sales.forEach(s => {
      const month = (s.date || '').substr(0, 7) || 'Unknown';
      if (!grouped[month]) grouped[month] = { revenue: 0, profit: 0 };
      grouped[month].revenue += s.revenue || 0;
      grouped[month].profit  += s.profit  || 0;
    });

    const labels   = Object.keys(grouped).slice(-6);
    const revenues = labels.map(l => grouped[l].revenue);
    const profits  = labels.map(l => grouped[l].profit);

    if (this.charts.profit) this.charts.profit.destroy();
    this.charts.profit = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels.map(l => {
          const [y, m] = l.split('-');
          return new Date(y, m - 1).toLocaleString('en', { month: 'short', year: '2-digit' });
        }),
        datasets: [
          { label: 'Revenue', data: revenues, borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.08)', tension: 0.4, fill: true, pointRadius: 4 },
          { label: 'Profit',  data: profits,  borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.08)', tension: 0.4, fill: true, pointRadius: 4 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'top' } },
        scales: {
          y: { ticks: { callback: v => '₹' + (v >= 1000 ? (v/1000).toFixed(0)+'k' : v) }, grid: { color: 'rgba(0,0,0,0.04)' } },
          x: { grid: { display: false } }
        }
      }
    });
  },

  renderExpenseChart() {
    const ctx = document.getElementById('expenseChart');
    if (!ctx) return;

    const grouped = {};
    this.data.expenses.forEach(e => {
      const cat = e.category || 'Other';
      grouped[cat] = (grouped[cat] || 0) + (e.totalCost || 0);
    });

    const labels = Object.keys(grouped);
    const values = labels.map(l => grouped[l]);
    const colors = ['#f59e0b','#ef4444','#8b5cf6','#06b6d4','#ec4899','#10b981','#3b82f6'];

    if (this.charts.expense) this.charts.expense.destroy();
    this.charts.expense = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{ label: 'Expenses (₹)', data: values, backgroundColor: colors, borderRadius: 6, borderSkipped: false }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { ticks: { callback: v => '₹' + (v >= 1000 ? (v/1000).toFixed(0)+'k' : v) }, grid: { color: 'rgba(0,0,0,0.04)' } },
          x: { grid: { display: false } }
        }
      }
    });
  },

  renderStockChart() {
    const ctx = document.getElementById('stockChart');
    if (!ctx) return;

    const items = this.data.inventory.slice(0, 6);
    if (!items.length) return;

    const totalStock = items.reduce((acc, i) => acc + Math.max(0, (i.quantity || 0) - this.getSoldForItem(i.id)), 0);
    const totalSold  = items.reduce((acc, i) => acc + this.getSoldForItem(i.id), 0);

    if (this.charts.stock) this.charts.stock.destroy();
    this.charts.stock = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['In Stock', 'Sold'],
        datasets: [{
          data: [totalStock, totalSold],
          backgroundColor: ['#3b82f6', '#10b981'],
          borderWidth: 0,
          hoverOffset: 4
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { padding: 16 } } },
        cutout: '68%'
      }
    });
  },

  renderRecentActivity() {
    const el = document.getElementById('recentActivity');
    if (!el) return;

    const activities = [];
    this.data.sales.forEach(s => activities.push({
      icon: '📦', text: `Sale: ${s.itemName} × ${s.quantity}`,
      amount: s.revenue, date: s.date
    }));
    this.data.expenses.forEach(e => activities.push({
      icon: '💸', text: `Expense: ${e.itemName}`,
      amount: -(e.totalCost || 0), date: e.date
    }));

    activities.sort((a, b) => new Date(b.date) - new Date(a.date));
    const recent = activities.slice(0, 8);

    if (!recent.length) {
      el.innerHTML = '<p class="text-muted text-center" style="padding:20px 0">No recent activity</p>';
      return;
    }

    el.innerHTML = recent.map(a => `
      <div class="activity-item">
        <div class="activity-icon">${a.icon}</div>
        <div class="activity-info">
          <span class="activity-text">${a.text}</span>
          <span class="activity-date">${Utils.formatDate(a.date)}</span>
        </div>
        <span class="activity-amount ${a.amount >= 0 ? 'text-success' : 'text-danger'}">
          ${a.amount >= 0 ? '+' : ''}${Utils.formatCurrency(a.amount)}
        </span>
      </div>`).join('');
  }
};

window.Dashboard = Dashboard;
