// ============================================
// LOAN MODULE — Omax Automation v3
// FIXED: Monthly interest formula
//   Monthly Interest = (Principal × Rate%) / 100
//   Total Interest   = Monthly Interest × Months elapsed
// ============================================

const LoanModule = {
  loans: [],

  init() {
    DB.listen('loans', (data) => {
      this.loans = data;
      this.render();
      this.updateSummary();
    });
    const form = document.getElementById('loanForm');
    if (form) form.addEventListener('submit', e => { e.preventDefault(); this.addLoan(); });
    const payForm = document.getElementById('paymentForm');
    if (payForm) payForm.addEventListener('submit', e => { e.preventDefault(); this.recordPayment(); });
  },

  // ── INTEREST CALCULATION (Monthly basis) ──
  // Monthly Interest = (Principal × Rate) / 100
  // Months elapsed   = days / 30.44  (average days per month)
  // Total Interest   = Monthly × Months
  calcMonthlyInterest(loan) {
    if (!loan.interestRate || !loan.amount) return 0;
    return (loan.amount * loan.interestRate) / 100;
  },

  calcMonthsElapsed(startDate) {
    if (!startDate) return 0;
    const days = Utils.daysBetween(startDate, Utils.today());
    return Math.max(0, days / 30.4375); // average days per month
  },

  calcTotalInterest(loan) {
    if (!loan.interestRate || !loan.dateTaken) return 0;
    const monthly = this.calcMonthlyInterest(loan);
    const months = this.calcMonthsElapsed(loan.dateTaken);
    return monthly * months;
  },

  totalPayable(loan) {
    return (loan.amount || 0) + this.calcTotalInterest(loan);
  },

  async addLoan() {
    const data = {
      source: document.getElementById('loanSource').value.trim(),
      amount: parseFloat(document.getElementById('loanAmount').value),
      dateTaken: document.getElementById('loanDate').value,
      interestRate: parseFloat(document.getElementById('loanInterest').value) || 0,
      notes: document.getElementById('loanNotes').value.trim(),
      paid: 0,
      status: 'pending'
    };
    if (!data.source || !data.amount || !data.dateTaken) {
      Utils.toast('Please fill all required fields', 'error'); return;
    }
    try {
      await DB.add('loans', data);
      Utils.toast('Loan added successfully');
      closeModal('loanModal');
      document.getElementById('loanForm').reset();
    } catch (e) { Utils.toast('Failed: ' + e.message, 'error'); }
  },

  async recordPayment() {
    const id = document.getElementById('payLoanId').value;
    const amount = parseFloat(document.getElementById('payAmount').value);
    const loan = this.loans.find(l => l.id === id);
    if (!loan || !amount || amount <= 0) {
      Utils.toast('Enter a valid payment amount', 'error'); return;
    }
    const newPaid = (loan.paid || 0) + amount;
    const totalOwed = this.totalPayable(loan);
    const status = newPaid >= totalOwed ? 'paid' : newPaid > 0 ? 'partial' : 'pending';
    try {
      await DB.update('loans', id, { paid: newPaid, status });
      Utils.toast('Payment recorded');
      closeModal('paymentModal');
      document.getElementById('paymentForm').reset();
    } catch (e) { Utils.toast('Failed: ' + e.message, 'error'); }
  },

  async deleteLoan(id) {
    if (!Utils.confirm('Delete this loan record? This cannot be undone.')) return;
    try {
      await DB.delete('loans', id);
      Utils.toast('Loan deleted');
    } catch (e) { Utils.toast('Failed: ' + e.message, 'error'); }
  },

  openPayModal(id) {
    const loan = this.loans.find(l => l.id === id);
    if (!loan) return;

    const monthly = this.calcMonthlyInterest(loan);
    const months = this.calcMonthsElapsed(loan.dateTaken);
    const totalInterest = this.calcTotalInterest(loan);
    const totalOwed = this.totalPayable(loan);
    const remaining = Math.max(0, totalOwed - (loan.paid || 0));

    document.getElementById('payLoanId').value = id;
    document.getElementById('payLoanName').textContent = loan.source;
    document.getElementById('payLoanDetails').innerHTML = `
      <div class="interest-grid">
        <div class="interest-item">
          <div class="i-label">Principal</div>
          <div class="i-val">${Utils.formatCurrency(loan.amount)}</div>
        </div>
        <div class="interest-item">
          <div class="i-label">Monthly Interest (${loan.interestRate}%)</div>
          <div class="i-val text-warning">${Utils.formatCurrency(monthly)}/mo</div>
        </div>
        <div class="interest-item">
          <div class="i-label">Months elapsed</div>
          <div class="i-val">${months.toFixed(1)} months</div>
        </div>
        <div class="interest-item">
          <div class="i-label">Total Interest accrued</div>
          <div class="i-val text-warning">${Utils.formatCurrency(totalInterest)}</div>
        </div>
        <div class="interest-item">
          <div class="i-label">Total Payable</div>
          <div class="i-val"><strong>${Utils.formatCurrency(totalOwed)}</strong></div>
        </div>
        <div class="interest-item">
          <div class="i-label">Already Paid</div>
          <div class="i-val text-success">${Utils.formatCurrency(loan.paid || 0)}</div>
        </div>
      </div>
      <div style="margin-top:10px;padding:10px 12px;background:rgba(239,68,68,0.08);border-radius:8px;font-weight:700;font-size:0.95rem">
        Remaining: <span class="text-danger">${Utils.formatCurrency(remaining)}</span>
      </div>`;
    openModal('paymentModal');
  },

  updateSummary() {
    let totalBorrowed = 0, totalPaid = 0, totalInterest = 0, totalPayable = 0;
    this.loans.forEach(l => {
      const interest = this.calcTotalInterest(l);
      totalBorrowed += l.amount || 0;
      totalPaid += l.paid || 0;
      totalInterest += interest;
      totalPayable += (l.amount || 0) + interest;
    });
    const outstanding = Math.max(0, totalPayable - totalPaid);

    const el = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    el('loanTotal', Utils.formatCurrency(totalBorrowed));
    el('loanPaid', Utils.formatCurrency(totalPaid));
    el('loanRemaining', Utils.formatCurrency(outstanding));
    el('loanInterestTotal', Utils.formatCurrency(totalInterest));
    el('loanCount', this.loans.length);
    const badge = document.getElementById('loanCountBadge');
    if (badge) badge.textContent = this.loans.length;
  },

  render() {
    const tbody = document.getElementById('loanTableBody');
    if (!tbody) return;

    if (!this.loans.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="empty-state">
        <span class="empty-state-icon">💰</span>No loans recorded yet
      </td></tr>`;
      return;
    }

    const order = { pending: 0, partial: 1, paid: 2 };
    const sorted = [...this.loans].sort((a, b) => (order[a.status] || 0) - (order[b.status] || 0));

    tbody.innerHTML = sorted.map(loan => {
      const monthly = this.calcMonthlyInterest(loan);
      const months = this.calcMonthsElapsed(loan.dateTaken);
      const totalInterest = this.calcTotalInterest(loan);
      const totalOwed = this.totalPayable(loan);
      const remaining = Math.max(0, totalOwed - (loan.paid || 0));
      const pct = totalOwed > 0 ? Math.min(100, Math.round(((loan.paid || 0) / totalOwed) * 100)) : 0;

      return `
        <tr data-status="${loan.status}">
          <td>
            <strong>${loan.source}</strong>
            <br><small class="text-muted">${Utils.formatDate(loan.dateTaken)} · ${months.toFixed(1)} mo ago</small>
            ${loan.notes ? `<br><small class="text-muted">${loan.notes}</small>` : ''}
          </td>
          <td>${Utils.formatCurrency(loan.amount)}</td>
          <td>${loan.interestRate ? loan.interestRate + '%/mo' : '—'}</td>
          <td>
            <span class="text-muted" style="font-size:0.78rem">${Utils.formatCurrency(monthly)}/mo</span><br>
            <strong class="text-warning">${Utils.formatCurrency(totalInterest)}</strong>
            <br><small class="text-muted">${months.toFixed(1)} months</small>
          </td>
          <td><strong>${Utils.formatCurrency(totalOwed)}</strong></td>
          <td class="text-success">${Utils.formatCurrency(loan.paid || 0)}</td>
          <td>
            <strong class="${remaining > 0 ? 'text-danger' : 'text-success'}">${Utils.formatCurrency(remaining)}</strong>
            <div class="progress-bar">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>
            <small class="text-muted">${pct}% paid</small>
          </td>
          <td>${Utils.badge(loan.status)}</td>
          <td class="actions">
            ${loan.status !== 'paid'
              ? `<button class="btn btn-sm btn-primary" onclick="LoanModule.openPayModal('${loan.id}')">Pay</button>`
              : ''}
            <button class="btn btn-sm btn-danger" onclick="LoanModule.deleteLoan('${loan.id}')">Delete</button>
          </td>
        </tr>`;
    }).join('');
  }
};

window.LoanModule = LoanModule;
