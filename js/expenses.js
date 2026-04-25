// js/expenses.js
// =============================================
// OMAX AUTOMATION — Expenses & Raw Materials Logic
// =============================================

import { liveCollection, addRecord, updateRecord, deleteRecord, fetchAll } from '../js/firebase.js';
import { formatINR, formatDate, toast, openModal, closeModal, initSidebar, confirmAction, todayISO } from '../js/utils.js';

let expenses = [], loans = [];

document.addEventListener('DOMContentLoaded', () => {
  initSidebar();
  bindEvents();
  liveCollection('expenses', (data) => {
    expenses = data;
    renderExpenses();
    updateSummary();
  });
  fetchAll('loans').then(data => {
    loans = data;
    populateLoanDropdown();
  });
});

function bindEvents() {
  document.getElementById('addExpenseBtn')?.addEventListener('click', () => {
    document.getElementById('expForm')?.reset();
    document.getElementById('expId').value = '';
    document.getElementById('expModalTitle').textContent = 'Add Expense';
    document.getElementById('expDate').value = todayISO();
    openModal('expModal');
  });

  document.getElementById('expModalClose')?.addEventListener('click', () => closeModal('expModal'));
  document.getElementById('cancelExp')?.addEventListener('click', () => closeModal('expModal'));

  document.getElementById('expForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await saveExpense();
  });

  document.getElementById('searchExp')?.addEventListener('input', (e) => {
    renderExpenses(e.target.value.toLowerCase());
  });

  document.getElementById('filterCategory')?.addEventListener('change', (e) => {
    renderExpenses('', e.target.value);
  });

  // Auto-calculate total cost
  ['expQty','expPrice'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', autoCalcTotal);
  });
}

function autoCalcTotal() {
  const qty = parseFloat(document.getElementById('expQty')?.value) || 0;
  const price = parseFloat(document.getElementById('expPrice')?.value) || 0;
  const totalEl = document.getElementById('expTotal');
  if (totalEl) totalEl.value = (qty * price).toFixed(2);
}

function populateLoanDropdown() {
  const sel = document.getElementById('expLoan');
  if (!sel) return;
  sel.innerHTML = '<option value="">— No linked loan —</option>' +
    loans.map(l => `<option value="${l.id}">${escHTML(l.source)} (${formatINR(l.amount)})</option>`).join('');
}

async function saveExpense() {
  const id = document.getElementById('expId').value;
  const qty = parseFloat(document.getElementById('expQty').value) || 0;
  const price = parseFloat(document.getElementById('expPrice').value) || 0;
  const data = {
    itemName: document.getElementById('expName').value.trim(),
    supplier: document.getElementById('expSupplier').value.trim(),
    category: document.getElementById('expCategory').value,
    quantity: qty,
    pricePerUnit: price,
    totalCost: parseFloat(document.getElementById('expTotal').value) || (qty * price),
    date: document.getElementById('expDate').value,
    linkedLoan: document.getElementById('expLoan').value || null,
    notes: document.getElementById('expNotes').value.trim()
  };

  if (!data.itemName || !data.totalCost) { toast('Item name and cost are required', 'error'); return; }

  try {
    if (id) {
      await updateRecord('expenses', id, data);
      toast('Expense updated');
    } else {
      await addRecord('expenses', data);
      toast('Expense added');
    }
    closeModal('expModal');
  } catch (err) {
    toast('Error: ' + err.message, 'error');
  }
}

function renderExpenses(search = '', catFilter = '') {
  const tbody = document.getElementById('expTable');
  if (!tbody) return;

  let filtered = expenses;
  if (search) filtered = filtered.filter(e => e.itemName?.toLowerCase().includes(search) || e.supplier?.toLowerCase().includes(search));
  if (catFilter) filtered = filtered.filter(e => e.category === catFilter);

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center" style="padding:32px;color:var(--text-muted)">No expenses found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(exp => {
    const linkedLoan = exp.linkedLoan ? loans.find(l => l.id === exp.linkedLoan) : null;
    return `
      <tr>
        <td><strong>${escHTML(exp.itemName)}</strong></td>
        <td>${escHTML(exp.supplier || '—')}</td>
        <td><span class="badge badge-blue">${escHTML(exp.category || 'General')}</span></td>
        <td class="mono">${exp.quantity || 0}</td>
        <td class="mono">${formatINR(exp.pricePerUnit)}</td>
        <td class="mono"><strong>${formatINR(exp.totalCost)}</strong></td>
        <td class="mono">${formatDate(exp.date)}</td>
        <td>
          <div class="table-actions">
            <button class="btn btn-sm btn-secondary" onclick="editExpense('${exp.id}')">Edit</button>
            <button class="btn btn-sm btn-danger" onclick="deleteExpense('${exp.id}')">✕</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function updateSummary() {
  const total = expenses.reduce((s, e) => s + Number(e.totalCost || 0), 0);
  const byCategory = {};
  expenses.forEach(e => {
    const c = e.category || 'Other';
    byCategory[c] = (byCategory[c] || 0) + Number(e.totalCost || 0);
  });

  setText('exp-total', formatINR(total));
  setText('exp-count', expenses.length + ' item' + (expenses.length !== 1 ? 's' : ''));

  // Top category
  const topCat = Object.entries(byCategory).sort((a,b) => b[1]-a[1])[0];
  setText('exp-top-cat', topCat ? `${topCat[0]}: ${formatINR(topCat[1])}` : '—');
  setText('exp-this-month', formatINR(
    expenses.filter(e => {
      const d = new Date(e.date || e.createdAt);
      const now = new Date();
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).reduce((s,e) => s + Number(e.totalCost||0), 0)
  ));
}

window.editExpense = function(id) {
  const exp = expenses.find(e => e.id === id);
  if (!exp) return;
  document.getElementById('expId').value = id;
  document.getElementById('expName').value = exp.itemName || '';
  document.getElementById('expSupplier').value = exp.supplier || '';
  document.getElementById('expCategory').value = exp.category || 'Materials';
  document.getElementById('expQty').value = exp.quantity || '';
  document.getElementById('expPrice').value = exp.pricePerUnit || '';
  document.getElementById('expTotal').value = exp.totalCost || '';
  document.getElementById('expDate').value = exp.date || '';
  document.getElementById('expLoan').value = exp.linkedLoan || '';
  document.getElementById('expNotes').value = exp.notes || '';
  document.getElementById('expModalTitle').textContent = 'Edit Expense';
  openModal('expModal');
};

window.deleteExpense = async function(id) {
  if (!confirmAction('Delete this expense entry?')) return;
  try {
    await deleteRecord('expenses', id);
    toast('Expense deleted');
  } catch (err) {
    toast('Error: ' + err.message, 'error');
  }
};

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function escHTML(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
