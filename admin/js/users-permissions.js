// UI hints are short-lived. Each RPC independently checks the caller in Postgres.
(() => {
    'use strict';
    const el = id => document.getElementById(id);
    const loggedIn = () => !!window.OfraAdminAuth?.isLoggedIn();
    const roles = {owner:'المالك', manager:'مدير الفريق', operator:'موظف الطلبات', viewer:'مشاهد', custom:'مخصص'};
    const labels = {
        'orders.read':'عرض الطلبات', 'orders.create':'إنشاء طلب', 'orders.update':'تحديث الحالة',
        'orders.delete':'حذف من اللوحة', 'users.manage':'إدارة المستخدمين',
    };
    const states = {active:'نشط', pending:'بانتظار التفعيل', expired:'انتهت الدعوة', inactive:'البريد غير مطابق'};
    const editor = el('staffEditor');
    const field = name => editor.elements.namedItem(name);
    const message = text => { el('staffMessage').textContent = text; };
    const loginMessage = 'سجّل الدخول من أعلى اللوحة للمتابعة.';
    let generation = 0, identity = null, expires = 0, pending = null;
    let editing = null, busy = false, viewVersion = 0;
    const can = name => loggedIn() && !!identity?.permissions.includes(name);

    function hideCode() {
        el('staffCode').value = '';
        el('staffInvite').hidden = true;
    }

    function clearStaff() {
        el('staffManage').hidden = true;
        el('staffRows').replaceChildren();
        editor.reset();
        editing = null;
        hideCode();
    }

    function reset() {
        generation++;
        viewVersion++;
        pending = identity = null;
        expires = 0;
        clearStaff();
        el('staffAccept').reset();
        el('staffRegister').reset();
        el('staffLogin').hidden = loggedIn();
        el('staffJoin').hidden = loggedIn();
        el('staffRegister').hidden = loggedIn();
        el('staffAccept').hidden = !loggedIn();
        message(loggedIn() ? 'جارٍ التحقق من الصلاحيات…' : loginMessage);
        window.clearStaffOrders?.();
        if (loggedIn() && (window.__OFRA_ACTIVE_STD_TAB__ === 'users' || !el('tab-users').classList.contains('hidden'))) loadUsers();
    }

    async function rpc(name, args = {}) {
        if (!loggedIn()) throw new Error(loginMessage);
        const start = generation;
        try {
            const {data} = await sbReq('rpc/' + name, 'POST', args);
            if (generation !== start || !loggedIn()) throw new Error(loginMessage);
            return data;
        } catch (error) {
            if (generation !== start) throw new Error(loginMessage);
            const messages = {
                '23505':'هذا البريد أو الحساب مضاف بالفعل.',
                '22023':'تحقق من الحقول أو من صلاحية رمز الدعوة ومطابقة البريد.',
                '42501':'لا تملك صلاحية تنفيذ هذه العملية.',
                P0002:'لم يعد السجل متاحًا، حدّث القائمة.',
                PGRST202:'خدمة الصلاحيات غير مثبتة. يلزم تطبيق ملف SQL رقم 12.',
            };
            if ([401,403].includes(error.status) || error.code === '42501') {
                identity = null;
                clearStaff();
                window.clearStaffOrders?.();
            }
            throw new Error(messages[error.code] || (error.status === 401 ? loginMessage :
                'تعذر الاتصال بخدمة الصلاحيات. تحقق من الاتصال وأعد المحاولة.'));
        }
    }

    async function permissions(force = false) {
        if (!loggedIn()) throw new Error(loginMessage);
        if (pending) return pending;
        if (!force && identity && expires > Date.now()) return identity;
        const start = generation;
        const request = rpc('ofra_my_permissions').then(result => {
            if (start !== generation || !Array.isArray(result?.permissions)) throw new Error('تعذر التحقق من الصلاحيات.');
            identity = result;
            expires = Date.now() + 15000;
            if (!can('users.manage')) clearStaff();
            if (!can('orders.read')) window.clearStaffOrders?.();
            return identity;
        }).catch(error => {
            if (start === generation) {
                identity = null;
                clearStaff();
                window.clearStaffOrders?.();
            }
            throw error;
        }).finally(() => { if (pending === request) pending = null; });
        pending = request;
        return request;
    }

    async function requirePermission(name, force = false) {
        await permissions(force);
        if (!can(name)) throw new Error('لا تملك صلاحية ' + labels[name] + '.');
    }

    function renderGrants(selected = []) {
        const role = field('role').value;
        const box = el('staffGrants');
        box.querySelectorAll('label').forEach(node => node.remove());
        for (const [key, label] of Object.entries(labels)) {
            const wrap = document.createElement('label');
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.value = key;
            input.disabled = role !== 'custom' || key === 'orders.read' || key === 'users.manage';
            input.checked = key === 'orders.read' || role === 'manager' ||
                (role === 'operator' && ['orders.create','orders.update'].includes(key)) ||
                (role === 'custom' && key !== 'users.manage' && selected.includes(key));
            wrap.append(input, label);
            box.append(wrap);
        }
    }

    function edit(member = null) {
        editing = member?.id || null;
        field('email').readOnly = !!member;
        field('email').value = member?.email || '';
        field('role').replaceChildren();
        for (const role of ['viewer','operator','custom','manager']) {
            if (role !== 'manager' || identity.role === 'owner') field('role').add(new Option(roles[role],role));
        }
        field('role').value = member?.role || 'viewer';
        el('staffTitle').textContent = member ? 'تعديل الصلاحيات' : 'إضافة مستخدم';
        el('staffSave').textContent = member ? 'حفظ الصلاحيات' : 'إنشاء دعوة';
        el('staffCancel').hidden = !member;
        renderGrants(member?.permissions);
    }

    function renderRows(rows) {
        const body = el('staffRows');
        body.replaceChildren();
        for (const member of rows) {
            const row = body.insertRow();
            for (const value of [member.email, roles[member.role],
                member.permissions.map(p => labels[p]).join('، '), states[member.state]]) {
                row.insertCell().textContent = value;
            }
            const actions = row.insertCell();
            if (member.id === identity.id || member.role === 'owner' ||
                (member.role === 'manager' && identity.role !== 'owner')) {
                actions.textContent = member.id === identity.id ? 'حسابك' : 'محمي';
                continue;
            }
            const button = (label, style, handler) => {
                const btn = document.createElement('button');
                btn.className = 'btn ' + style;
                btn.textContent = label;
                btn.onclick = handler;
                actions.append(btn);
            };
            button('تعديل','btn-outline', () => { edit(member); field('role').focus(); });
            button('حذف','btn-danger', () => {
                if (confirm('إزالة ' + member.email + ' من فريق المتجر؟ سيبقى حساب العميل وطلباته.')) {
                    change({action:'remove', member_id:member.id});
                }
            });
        }
    }

    async function loadUsers(success = '') {
        const version = ++viewVersion;
        if (!loggedIn()) { reset(); return; }
        el('staffLogin').hidden = true;
        message('جارٍ تحميل الصلاحيات…');
        try {
            const me = await permissions(true);
            if (version !== viewVersion) return;
            el('staffJoin').hidden = !!me.role;
            el('staffRegister').hidden = true;
            el('staffAccept').hidden = !!me.role;
            if (!can('users.manage')) {
                message(me.role ? 'دورك الحالي — ' + roles[me.role] + '. إدارة الفريق متاحة للمالك والمدير.' :
                    'هذا الحساب غير مرتبط بالفريق. أدخل رمز الدعوة، أو راجع إعداد المالك في ملف SQL رقم 12.');
                return;
            }
            const rows = await rpc('ofra_staff_list');
            if (version !== viewVersion) return;
            if (!Array.isArray(rows)) throw new Error('تعذر قراءة قائمة المستخدمين.');
            renderRows(rows);
            edit();
            el('staffManage').hidden = false;
            message(success || 'عدد أعضاء الفريق والدعوات — ' + rows.length);
        } catch (error) {
            if (version === viewVersion) { clearStaff(); message(error.message); }
        }
    }

    async function run(task) {
        if (busy) return;
        busy = true;
        const buttons = document.querySelectorAll('#tab-users button');
        buttons.forEach(b => { b.disabled = true; });
        try { await task(); } catch (error) { message(error.message); }
        finally { busy = false; buttons.forEach(b => { b.disabled = false; }); }
    }

    function change(args) {
        return run(async () => {
            await requirePermission('users.manage', true);
            const saved = await rpc('ofra_staff_change', args);
            if (!saved?.ok) throw new Error('تعذر حفظ المستخدم.');
            hideCode();
            if (saved.invite) {
                el('staffCode').value = saved.invite;
                el('staffInvite').hidden = false;
            }
            await loadUsers(args.action === 'remove' ? 'تمت إزالة العضوية.' : 'تم الحفظ.');
        });
    }

    editor.onsubmit = event => {
        event.preventDefault();
        change({
            action:editing ? 'update' : 'add', member_id:editing,
            staff_email:field('email').value.trim(), staff_role:field('role').value,
            grants_list:Array.from(el('staffGrants').querySelectorAll('input:checked'), input => input.value),
        });
    };
    field('role').onchange = () => renderGrants();
    el('staffCancel').onclick = () => edit();
    el('staffHide').onclick = hideCode;
    el('staffSignIn').onclick = () => window.OfraAdminAuth.openDialog();
    el('staffRefresh').onclick = () => loadUsers();
    el('staffAccept').onsubmit = event => {
        event.preventDefault();
        const form = event.currentTarget;
        run(async () => {
            await rpc('ofra_staff_accept', {invite_code:form.elements.namedItem('code').value.trim()});
            form.reset();
            await loadUsers();
            if (can('orders.read')) await window.loadOrders();
        });
    };
    el('staffRegister').onsubmit = event => {
        event.preventDefault();
        const form = event.currentTarget;
        run(async () => {
            try {
                const active = await window.OfraAdminAuth.register(form.elements.namedItem('email').value, form.elements.namedItem('password').value);
                if (active) await loadUsers();
                else message('راجع بريدك للتأكيد. إذا كان لديك حساب بالفعل، سجّل الدخول أو استعد كلمة المرور.');
            } finally { form.elements.namedItem('password').value = ''; }
        });
    };
    window.OfraAccess = {reset, can, require:requirePermission, rpc, loadUsers};
})();
