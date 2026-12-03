const $=id=>document.getElementById(id); const notice=message=>{$('notice').textContent=message;};
async function api(path,method='GET',data){const options={method,headers:{},credentials:'same-origin'};if(data){options.headers['Content-Type']='application/json';options.body=JSON.stringify(data);} const r=await fetch('/api/v1/admin/'+path,options); const j=await r.json();if(!r.ok) throw new Error(j.error?.code||'Request failed');return j.data;}
function fields(form){return Object.fromEntries(new FormData(form));}
function replaceBrandOptions(brands){const selected=$('brands').value;if(selected&&!brands.some(b=>b.id===selected))return false;$('brands').replaceChildren();for(const b of brands){const o=document.createElement('option');o.value=b.id;o.textContent=`${b.name_en} / ${b.name_ar}`;$('brands').append(o);}if(selected)$('brands').value=selected;return true;}
async function refresh(){const [brands,products]=await Promise.all([api('brands'),api('products')]);replaceBrandOptions(brands);$('products').replaceChildren();for(const p of products){const card=document.createElement('article');card.className='product';const h=document.createElement('h4');h.textContent=`${p.brand} — ${p.name_en} / ${p.name_ar} (${p.status})`;card.append(h);for(const v of p.variants){const line=document.createElement('p');line.textContent=`Variant ${v.id}: ${v.sku}${v.sizeMl==null?'':`, ${v.sizeMl} ml`} — stock ${v.stock}, reserved ${v.reserved}`;card.append(line);}if(p.status==='DRAFT'){const button=document.createElement('button');button.textContent='Publish';button.addEventListener('click',async()=>{if(!confirm('Publish this product?'))return;try{await api(`products/${p.id}/publish`,'POST',{});await refresh();notice('Product published.');}catch(e){notice(e.message);}});card.append(button);}productControls(card,p,brands);$('products').append(card);}$('login').hidden=true;$('dashboard').hidden=false;$('logout').hidden=false;}
function addInput(form,label,name,value,options={}){const l=document.createElement('label');l.textContent=label;const x=document.createElement(options.multiline?'textarea':'input');x.name=name;x.value=value??'';x.required=options.required!==false;if(options.pattern)x.pattern=options.pattern;if(options.maxLength)x.maxLength=options.maxLength;l.append(x);form.append(l);return x;}
function productControls(card,p,brands){
  const action=(label,lifecycle,question,message)=>{const button=document.createElement('button');button.type='button';button.textContent=label;
    button.onclick=async()=>{if(!confirm(question))return;try{await api(`products/${p.id}/${lifecycle}`,'POST',{});await refresh();notice(message);}catch(e){notice(e.message);}};card.append(button);};
  if(p.status==='ARCHIVED')action('Restore product','restore','Restore this product as a draft? It will not be published automatically.','Product restored as a draft.');
  else {
    if(p.status==='PUBLISHED')action('Unpublish','unpublish','Unpublish this product and return it to draft?','Product unpublished.');
    action('Remove product','archive','Remove this product from the store? It will be archived, so order history is preserved and it can be restored later.','Product removed from the store and archived.');
  }
  if(p.status==='ARCHIVED')return;
  const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Edit product and variants';details.append(summary);
  const form=document.createElement('form');const label=document.createElement('label');label.textContent='Brand';const select=document.createElement('select');select.name='brandId';for(const b of brands){const o=document.createElement('option');o.value=b.id;o.textContent=`${b.name_en} / ${b.name_ar}`;o.selected=b.id===p.brand_id;select.append(o);}label.append(select);form.append(label);
  addInput(form,'English name','nameEn',p.name_en,{maxLength:200});addInput(form,'Arabic name','nameAr',p.name_ar,{maxLength:200});addInput(form,'English description','descriptionEn',p.description_en,{multiline:true,maxLength:10000});addInput(form,'Arabic description','descriptionAr',p.description_ar,{multiline:true,maxLength:10000});
  const save=document.createElement('button');save.textContent='Save product changes';form.append(save);form.onsubmit=async e=>{e.preventDefault();if(!confirm('Save changes and return this product to draft?'))return;try{await api(`products/${p.id}`,'PUT',fields(form));await refresh();notice('Changes saved as draft.');}catch(error){notice(error.message);}};details.append(form);
  for(const v of [...p.variants,null]){const f=document.createElement('form');const h=document.createElement('h4');h.textContent=v?`Edit variant ${v.id}`:'Add variant';f.append(h);addInput(f,'SKU','sku',v?.sku||'',{maxLength:100});addInput(f,'Size in ml (optional)','sizeMl',v?.sizeMl??'',{pattern:'[1-9][0-9]{0,4}',required:false});addInput(f,'Price in fils','priceFils',v?.priceFils||'',{pattern:'[0-9]{1,12}'});const activeLabel=document.createElement('label');const active=document.createElement('input');active.type='checkbox';active.checked=v?v.active:true;activeLabel.append(active,document.createTextNode(' Available'));f.append(activeLabel);const btn=document.createElement('button');btn.textContent=v?'Save variant':'Add variant';f.append(btn);f.onsubmit=async e=>{e.preventDefault();if(!confirm('Save this variant and return the product to draft?'))return;const data=fields(f);data.sizeMl=data.sizeMl?Number(data.sizeMl):null;data.active=active.checked;try{await api(`products/${p.id}/variants${v?'/'+v.id:''}`,v?'PUT':'POST',data);await refresh();notice('Variant saved as draft.');}catch(error){notice(error.message);}};details.append(f);}
  card.append(details);
}
// Compares the public catalog API with the administrator's latest 100 products.
// This is read-only: the storefront and dashboard already use the same backend.
async function checkStoreConsistency(products,brands){
  const listed=new Map();let hasMore=false;
  for(let page=1;page<=5;page++){
    const response=await fetch(`/api/v1/products?lang=en&page=${page}`,{credentials:'omit',cache:'no-store'});
    if(!response.ok)throw new Error('Store catalog is unavailable.');
    const body=await response.json();if(!Array.isArray(body.data)||typeof body.hasMore!=='boolean')throw new Error('Unexpected store catalog response.');
    for(const item of body.data)listed.set(String(item.id),item);hasMore=body.hasMore;if(!hasMore)break;
  }
  const adminById=new Map(products.map(product=>[String(product.id),product]));
  const brandsById=new Map(brands.map(brand=>[String(brand.id),brand]));
  const differences=new Set();let index=0,missingBrand=false;
  async function check(product){
    const id=String(product.id),path=`/api/v1/products/${encodeURIComponent(id)}`;
    const en=await fetch(`${path}?lang=en`,{credentials:'omit',cache:'no-store'});
    if(product.status!=='PUBLISHED'){
      if(en.status===200||listed.has(id))differences.add(id);
      else if(en.status!==404)throw new Error('A store product could not be checked.');
      return;
    }
    if(en.status===404){differences.add(id);return;}
    if(!en.ok)throw new Error('A store product could not be checked.');
    const english=(await en.json()).data;
    const ar=await fetch(`${path}?lang=ar`,{credentials:'omit',cache:'no-store'});
    if(!ar.ok)throw new Error('Arabic product information could not be checked.');
    const arabic=(await ar.json()).data,brand=brandsById.get(String(product.brand_id));
    if(!english||!arabic||!Array.isArray(english.variants)||!Array.isArray(arabic.variants))throw new Error('Unexpected store product response.');
    if(!brand)missingBrand=true;
    if(String(english.id)!==id||String(arabic.id)!==id||english.name!==product.name_en||arabic.name!==product.name_ar||
      english.description!==product.description_en||arabic.description!==product.description_ar||
      english.brand!==product.brand||(brand&&(english.brand!==brand.name_en||arabic.brand!==brand.name_ar))||(!hasMore&&!listed.has(id)))differences.add(id);
    const expected=product.variants.filter(v=>v.active),actual=new Map(english.variants.map(v=>[String(v.id),v])),arabicVariants=new Map(arabic.variants.map(v=>[String(v.id),v]));
    const listItem=listed.get(id),listVariants=new Map((listItem?.variants||[]).map(v=>[String(v.id),v]));
    if(actual.size!==expected.length||arabicVariants.size!==expected.length||(listItem&&(listItem.name!==english.name||listItem.brand!==english.brand||listVariants.size!==expected.length)))differences.add(id);
    for(const variant of expected){const englishVariant=actual.get(String(variant.id));for(const shown of [englishVariant,arabicVariants.get(String(variant.id)),...(listItem?[listVariants.get(String(variant.id))]:[])]){
      if(!shown||!englishVariant||shown.sizeMl!==variant.sizeMl||String(shown.regularPriceFils)!==String(variant.priceFils)||shown.available!==(variant.stock>variant.reserved)||
        String(shown.priceFils)!==String(englishVariant.priceFils)||shown.priceSource!==englishVariant.priceSource)differences.add(id);}}
  }
  await Promise.all(Array.from({length:Math.min(4,products.length)},async()=>{while(index<products.length)await check(products[index++]);}));
  let unverified=0;
  for(const id of listed.keys())if(!adminById.has(id)){if(products.length<100)differences.add(id);else unverified++;}
  return {checked:products.length,listed:listed.size,differences:differences.size,differenceIds:[...differences].slice(0,20),partial:products.length>=100||brands.length>=500||hasMore||unverified>0||missingBrand};
}
async function syncStore(){
  const button=$('sync-store'),result=$('sync-result');button.disabled=true;result.textContent='Checking the store and dashboard…';
  try{
    const [{permissions},products,brands]=await Promise.all([api('me'),api('products'),api('brands')]);
    const report=await checkStoreConsistency(products,brands);
    // Never replace product cards: even a collapsed editor can contain unsaved
    // changes. Refresh only brand options and read-only dashboard sections.
    const brandRefreshed=replaceBrandOptions(brands);const tasks=[];
    if(permissions.includes('inventory.manage'))tasks.push(refreshInventory());
    if(permissions.includes('orders.approve'))tasks.push(refreshOrders(),refreshOrderEmails());
    if(permissions.includes('staff.manage'))tasks.push(refreshStaff());
    const refreshed=await Promise.allSettled(tasks);
    result.textContent=`Checked ${report.checked} admin products and ${report.listed} store listing entries; ${report.differences} product differences.${report.differenceIds.length?' Product IDs: '+report.differenceIds.join(', ')+'.':''} ${report.partial?'Partial check: the admin and store APIs limit the number of records returned.':'Catalog check completed.'}${report.checked===0?' No products are available to compare.':''}${report.differences?' Changes during the check may cause differences; retry and review affected products.':''}${!brandRefreshed?' Brand options were not refreshed because the selected brand was not returned.':''}${refreshed.some(item=>item.status==='rejected')?' Some dashboard sections could not be refreshed.':''} Product cards were not rebuilt, preserving unsaved edits. This checks catalog details, regular prices and stock, and compares displayed prices between store views; it does not validate promotions, orders, payments, media or mobile.`;
  }catch(error){result.textContent=`Sync check could not finish: ${error.message}`;}
  finally{button.disabled=false;}
}
$('sync-store').addEventListener('click',()=>syncStore());
async function initializeDashboard(){
  const {permissions}=await api('me');const allowed=new Set(permissions);
  for(const [id,permission] of [['catalog-section','catalog.manage'],['reviews-section','catalog.manage'],['flash-section','catalog.manage'],['stock-form','inventory.manage'],['orders-section','orders.approve'],['analytics-link','analytics.read'],['staff-section','staff.manage']])$(id).hidden=!allowed.has(permission);
  $('login').hidden=true;$('dashboard').hidden=false;$('logout').hidden=false;
  const tasks=[];if(typeof window!=='undefined'&&window.LoveDelivery)tasks.push(window.LoveDelivery.init(permissions));if(allowed.has('catalog.manage'))tasks.push(refresh(),refreshReviews(),refreshFlash());if(allowed.has('inventory.manage'))tasks.push(refreshInventory());if(allowed.has('orders.approve'))tasks.push(refreshOrders(),refreshOrderEmails());if(allowed.has('staff.manage'))tasks.push(refreshStaff());
  const result=await Promise.allSettled(tasks);if(result.some(x=>x.status==='rejected'))notice('Some sections could not be loaded.');
}
const staffRoleLabels={SUPER_ADMIN:'Super Admin',PRODUCT_MANAGER:'Product manager',INVENTORY_MANAGER:'Inventory manager',ORDER_MANAGER:'Order manager',ANALYTICS_VIEWER:'Analytics viewer',OTHER:'Other role'};
async function refreshStaff(){
  const staff=await api('staff');const container=$('staff-list');container.replaceChildren();
  if(!staff.length){container.textContent='No employee accounts.';return;}
  for(const person of staff){const card=document.createElement('article');card.className='product';const name=document.createElement('h3');name.textContent=person.email;const details=document.createElement('p');const roles=person.roles.map(role=>staffRoleLabels[role]||role).join(', ');details.textContent=`${roles||'No role'} · ${person.active?'Active':'Inactive'}`;card.append(name,details);container.append(card);}
}
$('reload-staff').addEventListener('click',()=>refreshStaff().catch(e=>notice(e.message)));
$('staff-form').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget;const data=fields(form);
  if(!confirm(`Create an employee account for ${data.email} with the ${staffRoleLabels[data.role]||data.role} role?`))return;
  const button=form.querySelector('button[type="submit"]');if(button)button.disabled=true;
  let created=false;
  try{await api('staff','POST',{email:data.email,password:data.password,role:data.role});created=true;form.reset();await refreshStaff();notice('Employee account created.');}
  catch(error){notice(created?'Account created, but the employee list could not be refreshed.':error.message);}
  finally{if(form.elements.password)form.elements.password.value='';if(button)button.disabled=false;}
});
$('login-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await api('login','POST',fields(form));form.reset();await initializeDashboard();notice('Signed in.');}catch(e){notice(e.message);}});
$('logout').addEventListener('click',async()=>{try{await api('logout','POST',{});$('dashboard').hidden=true;$('login').hidden=false;$('logout').hidden=true;for(const id of ['products','brands','pending-orders','order-emails','review-candidates','flash-campaigns','staff-list','inventory-list'])$(id).replaceChildren();$('staff-form').reset();if(typeof window!=='undefined')window.LoveDelivery?.clear();notice('Signed out.');}catch(e){notice(e.message);}});
$('brand-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await api('brands','POST',fields(form));form.reset();await refresh();notice('Brand added.');}catch(e){notice(e.message);}});
$('product-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;const p=fields(form);const parts=p.price.split('.');const fils=String(BigInt(parts[0])*1000n+BigInt((parts[1]||'').padEnd(3,'0')));try{await api('products','POST',{brandId:p.brandId,nameEn:p.nameEn,nameAr:p.nameAr,descriptionEn:p.descriptionEn,descriptionAr:p.descriptionAr,variants:[{sku:p.sku,sizeMl:Number(p.sizeMl),priceFils:fils}]});form.reset();await refresh();notice('Draft saved.');}catch(e){notice(e.message);}});
async function refreshInventory(){const variants=await api('inventory/variants');const list=$('inventory-list');list.replaceChildren();if(!variants.length){list.textContent='No inventory variants.';return;}for(const variant of variants){const line=document.createElement('p');line.textContent=`ID ${variant.id} · ${variant.sku} · ${variant.nameEn} / ${variant.nameAr}${variant.sizeMl==null?'':` · ${variant.sizeMl} ml`} · stock ${variant.stock} · reserved ${variant.reserved}${variant.active?'':' · inactive'}`;list.append(line);}}
$('reload-inventory').addEventListener('click',()=>refreshInventory().catch(e=>notice(e.message)));
$('stock-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;const p=fields(form);let recorded=false;try{await api(`variants/${encodeURIComponent(p.id)}/stock`,'POST',{change:Number(p.change),reason:p.reason});recorded=true;form.reset();await refreshInventory();if(!$('catalog-section').hidden)await refresh();notice('Stock adjustment recorded.');}catch(error){notice(recorded?'Stock adjustment recorded, but inventory could not be refreshed.':error.message);}});
function formatFils(value){const n=BigInt(value);return `${n/1000n}.${String(n%1000n).padStart(3,'0')} JOD`;}
async function refreshOrders(){
  const orders=await api('orders/pending'); const container=$('pending-orders'); container.replaceChildren();
  if(!orders.length){container.textContent='No customer requests awaiting a call.';return;}
  for(const order of orders){
    const card=document.createElement('article'); card.className='product';
    const callback=order.orderKind==='CALLBACK_REQUEST';
    const heading=document.createElement('h3');heading.textContent=`${order.reference}${callback?' · Callback request':''}`;card.append(heading);
    const details=document.createElement('p');details.textContent=`${order.customer_name} · ${order.phone}${order.secondary_phone?' / '+order.secondary_phone:''} · ${order.address}, ${order.area||''}, ${order.city||''}, ${order.governorate||''} · ${order.language} · ${callback?'Awaiting customer call':`${order.payment_method||'—'} / ${order.payment_status}`}`;card.append(details);
    if(/^\+?[0-9]{8,15}$/.test(order.phone)){const call=document.createElement('a');call.href=`tel:${order.phone}`;call.textContent='Call customer';card.append(call);}
    if(order.emailStatus){const email=document.createElement('p');email.textContent=`Staff email: ${order.emailStatus}`;card.append(email);}
    const list=document.createElement('ul');for(const item of order.items){const li=document.createElement('li');li.textContent=`${item.name} · ${item.variant||''} · ${item.sku} × ${item.quantity} · ${formatFils(item.unitFils)}`;list.append(li);}card.append(list);
    const total=document.createElement('p');total.textContent=callback?`Item estimate ${formatFils(order.total_fils)} · Confirm delivery and total by phone`:`Delivery ${formatFils(order.delivery_fils)} · Total ${formatFils(order.total_fils)}`;card.append(total);
    let deliveryFee;
    if(callback){const label=document.createElement('label');label.textContent='Agreed delivery fee (JOD; enter 0 for free)';deliveryFee=document.createElement('input');deliveryFee.inputMode='decimal';deliveryFee.pattern='(?:0|[1-9][0-9]{0,8})(?:[.][0-9]{1,3})?';deliveryFee.placeholder='0.000';deliveryFee.required=true;label.append(deliveryFee);card.append(label);}
    if(order.latitude!==null && order.longitude!==null){const link=document.createElement('a');link.href=`https://www.openstreetmap.org/?mlat=${encodeURIComponent(order.latitude)}&mlon=${encodeURIComponent(order.longitude)}#map=16/${encodeURIComponent(order.latitude)}/${encodeURIComponent(order.longitude)}`;link.textContent='Open delivery location';link.target='_blank';link.rel='noopener noreferrer';card.append(link);}
    const approve=document.createElement('button');approve.type='button';approve.textContent=callback?'Confirm after customer call and stock check':'Approve after stock verification';approve.onclick=async()=>{let deliveryFils;if(callback){try{deliveryFils=flashMoney(deliveryFee.value);}catch(error){notice(error.message);deliveryFee.focus();return;}}if(!confirm(callback?'Have you spoken with the customer, agreed the delivery fee, and physically verified every item is available?':'Have you physically verified every item is available?'))return;try{await api(`orders/${order.id}/approve`,'POST',{physicalStockVerified:true,...(callback?{customerContacted:true,deliveryFils}:{})});await refreshOrders();notice('Order confirmed.');}catch(e){notice(e.message);}};card.append(approve);
    const reject=document.createElement('button');reject.type='button';reject.textContent='Reject';reject.onclick=async()=>{const reason=prompt('Enter a rejection reason:');if(!reason||!reason.trim())return;if(!confirm('Reject this order?'))return;try{await api(`orders/${order.id}/reject`,'POST',{reason});await refreshOrders();notice('Order rejected.');}catch(e){notice(e.message);}};card.append(reject);container.append(card);
  }
}
$('reload-orders').addEventListener('click',()=>refreshOrders().catch(e=>notice(e.message)));
async function refreshOrderEmails(){
  const rows=await api('order-request-emails');const container=$('order-emails');container.replaceChildren();
  if(!rows.length){container.textContent='No request emails yet.';return;}
  for(const row of rows){
    const card=document.createElement('article');card.className='product';
    const title=document.createElement('h4');title.textContent=`${row.reference} · ${row.status}`;card.append(title);
    const details=document.createElement('p');details.textContent=`Attempts: ${row.attempts}${row.lastError?` · ${row.lastError}`:''}`;card.append(details);
    if(['FAILED','UNCONFIGURED'].includes(row.status)){
      const retry=document.createElement('button');retry.type='button';retry.textContent=row.status==='FAILED'?'Retry staff email':'Send staff email';
      retry.onclick=async()=>{
        retry.disabled=true;
        const say=(en,ar)=>document.documentElement.lang==='ar'?ar:en;
        try{
          // A queued retry or another administrator may have changed this row
          // since it was rendered. Re-read before asking for confirmation.
          const latest=(await api('order-request-emails')).find(item=>String(item.orderId)===String(row.orderId));
          if(!latest||!['FAILED','UNCONFIGURED'].includes(latest.status)){
            await refreshOrderEmails();
            notice(say('Email status changed. Review the latest status before sending.','تغيرت حالة البريد. راجع الحالة الأحدث قبل الإرسال.'));
            return;
          }
          let question;
          if(latest.lastError==='DELIVERY_UNCERTAIN') question=say(
            `Delivery of ${latest.reference} may already have succeeded. Check the staff inbox first. Sending again could create a duplicate email. Send anyway?`,
            `قد يكون بريد الطلب ${latest.reference} قد وصل بالفعل. تحقق من بريد الموظفين أولاً. قد يؤدي الإرسال مرة أخرى إلى تكرار الرسالة. هل تريد المتابعة؟`);
          else if(latest.lastError==='RETRY_WINDOW_EXPIRED') question=say(
            `The safe retry window for ${latest.reference} has expired. Check the staff inbox first; sending again could create a duplicate email. Send anyway?`,
            `انتهت فترة إعادة الإرسال الآمنة للطلب ${latest.reference}. تحقق من بريد الموظفين أولاً؛ قد يؤدي الإرسال مرة أخرى إلى تكرار الرسالة. هل تريد المتابعة؟`);
          else if(latest.status==='FAILED') question=say(
            `Check the staff inbox for ${latest.reference} before retrying. Send the email again?`,
            `تحقق من بريد الموظفين للطلب ${latest.reference} قبل إعادة المحاولة. هل تريد إرسال البريد مرة أخرى؟`);
          else question=say(
            `Send the staff email for ${latest.reference} now?`,
            `هل تريد إرسال بريد الموظفين للطلب ${latest.reference} الآن؟`);
          if(!confirm(question))return;
          await api('order-request-emails','POST',{
            orderId:latest.orderId,
            ...(['DELIVERY_UNCERTAIN','RETRY_WINDOW_EXPIRED'].includes(latest.lastError)?{confirmPossibleDuplicate:true}:{})
          });
          await refreshOrderEmails();
          notice('Email request processed. Check its status.');
        }catch(error){
          notice(error.message==='EMAIL_UNCONFIGURED'?'Email service is not connected. The request remains in the admin queue.':error.message);
        }finally{retry.disabled=false;}
      };
      card.append(retry);
    }
    container.append(card);
  }
}
$('reload-order-emails').addEventListener('click',()=>refreshOrderEmails().catch(e=>notice(e.message)));
function allowedSourceLink(value,domains){try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||!domains.some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))return null;return u.href;}catch{return null;}}
function reviewField(form,title,name,value,multiline=false){const label=document.createElement('label');label.textContent=title;const control=document.createElement(multiline?'textarea':'input');control.name=name;control.value=value||'';control.required=true;label.append(control);form.append(label);}
function reviewCheck(form,labelText,name){const label=document.createElement('label');const check=document.createElement('input');check.type='checkbox';check.name=name;check.required=true;label.append(check,document.createTextNode(labelText));form.append(label);}
async function refreshReviews(){
  const candidates=await api('review-candidates');const container=$('review-candidates');container.replaceChildren();
  if(!candidates.length){container.textContent='No items awaiting review.';return;}
  for(const item of candidates){
    const card=document.createElement('article');card.className='product';const title=document.createElement('h3');title.textContent=`Candidate ${item.source_item_id}`;card.append(title);
    for(const [text,value,domains] of [['View source',item.source_url,['facebook.com']],['View source photo',item.source_image_url,['facebook.com','fbcdn.net','fbsbx.com']]]){const href=allowedSourceLink(value,domains);if(href){const link=document.createElement('a');link.textContent=text;link.href=href;link.target='_blank';link.rel='noopener noreferrer';card.append(link,document.createTextNode(' '));}}
    if(item.image_attribution){const attribution=document.createElement('p');attribution.textContent=`Photo attribution: ${item.image_attribution}`;card.append(attribution);}
    const form=document.createElement('form');reviewField(form,'English product name','nameEn',item.candidate_name_en);reviewField(form,'Arabic product name','nameAr',item.candidate_name_ar);reviewField(form,'English description','descriptionEn',item.candidate_description_en,true);reviewField(form,'Arabic description','descriptionAr',item.candidate_description_ar,true);reviewField(form,'Managed image storage key','imageKey','');reviewField(form,'Price in fils (1 JOD = 1000 fils)','priceFils',item.candidate_price_fils);
    reviewCheck(form,' I checked both descriptions.','descriptionConfirmed');reviewCheck(form,' I checked the photo and its rights.','photoConfirmed');reviewCheck(form,' I confirmed the selling price.','priceConfirmed');
    const button=document.createElement('button');button.type='submit';button.textContent='Approve review';form.append(button);
    form.addEventListener('submit',async e=>{e.preventDefault();const values=fields(form);for(const key of ['descriptionConfirmed','photoConfirmed','priceConfirmed'])values[key]=form.elements[key].checked;if(!confirm('Record this review? The product will not be published.'))return;try{await api(`review-candidates/${encodeURIComponent(item.id)}/approve`,'POST',values);await refreshReviews();notice('Review recorded; no product was published.');}catch(error){notice(error.message);}});
    card.append(form);container.append(card);
  }
}
$('reload-reviews').addEventListener('click',()=>refreshReviews().catch(e=>notice(e.message)));
function flashMoney(value){if(!/^(?:0|[1-9]\d{0,8})(?:\.\d{1,3})?$/.test(value))throw new Error('Enter a valid price in JOD.');const [whole,decimal='']=value.split('.');return (BigInt(whole)*1000n+BigInt(decimal.padEnd(3,'0'))).toString();}
function flashBasisPoints(value){if(!/^(?:0|[1-9]\d{0,2})(?:\.\d{1,2})?$/.test(value))throw new Error('Enter a percentage from 0 to 100.');const [whole,decimal='']=value.split('.');const points=Number(whole)*100+Number(decimal.padEnd(2,'0'));if(points>10000)throw new Error('Enter a percentage from 0 to 100.');return points;}
async function addFlashVariant(){
  const products=await api('products');const available=products.filter(p=>p.status==='PUBLISHED').flatMap(p=>p.variants.filter(v=>v.active).map(v=>({...v,product:p.name_en})));
  if(!available.length)throw new Error('Publish an active product variant first.');
  const row=document.createElement('fieldset');row.className='flash-variant';const legend=document.createElement('legend');legend.textContent='Campaign variant';row.append(legend);
  const label=document.createElement('label');label.textContent='Product and size';const variant=document.createElement('select');variant.required=true;
  for(const v of available){const option=document.createElement('option');option.value=v.id;option.textContent=`${v.product} · ${v.sku}${v.sizeMl==null?'':` · ${v.sizeMl} ml`}`;option.dataset.price=v.priceFils;variant.append(option);}label.append(variant);row.append(label);
  const modeLabel=document.createElement('label');modeLabel.textContent='Discount input';const mode=document.createElement('select');for(const [value,title] of [['percent','Percentage'],['price','Promotional price in JOD']]){const option=document.createElement('option');option.value=value;option.textContent=title;mode.append(option);}modeLabel.append(mode);row.append(modeLabel);
  const amountLabel=document.createElement('label');amountLabel.textContent='Discount value';const amount=document.createElement('input');amount.required=true;amount.inputMode='decimal';amountLabel.append(amount);row.append(amountLabel);
  const limitLabel=document.createElement('label');limitLabel.textContent='Promotional stock limit (optional)';const limit=document.createElement('input');limit.type='number';limit.min='1';limit.max='2147483647';limit.step='1';limitLabel.append(limit);row.append(limitLabel);
  const preview=document.createElement('p');preview.setAttribute('aria-live','polite');row.append(preview);
  function update(){try{const regular=BigInt(variant.selectedOptions[0].dataset.price);let sale;if(mode.value==='percent'){const points=flashBasisPoints(amount.value);sale=(regular*BigInt(10000-points)+5000n)/10000n;}else{sale=BigInt(flashMoney(amount.value));if(sale>regular)throw new Error('Promotional price cannot exceed regular price.');}const discount=regular===0n?'—':(()=>{const points=((regular-sale)*10000n+regular/2n)/regular;return `${points/100n}.${String(points%100n).padStart(2,'0')}%`;})();amount.setCustomValidity('');preview.textContent=`Regular ${formatFils(regular)} · Promotional ${formatFils(sale)} · Discount ${discount}`;}catch(e){amount.setCustomValidity(e.message);preview.textContent=e.message;}}
  for(const control of [variant,mode,amount])control.addEventListener('input',update);
  const remove=document.createElement('button');remove.type='button';remove.textContent='Remove variant';remove.onclick=()=>row.remove();row.append(remove);
  row.flashData=()=>({variantId:variant.value,...(mode.value==='percent'?{discountBasisPoints:flashBasisPoints(amount.value)}:{priceFils:flashMoney(amount.value)}),...(limit.value?{stockLimit:Number(limit.value)}:{})});
  $('flash-variants').append(row);update();
}
async function refreshFlash(){
  const campaigns=await api('flash-campaigns');const container=$('flash-campaigns');container.replaceChildren();if(!campaigns.length){container.textContent='No campaigns.';return;}
  const actions={DRAFT:['SCHEDULED','ACTIVE','CANCELLED'],SCHEDULED:['ACTIVE','PAUSED','EXPIRED','CANCELLED'],ACTIVE:['PAUSED','EXPIRED','CANCELLED'],PAUSED:['SCHEDULED','ACTIVE','EXPIRED','CANCELLED']};
  for(const campaign of campaigns){const card=document.createElement('article');card.className='product';const heading=document.createElement('h3');heading.textContent=`${campaign.name_en} / ${campaign.name_ar} · ${campaign.status}`;card.append(heading);const time=document.createElement('p');time.textContent=`${campaign.starts_at} — ${campaign.ends_at}`;card.append(time);const list=document.createElement('ul');for(const v of campaign.variants){const item=document.createElement('li');item.textContent=`${v.sku}${v.sizeMl==null?'':` · ${v.sizeMl} ml`} · ${formatFils(v.regularPriceFils)} → ${formatFils(v.priceFils)}${v.stockLimit===null?'':` · ${v.stockUsed}/${v.stockLimit} promotional units used`}`;list.append(item);}card.append(list);
    for(const target of actions[campaign.status]||[]){const button=document.createElement('button');button.type='button';button.textContent=target;button.onclick=async()=>{if(!confirm(`Change campaign status to ${target}? This can affect promotional prices.`))return;try{await api(`flash-campaigns/${campaign.id}/transition`,'POST',{target,confirmed:true});await refreshFlash();notice('Campaign status updated.');}catch(e){notice(e.message);}};card.append(button);}container.append(card);}
}
$('flash-add-variant').addEventListener('click',()=>addFlashVariant().catch(e=>notice(e.message)));
$('reload-flash').addEventListener('click',()=>refreshFlash().catch(e=>notice(e.message)));
$('flash-form').addEventListener('submit',async e=>{e.preventDefault();try{const form=e.currentTarget;const data=fields(form);const rows=[...$('flash-variants').children];if(!rows.length)throw new Error('Add at least one variant.');data.variants=rows.map(row=>row.flashData());await api('flash-campaigns','POST',data);form.reset();$('flash-variants').replaceChildren();await refreshFlash();notice('Campaign saved as a draft.');}catch(error){notice(error.message);}});
initializeDashboard().catch(()=>{});
