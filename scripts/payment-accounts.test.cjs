const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

test('legacy and multiple accounts survive edits and reload', () => {
    const ctx = { window:{}, document:{getElementById:()=>null} };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../admin/js/payments.js'),'utf8'),ctx);
    ctx.hydratePaymentAccounts([{name:'Bank',account_number:'0012',holder:'Store',logo:'logo.png'},
        {name:'Wallet',account_numbers:['11','22','33']}]);
    ctx.changePaymentRows(0);
    assert.throws(()=>ctx.getPaymentAccountsPayload(),/رقم/);
    Object.assign(ctx.window.state.paymentAccounts[0].accounts[1], {number:' 004 ',currency:'SAR',label:'A'});
    const saved = ctx.getPaymentAccountsPayload();
    assert.equal(saved[0].account,'0012');
    assert.equal(saved[0].accounts[1].currency,'SAR');
    assert.equal(saved[1].accounts.length,3);
    ctx.hydratePaymentAccounts(saved);
    ctx.changePaymentRows(0,0);
    const card = ctx.getPaymentAccountsPayload()[0];
    assert.equal(card.account_number,'004');
    assert.equal(card.accounts[0].label,'A');
    assert.equal(card.holder_name,'Store');
    assert.equal(card.logo_url,'logo.png');
});
