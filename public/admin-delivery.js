// Delivery areas share the checkout database. No fee is inferred or pre-filled.
(() => {
  const $=id=>document.getElementById(id);
  const moneyPattern=/^\d{1,9}(?:\.\d{1,3})?$/;
  function fils(value){if(!moneyPattern.test(value))throw new Error('Enter a valid JOD amount with up to three decimal places.');const [a,b='']=value.split('.');return (BigInt(a)*1000n+BigInt(b.padEnd(3,'0'))).toString();}
  function jod(value){const n=BigInt(value);return `${n/1000n}.${String(n%1000n).padStart(3,'0')}`;}
  async function call(path,method='GET',data){const opts={method,credentials:'same-origin',headers:{}};if(data){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(data);}const response=await fetch('/api/v1/admin/delivery/'+path,opts);const body=await response.json();if(!response.ok)throw new Error(body.error?.code||'Request failed');return body.data;}
  let current=null,dirty=false,visible=false;
  function element(tag,text){const el=document.createElement(tag);if(text)el.textContent=text;return el;}
  function label(form,title,name,type='text',required=true){const l=element('label',title),input=element('input');input.name=name;input.type=type;input.required=required;if(type==='text')input.maxLength=120;l.append(input);form.append(l);return input;}
  function mount(){
    if($('delivery-section'))return;
    const section=element('section');section.id='delivery-section';section.hidden=true;
    section.append(element('h2','Delivery areas / مناطق التوصيل'),element('p','Set each area’s JOD fee and optional free-delivery threshold. Existing orders keep their original delivery fee.'));
    const form=element('form');form.id='delivery-form';
    for(const [title,name] of [['Governorate (English)','governorateEn'],['المحافظة (العربية)','governorateAr'],['City (English)','cityEn'],['المدينة (العربية)','cityAr'],['Area (English)','areaEn'],['المنطقة (العربية)','areaAr']])label(form,title,name);
    const fee=label(form,'Delivery fee in JOD','fee','text');fee.inputMode='decimal';fee.placeholder='0.000';
    const free=label(form,'Free delivery from JOD (optional)','free','text',false);free.inputMode='decimal';free.placeholder='Optional';
    for(const [title,name] of [['Minimum estimated days (optional)','min'],['Maximum estimated days (optional)','max']]){const el=label(form,title,name,'number',false);el.min='0';el.max='365';}
    const activeLabel=element('label'),active=element('input');active.type='checkbox';active.name='active';active.checked=true;activeLabel.append(active,document.createTextNode(' Available for checkout'));form.append(activeLabel);
    const save=element('button','Add delivery area');save.type='submit';save.id='delivery-save';form.append(save);
    const cancel=element('button','Cancel edit');cancel.type='button';cancel.id='delivery-cancel';cancel.hidden=true;form.append(cancel);
    section.append(form);const reload=element('button','Refresh delivery areas');reload.type='button';reload.id='delivery-reload';section.append(reload);
    const status=element('p');status.id='delivery-message';status.setAttribute('role','status');section.append(status);const list=element('div');list.id='delivery-list';section.append(list);
    $('dashboard').append(section);
    form.addEventListener('input',()=>{dirty=true;});form.addEventListener('change',()=>{dirty=true;});
    cancel.addEventListener('click',()=>{if(dirty&&!confirm('Discard unsaved delivery area changes?'))return;reset();});
    reload.addEventListener('click',()=>refresh().catch(error=>message(error.message)));
    form.addEventListener('submit',async event=>{
      event.preventDefault();const data=Object.fromEntries(new FormData(form));
      try{
        const feeFils=fils(data.fee.trim()),freeOverFils=data.free.trim()?fils(data.free.trim()):null;
        const min=data.min.trim(),max=data.max.trim();if((min&&!max)||(!min&&max))throw new Error('Enter both estimated delivery days or leave both empty.');
        const body={governorateEn:data.governorateEn,governorateAr:data.governorateAr,cityEn:data.cityEn,cityAr:data.cityAr,areaEn:data.areaEn,areaAr:data.areaAr,feeFils,freeOverFils,estimatedDaysMin:min?Number(min):null,estimatedDaysMax:max?Number(max):null,active:active.checked};
        if(current&&!confirm('Update this delivery area and fee? Existing orders keep their original delivery fee.'))return;
        save.disabled=true;await call(current?'areas/'+encodeURIComponent(current):'areas',current?'PUT':'POST',body);reset();
        message('Delivery area saved.');try{await refresh();}catch{message('Delivery area saved, but the list could not be refreshed.');}
      }catch(error){message(error.message);}finally{save.disabled=false;}
    });
  }
  function message(value){$('delivery-message').textContent=value;}
  function reset(){const form=$('delivery-form');form.reset();form.elements.active.checked=true;current=null;dirty=false;$('delivery-save').textContent='Add delivery area';$('delivery-cancel').hidden=true;}
  function edit(item){
    if(dirty&&!confirm('Discard unsaved delivery area changes?'))return;const form=$('delivery-form');current=item.id;
    for(const k of ['governorateEn','governorateAr','cityEn','cityAr','areaEn','areaAr'])form.elements[k].value=item[k];
    form.elements.fee.value=jod(item.feeFils);form.elements.free.value=item.freeOverFils===null?'':jod(item.freeOverFils);
    form.elements.min.value=item.estimatedDaysMin??'';form.elements.max.value=item.estimatedDaysMax??'';form.elements.active.checked=item.active;
    dirty=false;$('delivery-save').textContent='Save delivery area';$('delivery-cancel').hidden=false;form.scrollIntoView?.({behavior:'smooth',block:'start'});
  }
  async function refresh(){
    if(!visible)return;const items=await call('areas');const list=$('delivery-list');list.replaceChildren();
    if(!items.length){list.textContent='No delivery areas configured.';return;}
    for(const item of items){const card=element('article');card.className='product';card.append(element('h3',`${item.governorateEn} / ${item.governorateAr} · ${item.cityEn} / ${item.cityAr} · ${item.areaEn} / ${item.areaAr}`),element('p',`Delivery ${jod(item.feeFils)} JOD · ${item.active?'Active':'Inactive'}${item.freeOverFils===null?'':` · Free from ${jod(item.freeOverFils)} JOD`}`));const button=element('button','Edit');button.type='button';button.addEventListener('click',()=>edit(item));card.append(button);list.append(card);}
    if(items.length===500)list.append(element('p','Showing up to 500 areas.'));
  }
  window.LoveDelivery={init:async permissions=>{mount();visible=permissions.includes('delivery.manage');$('delivery-section').hidden=!visible;if(visible)await refresh();},clear:()=>{visible=false;if($('delivery-section')){$('delivery-section').hidden=true;reset();$('delivery-list').replaceChildren();message('');}}};
})();
