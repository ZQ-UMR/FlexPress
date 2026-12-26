// Android使用系统“另存为”界面，用户选择保存位置；不申请广泛存储权限。
let pending=false;
export async function saveTextFile(name,content,mime='text/csv'){
 // .mjs文件不依赖条件编译，运行时明确区分原生Android与浏览器。
 if(typeof plus==='undefined'||plus.os?.name!=='Android'){
  if(typeof document==='undefined')throw Error('当前环境不支持文件保存');
  const blob=new Blob([content],{type:mime+';charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return name;
 }
 if(pending)throw Error('请先完成当前保存操作');
 if(typeof plus==='undefined'||plus.os.name!=='Android')throw Error('当前保存功能面向安卓手机');
 pending=true;
 return new Promise((resolve,reject)=>{
  const activity=plus.android.runtimeMainActivity();const previous=activity.onActivityResult;const request=4173;
  const reset=()=>{activity.onActivityResult=previous;pending=false;};
  activity.onActivityResult=(code,result,data)=>{
   if(code!==request){if(typeof previous==='function')previous(code,result,data);return;}
   reset();
   if(result!==-1||!data){reject(Error('已取消保存'));return;}
   let stream;
   try{
    const uri=plus.android.invoke(data,'getData');const resolver=plus.android.invoke(activity,'getContentResolver');
    stream=plus.android.invoke(resolver,'openOutputStream',uri);
    const str=plus.android.newObject('java.lang.String',content);const bytes=plus.android.invoke(str,'getBytes','UTF-8');
    plus.android.invoke(stream,'write',bytes);plus.android.invoke(stream,'flush');resolve(name);
   }catch(e){reject(Error(e.message||'写入文件失败'));}
   finally{if(stream)try{plus.android.invoke(stream,'close');}catch{}}
  };
  try{
   const Intent=plus.android.importClass('android.content.Intent');const intent=new Intent('android.intent.action.CREATE_DOCUMENT');
   intent.addCategory('android.intent.category.OPENABLE');intent.setType(mime);intent.putExtra('android.intent.extra.TITLE',name);
   activity.startActivityForResult(intent,request);
  }catch(e){reset();reject(e);}
 });
}
