function switchTab(tabName, btnEl) {
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    const panel = document.getElementById('tab-' + tabName);
    if (panel) panel.classList.remove('hidden');
    if (btnEl) btnEl.classList.add('active');
}

function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => { el.style.display = 'none'; }, 3200);
}

function openReceiptModal(src) {
    if (!src) { showToast('لا يوجد إيصال مرفق لهذا الطلب'); return; }
    const modal = document.getElementById('receiptModal');
    const img = document.getElementById('receiptModalImg');
    if (!modal || !img) return;
    img.src = src;
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
}

function closeReceiptModal() {
    const modal = document.getElementById('receiptModal');
    const img = document.getElementById('receiptModalImg');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
    if (img) img.src = '';
}