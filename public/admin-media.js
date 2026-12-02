// Originals stay private; the server processes Super Admin images before attachment.
{
  const section=document.createElement('section');
  const title=document.createElement('h3'); title.textContent='Stage product media / رفع وسائط المنتج للمراجعة'; section.append(title);
  const intro=document.createElement('p'); intro.textContent='Super Admin images attach automatically after processing. Other uploads remain private for review. Video publication is not available yet. / تُرفق صور المدير العام تلقائياً بعد المعالجة، وتبقى الملفات الأخرى للمراجعة. نشر الفيديو غير متاح حالياً.'; section.append(intro);
  const form=document.createElement('form');
  const productLabel=document.createElement('label'); productLabel.textContent='Product ID / رقم المنتج';
  const product=document.createElement('input'); product.name='productId';product.required=true;product.pattern='[1-9][0-9]{0,17}';productLabel.append(product);form.append(productLabel);
  const mediaLabel=document.createElement('label');mediaLabel.textContent='Images or MP4 videos / صور أو فيديو MP4';
  const media=document.createElement('input');media.type='file';media.multiple=true;media.required=true;media.accept='image/jpeg,image/png,image/webp,video/mp4';mediaLabel.append(media);form.append(mediaLabel);
  const button=document.createElement('button');button.textContent='Upload media / رفع الوسائط';form.append(button);
  const result=document.createElement('p');result.setAttribute('role','status');form.append(result);section.append(form);
  document.getElementById('catalog-section').append(section);
  form.addEventListener('submit',async event=>{
    event.preventDefault();const files=Array.from(media.files||[]);
    if(!files.length||files.length>12){result.textContent='Choose 1–12 files. / اختر من ١ إلى ١٢ ملفاً.';return;}
    button.disabled=true;let count=0,attached=0,review=0,failedProcessing=0;
    try {
      for(const file of files){
        if(file.size>4000000)throw new Error('FILE_EXCEEDS_4_MB');
        result.textContent=`Staging ${count+1}/${files.length}… / جارٍ الرفع`;
        const response=await fetch(`/api/v1/admin/products/${encodeURIComponent(product.value)}/media-quarantine`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':file.type},body:file});
        let body;try{body=await response.json();}catch{throw new Error('RESULT_UNCONFIRMED');}
        if(!response.ok)throw new Error(body.error?.code||'UPLOAD_UNAVAILABLE');
        if(!['ATTACHED','QUARANTINED'].includes(body.data?.status))throw new Error('RESULT_UNCONFIRMED');
        if(body.data.status==='ATTACHED')attached++;else{review++;if(body.data.autoAttachError)failedProcessing++;}
        count++;
      }
      result.textContent=`${attached} image(s) attached; ${review} file(s) require review.${failedProcessing?' Automatic processing failed; review those files below.':''} / الصور المرفقة: ${attached}؛ الملفات بانتظار المراجعة: ${review}.${failedProcessing?' تعذرت المعالجة التلقائية؛ راجع الملفات أدناه.':''}`;media.value='';
    } catch(error){result.textContent=`${attached} image(s) attached; ${review} file(s) require review. Upload stopped: ${error.message}. Check the product before retrying. / المرفق: ${attached}؛ بانتظار المراجعة: ${review}. توقف الرفع؛ تحقق قبل إعادة المحاولة.`;}
    finally{button.disabled=false;}
  });
}
