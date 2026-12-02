(() => {
  'use strict';
  const journalKey='love-product-entry-pending-v1';
  const $=id=>document.getElementById(id);
  const tr=(en,ar)=>{try{return localStorage.getItem('love-admin-language')==='ar'?ar:en;}catch{return en;}};
  const localized=[];
  function text(element,value){const at=value.indexOf(' / ');if(at<0){element.textContent=value;return;}const node=document.createTextNode('');element.append(node);localized.push([node,value.slice(0,at),value.slice(at+3)]);node.nodeValue=tr(value.slice(0,at),value.slice(at+3));}
  function updateLabels(){for(const [node,en,ar] of localized)node.nodeValue=tr(en,ar);}
  function journal(value){sessionStorage.setItem(journalKey,JSON.stringify(value));if(sessionStorage.getItem(journalKey)!==JSON.stringify(value))throw new Error('RECOVERY_UNAVAILABLE');}
  async function send(path,data,contentType='application/json'){
    const r=await fetch('/api/v1/admin/'+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':contentType},body:contentType==='application/json'?JSON.stringify(data):data});
    let result;try{result=await r.json();}catch{throw new Error('UNCERTAIN');}
    if(!r.ok){const e=new Error(result.error?.code||'REQUEST_FAILED');e.status=r.status;throw e;}
    if(!result.data||typeof result.data.id!=='string'||!/^\d+$/.test(result.data.id))throw new Error('UNCERTAIN');return result.data;
  }
  // Keep a durable marker before each non-idempotent request. A lost response
  // never causes an automatic duplicate brand, product, or image upload.
  async function create(payload,files,progress=()=>{}) {
    if(sessionStorage.getItem(journalKey))throw new Error('RECONCILIATION_REQUIRED');
    let state={phase:'prepared',productId:null,brandId:payload.brandId||null,uploaded:0,attached:0,needsReview:0,productStatus:null};journal(state);
    try {
      if(!state.brandId){state.phase='brand-request';journal(state);const brand=await send('brands',payload.brand);state.brandId=brand.id;state.phase='brand-saved';journal(state);}
      state.phase='product-request';journal(state);
      const product=await send('products',{brandId:state.brandId,nameEn:payload.nameEn,nameAr:payload.nameAr,descriptionEn:payload.descriptionEn,descriptionAr:payload.descriptionAr,...(payload.gender?{gender:payload.gender}:{}),...(payload.concentration?{concentration:payload.concentration}:{}),variants:payload.variants});
      state.productId=product.id;state.productStatus=product.status==='PUBLISHED'?'PUBLISHED':'DRAFT';state.phase='product-saved';journal(state);progress({...state});
      for(let index=0;index<files.length;index++){
        state.phase='image-request';state.imageIndex=index;journal(state);
        const image=await send(`products/${product.id}/media-quarantine`,files[index],files[index].type);
        if(image.status==='ATTACHED')state.attached++;else state.needsReview++;
        state.uploaded=index+1;state.phase='product-saved';journal(state);progress({...state});
      }
      sessionStorage.removeItem(journalKey);return {...state,phase:'complete'};
    }catch(e){e.entryState=state;throw e;}
  }
  window.LoveProductEntry={create};
  const section=document.createElement('section');section.id='unified-product-entry';
  const title=document.createElement('h3');text(title,'Add a complete product / إضافة منتج كامل');section.append(title);
  const info=document.createElement('p');text(info,'Create a product with brand, sizes and photos. Super Admin products publish immediately; other products remain drafts. Images may require review if processing fails. / أضف منتجاً مع العلامة والأحجام والصور. ينشر المدير العام المنتجات فوراً وتبقى منتجات الآخرين مسودات. قد تتطلب الصور المراجعة إذا فشلت المعالجة.');section.append(info);
  const form=document.createElement('form');form.id='unified-product-form';section.append(form);
  function field(parent,labelText,name,type='text',required=true){const label=document.createElement('label');text(label,labelText);const input=document.createElement(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.name=name;input.required=required;label.append(input);parent.append(label);return input;}
  const brandLabel=document.createElement('label');text(brandLabel,'Existing brand / العلامة الحالية');const select=document.createElement('select');select.name='brandId';brandLabel.append(select);form.append(brandLabel);
  const reload=document.createElement('button');reload.type='button';text(reload,'Refresh brands / تحديث العلامات');form.append(reload);
  const brandEn=field(form,'New brand name in English (if new) / العلامة الجديدة بالإنجليزية','brandEn','text',false);brandEn.maxLength=200;
  const brandAr=field(form,'New brand name in Arabic (if new) / العلامة الجديدة بالعربية','brandAr','text',false);brandAr.maxLength=200;brandAr.dir='rtl';
  field(form,'Product name in English / اسم المنتج بالإنجليزية','nameEn').maxLength=200;
  const arName=field(form,'Product name in Arabic / اسم المنتج بالعربية','nameAr');arName.maxLength=200;arName.dir='rtl';
  field(form,'Description in English / الوصف بالإنجليزية','descriptionEn','textarea').maxLength=10000;
  const arDescription=field(form,'Description in Arabic / الوصف بالعربية','descriptionAr','textarea');arDescription.maxLength=10000;arDescription.dir='rtl';
  function choice(title,name,choices){const label=document.createElement('label');text(label,title);const input=document.createElement('select');input.name=name;const blank=document.createElement('option');blank.value='';text(blank,'Not specified / غير محدد');input.append(blank);for(const [value,en,ar] of choices){const option=document.createElement('option');option.value=value;text(option,`${en} / ${ar}`);input.append(option);}label.append(input);form.append(label);}
  choice('Gender (optional) / الفئة (اختياري)','gender',[['MEN','Men','رجالي'],['WOMEN','Women','نسائي'],['UNISEX','Unisex','للجنسين']]);
  choice('Concentration (optional) / التركيز (اختياري)','concentration',[['EDP','EDP','أو دو بارفان'],['EDT','EDT','أو دو تواليت'],['PARFUM','Parfum','بارفان'],['EXTRAIT','Extrait','إكستريت'],['OTHER','Other','آخر']]);
  let inventoryAllowed=false;const stockFields=new Set();
  function setInventoryPermission(value){inventoryAllowed=value;for(const input of stockFields){input.disabled=!value;input.parentElement.hidden=!value;}}
  const variants=document.createElement('div');form.append(variants);
  function addVariant(){const wrap=document.createElement('fieldset');const legend=document.createElement('legend');text(legend,'Size and price / الحجم والسعر');wrap.append(legend);
    field(wrap,'SKU / رمز المنتج','sku').maxLength=100;const size=field(wrap,'Size in ml / الحجم بالمل','sizeMl','number');size.min='1';size.max='10000';size.step='1';
    const price=field(wrap,'Price in JOD / السعر بالدينار','price');price.inputMode='decimal';price.pattern='[0-9]{1,9}([.][0-9]{1,3})?';
    const stock=field(wrap,'Initial stock (optional) / المخزون الأولي (اختياري)','initialStock','number',false);stock.min='0';stock.max='1000000';stock.step='1';stock.disabled=!inventoryAllowed;stock.parentElement.hidden=!inventoryAllowed;stockFields.add(stock);
    const remove=document.createElement('button');remove.type='button';text(remove,'Remove size / حذف الحجم');remove.onclick=()=>{if(variants.children.length>1){stockFields.delete(stock);wrap.remove();}};wrap.append(remove);variants.append(wrap);}
  addVariant();const add=document.createElement('button');add.type='button';text(add,'Add another size / إضافة حجم آخر');add.onclick=()=>{if(variants.children.length<30)addVariant();};form.append(add);
  const photo=field(form,'Product photos (optional; up to 12) / صور المنتج (اختياري؛ حتى ١٢)','photos','file',false);photo.accept='image/jpeg,image/png,image/webp';photo.multiple=true;
  const submit=document.createElement('button');submit.type='submit';text(submit,'Save product and photos / حفظ المنتج والصور');form.append(submit);
  const status=document.createElement('p');status.setAttribute('role','status');section.append(status);
  const oldBrand=$('brand-form'),oldProduct=$('product-form');oldBrand.hidden=true;oldProduct.hidden=true;oldBrand.parentElement.append(section);
  function pendingMessage(state){return tr(`A previous save may have completed. Check brands, catalog and image review before creating again. ${state?.productId?'Product ID: '+state.productId+'. '+(state.productStatus==='PUBLISHED'?'It is published. ':''):''}Photos staged: ${state?.uploaded||0}.`,`قد تكون عملية الحفظ السابقة اكتملت. راجع العلامات والمنتجات والصور قبل الإضافة مرة أخرى. ${state?.productId?'رقم المنتج: '+state.productId+'. '+(state.productStatus==='PUBLISHED'?'تم نشره. ':''):''}الصور المرفوعة: ${state?.uploaded||0}.`);}
  const reconcile=document.createElement('button');reconcile.type='button';reconcile.hidden=true;text(reconcile,'I checked the catalog; start a new entry / راجعت المنتجات؛ ابدأ إدخالاً جديداً');section.append(reconcile);
  reconcile.onclick=()=>{if(!confirm(tr('Only continue after checking the brand, product and image review. Starting again may create duplicates. Continue?','استمر فقط بعد مراجعة العلامة والمنتج والصور. قد تؤدي المحاولة الجديدة إلى تكرار البيانات. هل تريد المتابعة؟')))return;try{sessionStorage.removeItem(journalKey);reconcile.hidden=true;submit.disabled=false;status.textContent=tr('Ready for a new entry.','جاهز لإدخال جديد.');}catch{status.textContent=tr('Browser recovery storage is unavailable.','تعذر الوصول إلى تخزين الاستعادة في المتصفح.');}};
  let existing;try{existing=JSON.parse(sessionStorage.getItem(journalKey)||'null');}catch{existing={};}
  if(existing){submit.disabled=true;reconcile.hidden=false;status.textContent=pendingMessage(existing);}
  async function refreshBrands(){try{const r=await fetch('/api/v1/admin/brands',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw new Error();const data=(await r.json()).data;const prior=select.value;if(prior&&!data.some(b=>b.id===prior)){status.textContent=tr('The selected brand was not returned; selection was preserved.','لم تظهر العلامة المختارة؛ تم الاحتفاظ بالاختيار.');return;}select.replaceChildren();const first=document.createElement('option');first.value='';text(first,'Create new brand / إضافة علامة جديدة');select.append(first);for(const b of data){const opt=document.createElement('option');opt.value=b.id;opt.textContent=`${b.name_en} / ${b.name_ar}`;select.append(opt);}if([...select.options].some(o=>o.value===prior))select.value=prior;}catch{status.textContent=tr('Sign in and refresh the brands list.','سجل الدخول ثم حدّث قائمة العلامات.');}}
  reload.onclick=refreshBrands;
  $('admin-language')?.addEventListener('click',updateLabels);
  const dashboard=$('dashboard');let permissionVersion=0;
  new MutationObserver(()=>{const version=++permissionVersion;if(dashboard.hidden){setInventoryPermission(false);return;}if(select.options.length===0)refreshBrands();fetch('/api/v1/admin/me',{credentials:'same-origin',cache:'no-store'}).then(r=>{if(!r.ok)throw new Error();return r.json();}).then(data=>{if(version===permissionVersion&&!dashboard.hidden)setInventoryPermission(Array.isArray(data.data?.permissions)&&data.data.permissions.includes('inventory.manage'));}).catch(()=>{if(version===permissionVersion)setInventoryPermission(false);});}).observe(dashboard,{attributes:true,attributeFilter:['hidden']});
  form.onsubmit=async event=>{event.preventDefault();const files=Array.from(photo.files||[]);
    if(files.length>12||files.some(f=>f.size>4000000||!['image/jpeg','image/png','image/webp'].includes(f.type))){status.textContent=tr('Choose up to 12 JPEG, PNG or WebP images, each under 4 MB.','اختر حتى ١٢ صورة JPEG أو PNG أو WebP بحجم أقل من ٤ ميجابايت لكل صورة.');return;}
    const data=Object.fromEntries(new FormData(form));if(!data.brandId&&(!data.brandEn.trim()||!data.brandAr.trim())){status.textContent=tr('Enter both names for the new brand.','أدخل اسمي العلامة الجديدة بالعربية والإنجليزية.');return;}
    const sizes=Array.from(variants.children).map(wrap=>{const sku=wrap.querySelector('[name=sku]').value.trim(),sizeMl=Number(wrap.querySelector('[name=sizeMl]').value),price=wrap.querySelector('[name=price]').value.split('.');const stock=wrap.querySelector('[name=initialStock]');return {sku,sizeMl,priceFils:String(BigInt(price[0])*1000n+BigInt((price[1]||'').padEnd(3,'0'))),...(inventoryAllowed&&stock.value!==''?{initialStock:Number(stock.value)}:{})};});
    const payload={brandId:data.brandId||null,brand:{nameEn:data.brandEn,nameAr:data.brandAr},nameEn:data.nameEn,nameAr:data.nameAr,descriptionEn:data.descriptionEn,descriptionAr:data.descriptionAr,gender:data.gender||null,concentration:data.concentration||null,variants:sizes};submit.disabled=true;status.textContent=tr('Saving product…','جارٍ حفظ المنتج…');
    try{const saved=await create(payload,files,s=>{status.textContent=tr(`Product ${s.productId} saved; ${s.attached} photo(s) attached and ${s.needsReview} awaiting review.`,`تم حفظ المنتج ${s.productId}؛ الصور المرفقة ${s.attached} وبانتظار المراجعة ${s.needsReview}.`);});form.reset();variants.replaceChildren();stockFields.clear();addVariant();await refreshBrands();let refreshFailed=false;try{if(typeof window.refresh==='function')await window.refresh();}catch{refreshFailed=true;}status.textContent=tr(`Product ${saved.productId} ${saved.productStatus==='PUBLISHED'?'published':'saved as draft'}. ${saved.attached} photo(s) attached; ${saved.needsReview} awaiting review.${refreshFailed?' The catalog could not be refreshed.':''}`,`المنتج ${saved.productId} ${saved.productStatus==='PUBLISHED'?'تم نشره':'تم حفظه كمسودة'}. الصور المرفقة: ${saved.attached}؛ بانتظار المراجعة: ${saved.needsReview}.${refreshFailed?' تعذر تحديث قائمة المنتجات.':''}`);submit.disabled=false;}
    catch(e){let s=e.entryState;try{if(!s)s=JSON.parse(sessionStorage.getItem(journalKey)||'null');}catch{}reconcile.hidden=false;const reason=e.message==='MEDIA_STORAGE_UNAVAILABLE'?tr('Photo storage is unavailable. ','خدمة تخزين الصور غير متاحة. '):e.message==='RECOVERY_UNAVAILABLE'?tr('Browser recovery storage is unavailable. ','تخزين الاستعادة في المتصفح غير متاح. '):e.message==='RECONCILIATION_REQUIRED'?tr('A previous entry requires review. ','الإدخال السابق يحتاج إلى مراجعة. '):e.status?tr(`The server returned ${e.message} (${e.status}). `,`أعاد الخادم ${e.message} (${e.status}). `):tr('The request result could not be confirmed. ','تعذر تأكيد نتيجة الطلب. ');status.textContent=reason+pendingMessage(s);}
  };
})();
