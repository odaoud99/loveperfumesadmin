// Customers and staff enter their own credentials; they are never stored in browser storage.
{
  const section=document.createElement('section');
  const title=document.createElement('h2'); title.textContent='Change your password / تغيير كلمة المرور'; section.append(title);
  const description=document.createElement('p'); description.textContent='Use at least 9 characters. Changing your password signs out all your sessions. / استخدم ٩ أحرف على الأقل. سيتم تسجيل الخروج من جميع جلساتك.'; section.append(description);
  const form=document.createElement('form');
  function field(labelText,name,autocomplete) { const label=document.createElement('label');label.textContent=labelText;const input=document.createElement('input');input.type='password';input.name=name;input.required=true;input.autocomplete=autocomplete;input.maxLength=256;if(name!=='currentPassword')input.minLength=9;label.append(input);form.append(label);return input; }
  const current=field('Current password / كلمة المرور الحالية','currentPassword','current-password');
  const password=field('New password / كلمة المرور الجديدة','newPassword','new-password');
  const repeat=field('Repeat new password / تأكيد كلمة المرور الجديدة','repeatPassword','new-password');
  const button=document.createElement('button');button.type='submit';button.textContent='Change password / تغيير كلمة المرور';form.append(button);
  const status=document.createElement('p');status.setAttribute('role','status');form.append(status);section.append(form);document.getElementById('dashboard').append(section);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(password.value!==repeat.value){status.textContent='The new passwords do not match. / كلمتا المرور غير متطابقتين.';return;}
    button.disabled=true;status.textContent='Updating… / جارٍ التحديث…';
    try {
      const response=await fetch('/api/v1/admin/account/password',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPassword:current.value,newPassword:password.value})});
      const result=await response.json();
      if(!response.ok){status.textContent=result.error?.code==='INVALID_CREDENTIALS'?'Current password is incorrect. / كلمة المرور الحالية غير صحيحة.':result.error?.code==='TRY_LATER'?'Too many attempts. Try later. / محاولات كثيرة. حاول لاحقاً.':'Password was not changed. / لم تتغير كلمة المرور.';return;}
      form.reset(); location.reload();
    } catch { status.textContent='The result could not be confirmed. Try signing in with the new password before retrying. / تعذر تأكيد النتيجة. حاول تسجيل الدخول بكلمة المرور الجديدة قبل إعادة المحاولة.'; }
    finally { current.value='';password.value='';repeat.value='';button.disabled=false; }
  });
}
