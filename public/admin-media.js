// This UI stages files privately; it never publishes or serves unprocessed media.
{
  const section=document.createElement('section');
  const title=document.createElement('h3'); title.textContent='Stage product media / رفع وسائط المنتج للمراجعة'; section.append(title);
  const intro=document.createElement('p'); intro.textContent='Uploaded files remain private. Review and attach images below. Video publication is not available yet. / تبقى الملفات خاصة. راجع الصور وأرفقها أدناه. نشر الفيديو غير متاح حالياً.'; section.append(intro);
  const form=document.createElement('form');
  const productLabel=document.createElement('label'); productLabel.textContent='Product ID / رقم المنتج';
  const product=document.createElement('input'); product.name='productId';product.required=true;product.pattern='[1-9][0-9]{0,17}';productLabel.append(product);form.append(productLabel);
  const mediaLabel=document.createElement('label');mediaLabel.textContent='Images or MP4 videos / صور أو فيديو MP4';
  const media=document.createElement('input');media.type='file';media.multiple=true;media.required=true;media.accept='image/jpeg,image/png,image/webp,video/mp4';mediaLabel.append(media);form.append(mediaLabel);
  const button=document.createElement('button');button.textContent='Stage for review / إرسال للمراجعة';form.append(button);
  const result=document.createElement('p');result.setAttribute('role','status');form.append(result);section.append(form);
  document.getElementById('catalog-section').append(section);
  form.addEventListener('submit',async event=>{
    event.preventDefault();const files=Array.from(media.files||[]);
    if(!files.length||files.length>12){result.textContent='Choose 1–12 files. / اختر من ١ إلى ١٢ ملفاً.';return;}
    button.disabled=true;let count=0;
    try {
      for(const file of files){
        if(file.size>4000000)throw new Error('FILE_EXCEEDS_4_MB');
        result.textContent=`Staging ${count+1}/${files.length}… / جارٍ الرفع`;
        const response=await fetch(`/api/v1/admin/products/${encodeURIComponent(product.value)}/media-quarantine`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':file.type},body:file});
        if(!response.ok){let code='UPLOAD_UNAVAILABLE';try{code=(await response.json()).error?.code||code;}catch{}throw new Error(code);}
        count++;
      }
      result.textContent=`${count} file(s) staged privately. Review images below. / تم الرفع بشكل خاص؛ راجع الصور أدناه.`;media.value='';
    } catch(error){result.textContent=`${count} file(s) staged. Upload stopped: ${error.message}. / توقف الرفع.`;}
    finally{button.disabled=false;}
  });
}
