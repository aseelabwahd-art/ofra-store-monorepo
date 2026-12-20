const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');

test('footer preview shows active policies, distinct channels and newsletter settings', () => {
  const button = {style:{}};
  const box = {style:{}, querySelector:()=>button};
  const fields = {
    footerLivePreview:box, s_store_name_ar:{value:'Sample'},
    s_contact_email:{value:'support@example.com'}, soc_instagram:{value:'instagram.com/shop'},
    ofra_subscribe:{value:'Updates'}, s_ctrl_subscribe_bg:{value:'#123456'}
  };
  const ctx = vm.createContext({URL, escapeHtml:String, document:{getElementById:id=>fields[id]}});
  vm.runInContext(read('admin/js/settings.js'),ctx);
  vm.runInContext(`
    allPolicies = [{title_ar:'Returns'}, {title_ar:'Private',show_in_footer:false}];
    customerChannels = [
      {type:'phone',label:'Support',value:'1234'},
      {type:'phone',label:'Duplicate',value:'12 34'},
      {type:'phone',label:'Sales',value:'4321'}
    ];
    renderFooterPreview();
  `,ctx);
  assert.match(box.innerHTML,/Returns[\s\S]*Support[\s\S]*Sales[\s\S]*mailto:support@example.com[\s\S]*Instagram[\s\S]*Updates[\s\S]*© Sample/);
  assert.doesNotMatch(box.innerHTML,/Private|Duplicate/);
  assert.equal(button.style.backgroundColor,'#123456');
});

test('appearance settings preserve false flags, independent directions and other preferences', () => {
  const fields = {};
  const context = vm.createContext({document:{getElementById:id=>fields[id]}});
  vm.runInContext(read('admin/js/settings.js'),context);
  const defaults = vm.runInContext('appearanceDefaults',context);
  const html=read('admin/index.html');
  for (const [key,value] of Object.entries(defaults)) {
    assert.equal(html.split('id="ofra_'+key+'"').length,2,key);
    fields['ofra_'+key]={value:String(value)};
  }
  fields.ofra_brand_visible.value='false';
  fields.ofra_brand_direction.value='ltr';
  fields.ofra_brand_mode.value='marquee';
  fields.ofra_category_heading.value='الأقسام الرئيسية';
  fields.ofra_category_mode.value='grid';
  const saved=context.readAppearance({existing:123});
  assert.equal(saved.brand_visible,false);
  assert.equal(saved.brand_direction,'ltr');
  assert.equal(saved.category_direction,'rtl');
  assert.equal(saved.category_heading,'الأقسام الرئيسية');
  assert.equal(saved.category_visible,true);
  assert.equal(saved.brand_mode,'marquee');
  assert.equal(saved.category_mode,'grid');
  assert.equal(saved.existing,123);
  fields.ofra_category_bg.value='wrong';
  assert.throws(()=>context.readAppearance({}),/RRGGBB/);
});

test('brand changes only touch brand_id and use a previous-value guard',async()=>{
  const code=read('admin/js/banners-brands.js');
  const calls=[];
  const setLink=vm.runInNewContext(code.slice(code.indexOf('async function setBrandLink'),code.indexOf('window.manageBrandProducts ='))+'\nsetBrandLink',
    {window:{sbReq:async(...args)=>{calls.push(args);return {data:calls.length===3 ? [] : [{}]}}}});
  await setLink('a','b',true);
  await setLink('a','b',false);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.map(call=>call.slice(0,3)))),[
    ['products?id=eq.a&brand_id=is.null','PATCH',{brand_id:'b'}],
    ['products?id=eq.a&brand_id=eq.b','PATCH',{brand_id:null}]
  ]);
  await assert.rejects(setLink('a','b',false),/تغيّر/);
});

test('section editor saves visibility, multi-links, display and limit',async()=>{
  const fields={};
  for(const id of read('admin/index.html').matchAll(/id="(hs_[^"]+)"/g)){
    fields[id[1]]={value:'',checked:true,selectedOptions:[],classList:{toggle(){}},
      replaceChildren(){this.selectedOptions=[]},add(option){if(option.selected)this.selectedOptions.push(option)}};
  }
  const doc={readyState:'loading',addEventListener(){},getElementById:id=>fields[id]};
  const window={showToast(){},state:{categories:[{id:'c'}],brands:[{id:'b'}],sections:[]}};
  function Option(name,value,initial,selected){Object.assign(this,{name,value,selected})}
  vm.runInNewContext(read('admin/js/sections-categories-fix.js'),{document:doc,window,console,Option});
  let written;
  window.sbReq=async(path,method,body)=>{written={path,method,body};return {data:[body]}};
  window.loadHomeSections=async()=>{};
  window.editHomeSection({id:'s',title_ar:'العناية',category_ids:['c','c2'],brand_ids:['b'],items_limit:12,display_mode:'horizontal'});
  fields.hs_show_banner.checked=false;
  fields.hs_show_brands.checked=false;
  await window.saveHomeSection();
  assert.equal(written.method,'PATCH');
  assert.equal(written.body.show_banner,false);
  assert.equal(written.body.show_brands_bar,false);
  assert.deepEqual(Array.from(written.body.category_ids),['c','c2']);
  assert.deepEqual(Array.from(written.body.brand_ids),['b']);
  assert.equal(written.body.items_limit,12);
  assert.equal(written.body.display_mode,'horizontal');
});

test('writes coalesce to one local and remote invalidation; GET does not trigger one',async()=>{
  const calls=[],events=[];
  const url='https://catalog.test';
  const window={};
  const ctx={window,URL,SB_URL:url,SB_KEY:'sb_publishable_test',location:{href:url},console,
    fetch:async(url,options)=>{calls.push({url,options});return {ok:true,status:200}},
    setTimeout, clearTimeout, BroadcastChannel:class {postMessage(text){events.push(text)} close(){}}};
  window.BroadcastChannel=ctx.BroadcastChannel;
  vm.runInNewContext(read('admin/js/store-network.js'),ctx);
  await window.ofraRequest(url+'/rest/v1/brands');
  await window.ofraRequest(url+'/rest/v1/products',{method:'PATCH'});
  await window.ofraRequest(url+'/rest/v1/home_sections',{method:'PATCH'});
  await new Promise(r=>setTimeout(r,450));
  assert.deepEqual(events,['changed']);
  assert.equal(calls.length,4);
  assert.equal(calls[3].url,url+'/realtime/v1/api/broadcast');
  assert.deepEqual(JSON.parse(calls[3].options.body).messages,[{topic:'ofra-store-updates',event:'changed',payload:{}}]);
});

test('category save verifies the returned row, protects sibling settings and rejects zero writes',async()=>{
  const fields={},messages=[],writes=[];
  const context=vm.createContext({document:{getElementById:id=>fields[id]},console:{error(){}},
    showToast:m=>messages.push(m),sbReq:async(path,method,body)=>{
      if(!method)return {data:[{updated_at:'t',social_links:{other:true,__storefront:{brands:{visible:false}}}}]};
      writes.push({path,method,body});
      return {data:writes.length===1?[body]:[]};
    }});
  vm.runInContext(read('admin/js/settings.js')+'\nloadedSettingsId=7;',context);
  for(const [key,value] of Object.entries(vm.runInContext('appearanceDefaults',context)))fields['ofra_'+key]={value:String(value)};
  fields.ofra_category_mode.value='grid';
  await context.saveContainer('category',{});
  assert.equal(writes[0].path,'store_settings?id=eq.7&updated_at=eq.t');
  assert.equal(writes[0].method,'PATCH');
  const settings=writes[0].body.social_links;
  assert.equal(settings.other,true);
  assert.equal(settings.__storefront.brands.visible,false);
  assert.equal(settings.__storefront.categories.display_mode,'grid');
  await context.saveContainer('category',{});
  assert.match(messages.at(-1),/لم يتم تأكيد/);
});

test('Arabic layouts, false flags and slide direction survive hydration',()=>{
  const ctx=vm.createContext({});
  vm.runInContext(read('admin/js/settings.js'),ctx);
  const saved=ctx.normalizedAppearance({categories:{slide_mode:'تمرير تلقائي',slide_direction:'ltr',visible:false},brands:{display_mode:'شبكية'}});
  assert.equal(saved.category_mode,'marquee');
  assert.equal(saved.category_direction,'ltr');
  assert.equal(saved.category_visible,false);
  assert.equal(saved.brand_mode,'grid');
});
