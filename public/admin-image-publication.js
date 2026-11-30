// The separate upload panel places originals in quarantine. This panel permits
// an authorized catalog manager to review re-encoded previews before attaching.
{
  const section=document.createElement('section');
  const title=document.createElement('h3'); title.textContent='Review product images / مراجعة صور المنتج'; section.append(title);
  const info=document.createElement('p'); info.textContent='Enter the product ID after staging images. Review each image before attaching it. Attached images appear in the store only when the product is published and approved. / أدخل رقم المنتج بعد رفع الصور وراجعها قبل إرفاقها. تظهر الصور في المتجر بعد نشر المنتج والموافقة عليه.'; section.append(info);
  const form=document.createElement('form'), label=document.createElement('label'), id=document.createElement('input'), load=document.createElement('button');
  label.textContent='Product ID / رقم المنتج'; id.required=true; id.pattern='[1-9][0-9]{0,17}'; label.append(id); load.textContent='Load images / عرض الصور'; form.append(label,load); section.append(form);
  const status=document.createElement('p'); status.setAttribute('role','status'); section.append(status);
  const list=document.createElement('div'); section.append(list); document.getElementById('catalog-section').append(section);
  let selected='';
  async function request(path,method='GET') {
    const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store'});
    const body=await response.json(); if (!response.ok) throw new Error(body.error?.code||'REQUEST_FAILED'); return body.data;
  }
  async function refresh() {
    const prefix=`/api/v1/admin/products/${encodeURIComponent(selected)}/images`, data=await request(prefix); list.replaceChildren();
    const heading=document.createElement('h4'); heading.textContent='Awaiting review / بانتظار المراجعة'; list.append(heading);
    if (!data.staged.length) { const p=document.createElement('p'); p.textContent='No staged images. / لا توجد صور للمراجعة.'; list.append(p); }
    for (const image of data.staged) {
      const card=document.createElement('article'), preview=document.createElement('img'), button=document.createElement('button');
      preview.src=`${prefix}/${encodeURIComponent(image.id)}/preview`; preview.alt='Staged image preview / معاينة الصورة'; preview.loading='lazy'; preview.className='admin-image-preview';
      button.type='button'; button.textContent='Attach image / إرفاق الصورة'; button.onclick=async()=>{
        if (!confirm('Attach this image to the product? / هل تريد إرفاق هذه الصورة بالمنتج؟')) return;
        button.disabled=true; try { await request(`${prefix}/${encodeURIComponent(image.id)}/publish`,'POST'); status.textContent='Image attached. / تم إرفاق الصورة.'; await refresh(); }
        catch(e) { status.textContent=`Image could not be attached / تعذر إرفاق الصورة: ${e.message}`; button.disabled=false; }
      }; card.append(preview,button); list.append(card);
    }
    const attached=document.createElement('h4'); attached.textContent='Attached images / الصور المرفقة'; list.append(attached);
    if (!data.images.length) { const p=document.createElement('p'); p.textContent='No attached images. / لا توجد صور مرفقة.'; list.append(p); }
    for (const image of data.images) {
      const row=document.createElement('p'), button=document.createElement('button');
      row.append(document.createTextNode(`Image / الصورة ${image.id}${image.is_main?' · main / الرئيسية':''} `));
      button.type='button'; button.textContent='Remove image / حذف الصورة'; button.onclick=async()=>{
        if (!confirm('Remove this image from the product? / هل تريد حذف هذه الصورة من المنتج؟')) return;
        button.disabled=true; try { await request(`${prefix}/${encodeURIComponent(image.id)}`,'DELETE'); status.textContent='Image removed. / تم حذف الصورة.'; await refresh(); }
        catch(e) { status.textContent=`Image could not be removed / تعذر حذف الصورة: ${e.message}`; button.disabled=false; }
      }; row.append(button); list.append(row);
    }
  }
  form.onsubmit=async e=>{ e.preventDefault(); selected=id.value; load.disabled=true; status.textContent='Loading / جار التحميل…';
    try { await refresh(); status.textContent=''; } catch(error) { list.replaceChildren(); status.textContent=`Could not load images / تعذر عرض الصور: ${error.message}`; } finally { load.disabled=false; }
  };
}
