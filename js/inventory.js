// ============================================
// INVENTORY MODULE — Omax Automation v3
// FIXED: sold count derived from sales only
//        stock = manufactured - sold (always)
//        profit = sales-derived only
// ============================================

const InventoryModule = {
  items: [],
  sales: [],

  init() {
    // Listen to both; re-render whenever either changes
    DB.listen('inventory', (data) => {
      this.items = data;
      this.render();
      this.updateSummary();
      this.populateDeviceSelect();
    });

    DB.listen('sales', (data) => {
      this.sales = data;
      // Recalculate sold counts from actual sales, then re-render
      this.syncSoldCounts();
      this.renderSales();
    });

    const form = document.getElementById('inventoryForm');
    if (form) form.addEventListener('submit', e => { e.preventDefault(); this.addItem(); });

    const saleForm = document.getElementById('saleForm');
    if (saleForm) saleForm.addEventListener('submit', e => { e.preventDefault(); this.addSale(); });
  },

  // ── KEY FIX: compute sold per item purely from sales records ──
  getSoldForItem(itemId) {
    return this.sales
      .filter(s => s.itemId === itemId)
      .reduce((sum, s) => sum + (parseInt(s.quantity) || 0), 0);
  },

  getProfitForItem(itemId) {
    return this.sales
      .filter(s => s.itemId === itemId)
      .reduce((sum, s) => sum + (parseFloat(s.profit) || 0), 0);
  },

  // After sales load, patch Firebase `sold` field to match reality
  // This heals any stale/wrong values silently in the background
  async syncSoldCounts() {
    if (!this.items.length) return;
    for (const item of this.items) {
      const realSold = this.getSoldForItem(item.id);
      if ((item.sold || 0) !== realSold) {
        try {
          await DB.update('inventory', item.id, { sold: realSold });
        } catch (_) { /* silent — will retry on next listen */ }
      }
    }
    this.render();
    this.updateSummary();
  },

  populateDeviceSelect() {
    const sel = document.getElementById('saleDevice');
    if (!sel) return;
    const inStock = this.items.filter(i => {
      const sold = this.getSoldForItem(i.id);
      return (i.quantity - sold) > 0;
    });
    sel.innerHTML = '<option value="">Select device…</option>' +
      inStock.map(i => {
        const sold = this.getSoldForItem(i.id);
        const avail = i.quantity - sold;
        return `<option value="${i.id}">${i.name} (${avail} available)</option>`;
      }).join('');
  },

  async addItem() {
    const name = document.getElementById('itemName').value.trim();
    const costPerUnit = parseFloat(document.getElementById('itemCost').value);
    const sellingPrice = parseFloat(document.getElementById('itemSellPrice').value);
    const quantity = parseInt(document.getElementById('itemQty').value);
    const category = document.getElementById('itemCategory').value;

    if (!name || !costPerUnit || !sellingPrice || !quantity) {
      Utils.toast('Please fill all required fields', 'error'); return;
    }
    if (sellingPrice < costPerUnit) {
      Utils.toast('⚠ Selling price is less than cost price!', 'error'); return;
    }

    try {
      await DB.add('inventory', { name, costPerUnit, sellingPrice, quantity, sold: 0, category });
      Utils.toast('Item added to inventory');
      closeModal('inventoryModal');
      document.getElementById('inventoryForm').reset();
    } catch (e) { Utils.toast('Failed: ' + e.message, 'error'); }
  },

  async addSale() {
    const itemId = document.getElementById('saleDevice').value;
    const qty = parseInt(document.getElementById('saleQty').value);
    const date = document.getElementById('saleDate').value;
    const customer = document.getElementById('saleCustomer').value.trim();

    if (!itemId) { Utils.toast('Please select a device', 'error'); return; }
    if (!qty || qty < 1) { Utils.toast('Quantity must be at least 1', 'error'); return; }
    if (!date) { Utils.toast('Please select a date', 'error'); return; }

    const item = this.items.find(i => i.id === itemId);
    if (!item) { Utils.toast('Device not found', 'error'); return; }

    // Always compute available from actual sales, not item.sold field
    const alreadySold = this.getSoldForItem(itemId);
    const available = item.quantity - alreadySold;

    if (qty > available) {
      Utils.toast(`Only ${available} unit${available !== 1 ? 's' : ''} available in stock`, 'error');
      return;
    }

    try {
      const revenue = qty * item.sellingPrice;
      const cost = qty * item.costPerUnit;
      const profit = revenue - cost;
      const newSold = alreadySold + qty;

      await DB.add('sales', {
        itemId,
        itemName: item.name,
        quantity: qty,
        revenue,
        cost,
        profit,
        date,
        customer
      });

      // Update inventory sold count to match
      await DB.update('inventory', itemId, { sold: newSold });

      Utils.toast(`Sale recorded! Profit: ${Utils.formatCurrency(profit)}`);
      closeModal('saleModal');
      document.getElementById('saleForm').reset();
      document.getElementById('saleDate').value = Utils.today();
    } catch (e) { Utils.toast('Failed: ' + e.message, 'error'); }
  },

  async deleteItem(id) {
    const hasSales = this.sales.some(s => s.itemId === id);
    if (hasSales) {
      if (!Utils.confirm('This item has sales records. Delete anyway? Sales history will remain.')) return;
    } else {
      if (!Utils.confirm('Delete this inventory item?')) return;
    }
    try {
      await DB.delete('inventory', id);
      Utils.toast('Item deleted');
    } catch (e) { Utils.toast('Failed: ' + e.message, 'error'); }
  },

  async deleteSale(id) {
    const sale = this.sales.find(s => s.id === id);
    if (!sale) return;
    if (!Utils.confirm(`Delete sale of ${sale.quantity} × ${sale.itemName}?`)) return;
    try {
      await DB.delete('sales', id);
      // sold count will auto-sync via syncSoldCounts on next listener fire
      Utils.toast('Sale deleted');
    } catch (e) { Utils.toast('Failed: ' + e.message, 'error'); }
  },

  updateSummary() {
    const totalItems = this.items.length;
    const totalMade = Utils.sumBy(this.items, 'quantity');
    const totalSold = this.items.reduce((acc, i) => acc + this.getSoldForItem(i.id), 0);
    const inStock = totalMade - totalSold;

    const el = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    el('invTotalItems', totalItems);
    el('invTotalStock', totalMade);
    el('invTotalSold', totalSold);
    el('invInStock', Math.max(0, inStock));
  },

  render() {
    const tbody = document.getElementById('inventoryTableBody');
    if (!tbody) return;

    if (!this.items.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="empty-state">
        <span class="empty-state-icon">📦</span>No inventory items yet. Add your first product →
      </td></tr>`;
      return;
    }

    tbody.innerHTML = this.items.map(item => {
      const sold = this.getSoldForItem(item.id);
      const stock = item.quantity - sold;
      const profit = this.getProfitForItem(item.id);
      const margin = item.sellingPrice - item.costPerUnit;
      const marginPct = item.costPerUnit > 0
        ? Math.round((margin / item.costPerUnit) * 100) : 0;
      const isLow = stock > 0 && stock <= 3;
      const isOut = stock <= 0;

      return `
        <tr class="${isLow ? 'row-warning' : ''} ${isOut ? 'row-danger' : ''}">
          <td>
            <strong>${item.name}</strong>
            <br><small class="text-muted">${item.category || '—'}</small>
          </td>
          <td>${Utils.formatCurrency(item.costPerUnit)}</td>
          <td>${Utils.formatCurrency(item.sellingPrice)}</td>
          <td>
            <span class="${margin >= 0 ? 'text-success' : 'text-danger'}">
              ${Utils.formatCurrency(margin)}
            </span>
            <small class="text-muted">(${marginPct}%)</small>
          </td>
          <td>${item.quantity}</td>
          <td>${sold}</td>
          <td>
            <strong class="${isOut ? 'text-danger' : isLow ? 'text-warning' : ''}">${Math.max(0, stock)}</strong>
            ${isLow && !isOut ? '<span class="badge badge--yellow" style="margin-left:4px">Low</span>' : ''}
            ${isOut ? '<span class="badge badge--red" style="margin-left:4px">Out</span>' : ''}
          </td>
          <td class="${profit > 0 ? 'text-success' : profit < 0 ? 'text-danger' : 'text-muted'}">
            <strong>${Utils.formatCurrency(profit)}</strong>
          </td>
          <td class="actions">
            <button class="btn btn-sm btn-danger" onclick="InventoryModule.deleteItem('${item.id}')">Delete</button>
          </td>
        </tr>`;
    }).join('');

    this.populateDeviceSelect();
  },

  renderSales() {
    const tbody = document.getElementById('salesTableBody');
    if (!tbody) return;

    if (!this.sales.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-state">
        <span class="empty-state-icon">📊</span>No sales recorded yet
      </td></tr>`;
      return;
    }

    const sorted = [...this.sales].sort((a, b) => new Date(b.date) - new Date(a.date));
    tbody.innerHTML = sorted.map(s => `
      <tr>
        <td>${Utils.formatDate(s.date)}</td>
        <td><strong>${s.itemName}</strong></td>
        <td>${s.customer || '—'}</td>
        <td>${s.quantity}</td>
        <td>${Utils.formatCurrency(s.revenue)}</td>
        <td>${Utils.formatCurrency(s.cost || 0)}</td>
        <td class="text-success"><strong>${Utils.formatCurrency(s.profit)}</strong></td>
      </tr>`).join('');
  }
};

window.InventoryModule = InventoryModule;
